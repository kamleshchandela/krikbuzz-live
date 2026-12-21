import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { BallEvent, ExtraType, WicketType } from '@krikbuzz/contracts';
import { DB_TOKEN, type Database } from '../../../database/client.js';
import { commentaryCache } from '../../../database/schema/index.js';
import { MatchesRepository } from '../../matches/matches.repository.js';
import { MatchesSnapshotService } from '../../matches/matches.snapshot.js';
import { EVENT_BUS_TOKEN, type EventBus } from '../../realtime/event-bus/event-bus.interface.js';
import { LlmRouterService } from '../providers/llm-provider.js';
import { checkLayer1Moderation } from '../moderation/moderation.service.js';

export interface BallCommentaryFacts {
  batter: string;
  bowler: string;
  runsBatter: number;
  runsExtra: number;
  extraType: ExtraType;
  wicketKind: WicketType | null;
  fielder: string | null;
  over: number;
  ballInOver: number;
}

export function extractBallFacts(ball: BallEvent): BallCommentaryFacts {
  return {
    batter: ball.batter.name,
    bowler: ball.bowler.name,
    runsBatter: ball.runs.batter,
    runsExtra: ball.runs.extras,
    extraType: ball.extraType,
    wicketKind: ball.wicket?.kind ?? null,
    fielder: ball.wicket?.fielderName ?? null,
    over: ball.over,
    ballInOver: ball.ballInOver,
  };
}

export function computeFactsHash(facts: BallCommentaryFacts): string {
  const canonical = JSON.stringify([
    facts.batter,
    facts.bowler,
    facts.runsBatter,
    facts.runsExtra,
    facts.extraType,
    facts.wicketKind,
    facts.fielder,
    facts.over,
    facts.ballInOver,
  ]);
  return createHash('sha256').update(canonical).digest('hex').slice(0, 32);
}

export function generateTemplateCommentary(facts: BallCommentaryFacts): string {
  const { batter, bowler, runsBatter, runsExtra, extraType, wicketKind, fielder } = facts;

  if (wicketKind) {
    if (wicketKind === 'bowled') return `OUT! ${bowler} crashes through ${batter}'s defence!`;
    if (wicketKind === 'lbw') return `OUT! ${bowler} traps ${batter} right in front, LBW!`;
    if (wicketKind === 'caught') {
      return fielder
        ? `WICKET! ${batter} skies one off ${bowler}, caught by ${fielder}!`
        : `WICKET! ${batter} caught and bowled by ${bowler}!`;
    }
    if (wicketKind === 'stumped') {
      return fielder
        ? `STUMPED! ${fielder} whips the bails off, ${batter} is out off ${bowler}!`
        : `STUMPED! ${batter} out off ${bowler}!`;
    }
    if (wicketKind === 'runout') {
      return fielder
        ? `RUN OUT! Sharp work by ${fielder} sends ${batter} back!`
        : `RUN OUT! Direct hit and ${batter} has to go!`;
    }
    return `OUT! ${batter} hits his own wicket off ${bowler}!`;
  }

  if (extraType === 'wide') {
    const total = runsExtra;
    return total > 1
      ? `Wide down the leg side by ${bowler}, ${total} extras added.`
      : `Wide called against ${bowler}, ${batter} leaves it alone.`;
  }

  if (extraType === 'noball') {
    return runsBatter > 0
      ? `No-ball by ${bowler}! ${batter} adds ${runsBatter} off the bat, free hit next.`
      : `Overstepped! No-ball from ${bowler}, free hit coming up for ${batter}.`;
  }

  if (extraType === 'bye') {
    return `${bowler} beats ${batter}, sneaky ${runsExtra} bye${runsExtra > 1 ? 's' : ''} taken.`;
  }

  if (extraType === 'legbye') {
    return `Off the pads of ${batter} from ${bowler}, ${runsExtra} leg-bye${runsExtra > 1 ? 's' : ''}.`;
  }

  if (runsBatter === 6) return `SIX! ${batter} launches ${bowler} deep into the stands!`;
  if (runsBatter === 4) return `FOUR! ${batter} finds the gap off ${bowler} and races away!`;
  if (runsBatter === 3) return `Good running by ${batter}, 3 runs added off ${bowler}.`;
  if (runsBatter === 2) return `Placed nicely into space by ${batter} for 2 off ${bowler}.`;
  if (runsBatter === 1) return `${batter} rotates strike with 1 run off ${bowler}.`;
  return `Dot ball! ${bowler} keeps ${batter} quiet on the crease.`;
}

