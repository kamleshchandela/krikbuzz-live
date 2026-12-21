import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import type { BallEvent, InningsHighlight, InningsScorecard } from '@krikbuzz/contracts';
import { DB_TOKEN, type Database } from '../../../database/client.js';
import { inningsSummaries } from '../../../database/schema/index.js';
import { EVENT_BUS_TOKEN, type EventBus } from '../../realtime/event-bus/event-bus.interface.js';
import { LlmRouterService } from '../providers/llm-provider.js';

const SummaryRephraseSchema = z.object({
  text: z.string().min(10).max(280),
});

export function computeInningsHighlights(
  scorecard: InningsScorecard,
  inningsBalls: BallEvent[],
): { highlights: InningsHighlight[]; templateText: string; allowedNumbers: Set<string> } {
  // 1. Top scorer
  const sortedBatters = [...scorecard.batters].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls,
  );
  const topBatter = sortedBatters[0];
  const topScorerValue = topBatter
    ? `${topBatter.name} (${topBatter.runs} off ${topBatter.balls})`
    : 'No runs scored';

  // 2. Best bowling
  const sortedBowlers = [...scorecard.bowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
  );
  const bestBowler = sortedBowlers[0];
  const bestBowlingValue = bestBowler
    ? `${bestBowler.name} (${bestBowler.wickets}/${bestBowler.runsConceded} in ${bestBowler.overs})`
    : 'No overs bowled';

  // 3. Biggest over
  const overTotals = new Map<number, number>();
  for (const ball of inningsBalls) {
    if (ball.innings === scorecard.innings) {
      overTotals.set(ball.over, (overTotals.get(ball.over) ?? 0) + ball.runs.total);
    }
  }
  let maxOver = 1;
  let maxOverRuns = 0;
  for (const [overNo, runs] of overTotals.entries()) {
    if (runs > maxOverRuns) {
      maxOverRuns = runs;
      maxOver = overNo;
    }
  }
  const biggestOverValue = `Over ${maxOver} (${maxOverRuns} runs)`;

  const highlights: InningsHighlight[] = [
    { label: 'Top Scorer', value: topScorerValue },
    { label: 'Best Bowling', value: bestBowlingValue },
    { label: 'Biggest Over', value: biggestOverValue },
  ];

  const templateText = `Innings ${scorecard.innings} finished at ${scorecard.runs}/${scorecard.wickets} (${scorecard.overs} ov). ${topScorerValue} led the batting while ${bestBowlingValue} topped the bowling; ${biggestOverValue} was the biggest over.`;

  const allowedNumbers = new Set<string>();
  const seedStrings = [
    String(scorecard.innings),
    String(scorecard.runs),
    String(scorecard.wickets),
    scorecard.overs,
    topScorerValue,
    bestBowlingValue,
    biggestOverValue,
  ];
  for (const s of seedStrings) {
    for (const m of s.match(/\d+/g) ?? []) {
      allowedNumbers.add(m);
    }
  }

  return { highlights, templateText, allowedNumbers };
}

export function validateSummaryNumbers(text: string, allowedNumbers: Set<string>): boolean {
  const nums = text.match(/\d+/g) ?? [];
  for (const n of nums) {
    if (!allowedNumbers.has(n)) return false;
  }
  return true;
}

@Injectable()
export class SummaryService {
  private readonly logger = new Logger(SummaryService.name);

  constructor(
    @Inject(DB_TOKEN) private readonly db: Database,
    @Inject(LlmRouterService) private readonly llm: LlmRouterService,
    @Inject(EVENT_BUS_TOKEN) private readonly eventBus: EventBus,
  ) {}

  async generateAndBroadcast(
    matchId: string,
    cycle: number,
    scorecard: InningsScorecard,
    cycleBalls: BallEvent[],
  ): Promise<void> {
    try {
      const { highlights, templateText, allowedNumbers } = computeInningsHighlights(
        scorecard,
        cycleBalls,
      );

      let finalText = templateText;

      if (this.llm.hasAvailableProvider()) {
        const res = await this.llm.callJson({
          systemPrompt:
            'Rephrase these exact 3 cricket innings highlights into 1-2 crisp broadcast sentences (max 240 chars). Do NOT change, add, or invent any number or player name. Return JSON: {"text": string}.',
          userPayload: {
            innings: scorecard.innings,
            score: `${scorecard.runs}/${scorecard.wickets}`,
            overs: scorecard.overs,
            highlights,
          },
          schema: SummaryRephraseSchema,
          timeoutMs: 3500,
          maxOutputTokens: 160,
        });

        if (res && validateSummaryNumbers(res.data.text, allowedNumbers)) {
          finalText = res.data.text.trim();
        }
      }

      await this.db
        .insert(inningsSummaries)
        .values({
          matchId,
          cycle,
          innings: scorecard.innings,
          highlights,
          text: finalText,
        })
        .onConflictDoNothing();

      await this.eventBus.publish(matchId, {
        type: 'summary',
        matchId,
        cycle,
        innings: scorecard.innings,
        highlights,
        text: finalText,
      });
    } catch (err) {
      this.logger.warn(
        `Summary generation failed: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    }
  }
}