export function validateCommentaryLine(
  line: string,
  facts: BallCommentaryFacts,
  squadNames: string[],
): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 140 || /[\r\n]/.test(trimmed)) {
    return false;
  }

  if (!checkLayer1Moderation(trimmed).allowed) {
    return false;
  }

  // Every digit token in output must come from the input ball facts
  const allowedNumbers = new Set<string>([
    String(facts.runsBatter),
    String(facts.runsExtra),
    String(facts.runsBatter + facts.runsExtra),
    String(facts.over),
    String(facts.ballInOver),
  ]);
  const digitMatches = trimmed.match(/\d+/g) ?? [];
  for (const num of digitMatches) {
    if (!allowedNumbers.has(num)) {
      return false;
    }
  }

  // No player name from squads may appear unless present in input facts
  const allowedPlayers = new Set<string>([facts.batter, facts.bowler]);
  if (facts.fielder) allowedPlayers.add(facts.fielder);

  const lower = trimmed.toLowerCase();
  for (const name of squadNames) {
    if (allowedPlayers.has(name)) continue;
    const surname = name.split(/\s+/).pop()?.toLowerCase() ?? '';
    if (surname.length >= 3 && new RegExp(`\\b${escapeRegex(surname)}\\b`, 'i').test(lower)) {
      return false;
    }
  }

  return true;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const BatchCommentarySchema = z.object({
  lines: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
    }),
  ),
});

@Injectable()
export class CommentaryService {
  private readonly logger = new Logger(CommentaryService.name);
  private readonly memoryCache = new Map<string, { text: string; source: 'gemini' | 'groq' | 'template' }>();
  private readonly pendingQueue: Array<{
    matchId: string;
    seq: number;
    facts: BallCommentaryFacts;
    hash: string;
    squadNames: string[];
  }> = [];
  private isProcessing = false;

  constructor(
    @Inject(DB_TOKEN) private readonly db: Database,
    @Inject(LlmRouterService) private readonly llm: LlmRouterService,
    @Inject(MatchesRepository) private readonly matchesRepo: MatchesRepository,
    @Inject(MatchesSnapshotService) private readonly snapshot: MatchesSnapshotService,
    @Inject(EVENT_BUS_TOKEN) private readonly eventBus: EventBus,
  ) {}

  async getOrTemplateForFacts(
    facts: BallCommentaryFacts,
  ): Promise<{ text: string; source: 'gemini' | 'groq' | 'template'; hash: string; cached: boolean }> {
    const hash = computeFactsHash(facts);
    const mem = this.memoryCache.get(hash);
    if (mem) {
      return { text: mem.text, source: mem.source, hash, cached: true };
    }

    const dbRows = await this.db
      .select()
      .from(commentaryCache)
      .where(eq(commentaryCache.factsHash, hash))
      .limit(1);

    if (dbRows.length > 0) {
      const row = dbRows[0]!;
      this.memoryCache.set(hash, { text: row.text, source: row.source });
      return { text: row.text, source: row.source, hash, cached: true };
    }

    return {
      text: generateTemplateCommentary(facts),
      source: 'template',
      hash,
      cached: false,
    };
  }

  enqueueCommentary(
    matchId: string,
    seq: number,
    facts: BallCommentaryFacts,
    hash: string,
    squadNames: string[],
  ): void {
    if (!this.llm.hasAvailableProvider()) return;
    if (this.pendingQueue.length > 120) return;

    this.pendingQueue.push({ matchId, seq, facts, hash, squadNames });
    if (!this.isProcessing) {
      void this.flushBatch();
    }
  }

  private async flushBatch(): Promise<void> {
    if (this.isProcessing || this.pendingQueue.length === 0) return;
    this.isProcessing = true;

    try {
      while (this.pendingQueue.length > 0 && this.llm.hasAvailableProvider()) {
        const batch = this.pendingQueue.splice(0, 30);
        const payload = batch.map((item) => ({
          id: item.hash,
          ...item.facts,
        }));

        const res = await this.llm.callJson({
          systemPrompt:
            'Write vivid, concise 1-line cricket ball commentary (max 140 chars each) using ONLY the facts provided for each item. Do NOT mention any match score, target, history, or any player name or number not present in that item. Return JSON: {"lines":[{"id":string,"text":string}]}.',
          userPayload: { items: payload },
          schema: BatchCommentarySchema,
          timeoutMs: 6000,
          maxOutputTokens: 1200,
        });

        if (!res) break;

        const lineMap = new Map(res.data.lines.map((l) => [l.id, l.text.trim()]));

        for (const item of batch) {
          const candidate = lineMap.get(item.hash);
          if (!candidate || !validateCommentaryLine(candidate, item.facts, item.squadNames)) {
            continue;
          }

          this.memoryCache.set(item.hash, { text: candidate, source: res.provider });
          await this.db
            .insert(commentaryCache)
            .values({
              factsHash: item.hash,
              text: candidate,
              source: res.provider,
            })
            .onConflictDoNothing();

          await this.matchesRepo.updateBallCommentary(
            item.matchId,
            item.seq,
            candidate,
            res.provider,
          );
          this.snapshot.updateCommentary(item.matchId, item.seq, candidate, res.provider);
          await this.eventBus.publish(item.matchId, {
            type: 'commentary',
            seq: item.seq,
            text: candidate,
            source: res.provider,
          });
        }
      }
    } catch (err) {
      this.logger.warn(
        `Commentary batch job error: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    } finally {
      this.isProcessing = false;
    }
  }
}
