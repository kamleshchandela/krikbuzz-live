import { randomUUID } from 'node:crypto';
import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { Redis } from 'ioredis';
import type { BallEvent, InningsScorecard } from '@krikbuzz/contracts';
import {
  applyDelivery,
  generateMatchScripts,
  selectScriptForCycle,
  startNextCycle,
  toInningsScorecard,
  type MatchEngineState,
  type MatchScript,
} from '@krikbuzz/cricket-engine';
import type { AppEnv } from '../../config/env.js';
import { ENV_TOKEN } from '../../common/auth.guard.js';
import { AppException } from '../../common/exceptions.js';
import { DB_TOKEN, type Database } from '../../database/client.js';
import { balls, matches } from '../../database/schema/index.js';
import { CommentaryService, extractBallFacts } from '../ai/commentary/commentary.service.js';
import { SummaryService } from '../ai/summary/summary.service.js';
import { ChatRepository } from '../chat/chat.repository.js';
import { MatchesRepository } from '../matches/matches.repository.js';
import { MatchesSnapshotService } from '../matches/matches.snapshot.js';
import { PredictionsRepository } from '../predictions/predictions.repository.js';
import { PushService } from '../push/push.service.js';
import { EVENT_BUS_TOKEN, type EventBus } from '../realtime/event-bus/event-bus.interface.js';

const LEASE_KEY = 'krikbuzz:sim:leader';
const LEASE_TTL_MS = 8_000;

@Injectable()
export class SimulatorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SimulatorService.name);
  private readonly instanceId = randomUUID();
  private readonly scriptCache = new Map<string, MatchScript[]>();
  private readonly redis: Redis | null;

  private simTimer: NodeJS.Timeout | null = null;
  private retentionTimer: NodeJS.Timeout | null = null;
  private stopped = false;
  private isTicking = false;

  constructor(
    @Inject(DB_TOKEN) private readonly db: Database,
    @Inject(ENV_TOKEN) private readonly env: AppEnv,
    @Inject(EVENT_BUS_TOKEN) private readonly eventBus: EventBus,
    @Inject(MatchesSnapshotService) private readonly snapshot: MatchesSnapshotService,
    @Inject(MatchesRepository) private readonly matchesRepo: MatchesRepository,
    @Inject(PredictionsRepository) private readonly predictionsRepo: PredictionsRepository,
    @Inject(ChatRepository) private readonly chatRepo: ChatRepository,
    @Inject(CommentaryService) private readonly commentary: CommentaryService,
    @Inject(SummaryService) private readonly summary: SummaryService,
    @Inject(PushService) private readonly push: PushService,
  ) {
    if (env.REDIS_URL) {
      this.redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2 });
      this.redis.on('error', () => undefined);
    } else {
      this.redis = null;
    }
  }

  onModuleInit(): void {
    if (this.env.DISABLE_SIMULATOR) {
      return;
    }

    // Start self-correcting loop slightly after boot so DB/snapshots are ready
    this.scheduleNextTick(500);

    // Hourly retention job: keep newest 4,000 balls and 500 chat messages per match
    this.retentionTimer = setInterval(() => {
      void this.runRetention();
    }, 3_600_000);
    this.retentionTimer.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.simTimer) {
      clearTimeout(this.simTimer);
      this.simTimer = null;
    }
    if (this.retentionTimer) {
      clearInterval(this.retentionTimer);
      this.retentionTimer = null;
    }
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }

  private scheduleNextTick(delayMs: number): void {
    if (this.stopped) return;
    this.simTimer = setTimeout(() => {
      void this.tickDemo();
    }, Math.max(100, delayMs));
    this.simTimer.unref?.();
  }

  private async tryAcquireLeaderLease(): Promise<boolean> {
    if (!this.redis) return true;
    try {
      const lua = `
        local cur = redis.call('GET', KEYS[1])
        if cur == false then
          redis.call('SET', KEYS[1], ARGV[1], 'PX', tonumber(ARGV[2]))
          return 1
        elseif cur == ARGV[1] then
          redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[2]))
          return 1
        else
          return 0
        end
      `;
      const res = await this.redis.eval(
        lua,
        1,
        LEASE_KEY,
        this.instanceId,
        String(LEASE_TTL_MS),
      );
      return res === 1;
    } catch {
      return false;
    }
  }

  private async tickDemo(): Promise<void> {
    if (this.stopped) return;
    const start = Date.now();

    if (!this.isTicking) {
      this.isTicking = true;
      try {
        const isLeader = await this.tryAcquireLeaderLease();
        if (isLeader) {
          const exists = await this.snapshot.getOrLoadState('demo');
          if (exists) {
            await this.stepMatch('demo', 1);
          }
        }
      } catch (err) {
        this.logger.warn(
          `Demo tick failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      } finally {
        this.isTicking = false;
      }
    }

    const elapsed = Date.now() - start;
    const nextDelay = Math.max(200, this.env.SIM_INTERVAL_MS - elapsed);
    this.scheduleNextTick(nextDelay);
  }

  private getScriptsForMatch(matchId: string, state: MatchEngineState): MatchScript[] {
    const cacheKey = `${matchId}:${this.env.SIM_SEED}`;
    let scripts = this.scriptCache.get(cacheKey);
    if (!scripts) {
      const seed = matchId === 'demo' ? this.env.SIM_SEED : `${this.env.SIM_SEED}:${matchId}`;
      scripts = generateMatchScripts(seed, state.teamA, state.teamB);
      this.scriptCache.set(cacheKey, scripts);
    }
    return scripts;
  }

  async stepMatch(
    matchId: string,
    count = 1,
  ): Promise<{ balls: BallEvent[]; latestSeq: number }> {
    const emittedBalls: BallEvent[] = [];
    let latestSeq = 0;

    for (let i = 0; i < count; i += 1) {
      const stepRes = await this.stepSingleBall(matchId);
      emittedBalls.push(stepRes.ballEvent);
      latestSeq = stepRes.nextState.lastSeq;
    }

    return { balls: emittedBalls, latestSeq };
  }

  private async stepSingleBall(matchId: string): Promise<{
    nextState: MatchEngineState;
    ballEvent: BallEvent;
  }> {
    const txOut = await this.db.transaction(async (tx) => {
      // Exclusive lock on match row
      const locked = await tx.execute(
        sql`SELECT id, state FROM matches WHERE id = ${matchId} FOR UPDATE`,
      );
      if (locked.rows.length === 0) {
        throw new AppException(
          HttpStatus.NOT_FOUND,
          'MATCH_NOT_FOUND',
          `Match ${matchId} not found`,
        );
      }

      const row = locked.rows[0] as { id: string; state: MatchEngineState };
      let currentState = row.state;

      if (currentState.resultText !== null) {
        const nextCycle = currentState.cycle + 1;
        const seedPrefix =
          matchId === 'demo' ? this.env.SIM_SEED : `${this.env.SIM_SEED}:${matchId}`;
        const nextScriptNo = selectScriptForCycle(seedPrefix, nextCycle);
        currentState = startNextCycle(currentState, nextScriptNo);
      }

      const scripts = this.getScriptsForMatch(matchId, currentState);
      const script = scripts[currentState.scriptNo % scripts.length]!;
      const delivery = script[currentState.ballIndex];

      if (!delivery) {
        // Safety fallback if script index exceeded
        const nextCycle = currentState.cycle + 1;
        const seedPrefix =
          matchId === 'demo' ? this.env.SIM_SEED : `${this.env.SIM_SEED}:${matchId}`;
        const nextScriptNo = selectScriptForCycle(seedPrefix, nextCycle);
        currentState = startNextCycle(currentState, nextScriptNo);
        const fallbackDelivery = scripts[nextScriptNo]![0]!;
        return this.commitBallInTx(tx, matchId, currentState, fallbackDelivery);
      }

      return this.commitBallInTx(tx, matchId, currentState, delivery);
    });

    const {
      nextState,
      ballEvent,
      overStarted,
      overEnded,
      inningsEnded,
      completedScorecard,
      commentaryHash,
      commentaryCached,
      facts,
      squadNames,
    } = txOut;

    // 3. Update in-memory snapshot immediately after commit
    this.snapshot.recordBall(matchId, nextState, ballEvent);

    // 4 & 5. Publish to EventBus (Hub serializes once and fans out)
    await this.eventBus.publish(matchId, ballEvent);

    if (overStarted) {
      await this.eventBus.publish(matchId, {
        type: 'window',
        open: nextState.openSlot,
        locked: nextState.lockedSlot,
      });
    }

    if (overEnded) {
      const lb = await this.predictionsRepo.getLeaderboard(matchId, 20);
      await this.eventBus.publish(matchId, {
        type: 'leaderboard',
        entries: lb.entries,
      });
    }

    // 6. Background AI & push work (never delays steps 1..5)
    if (!commentaryCached) {
      this.commentary.enqueueCommentary(
        matchId,
        ballEvent.seq,
        facts,
        commentaryHash,
        squadNames,
      );
    }

    if (inningsEnded && completedScorecard) {
      void this.matchesRepo
        .getBallsForCycle(matchId, inningsEnded.cycle)
        .then((cycleBalls) =>
          this.summary.generateAndBroadcast(
            matchId,
            inningsEnded.cycle,
            completedScorecard,
            cycleBalls,
          ),
        )
        .catch(() => undefined);
    }

    if (ballEvent.wicket) {
      void this.push.notifyWicket(matchId, ballEvent);
    }

    return { nextState, ballEvent };
  }

  private async commitBallInTx(
    tx: Parameters<Parameters<Database['transaction']>[0]>[0],
    matchId: string,
    currentState: MatchEngineState,
    delivery: MatchScript[number],
  ) {
    const nowIso = new Date().toISOString();
    const applied = applyDelivery(currentState, delivery, nowIso);
    const { nextState, ballEvent, overStarted, overEnded, inningsEnded } = applied;

    const facts = extractBallFacts(ballEvent);
    const comm = await this.commentary.getOrTemplateForFacts(facts);
    ballEvent.commentary = comm.text;
    ballEvent.commentarySource = comm.source;

    await tx.insert(balls).values({
      matchId,
      seq: ballEvent.seq,
      cycle: ballEvent.cycle,
      innings: ballEvent.innings,
      overNo: ballEvent.over,
      ballInOver: ballEvent.ballInOver,
      legal: ballEvent.legal,
      batterId: ballEvent.batter.id,
      batterName: ballEvent.batter.name,
      nonStrikerId: ballEvent.nonStriker.id,
      nonStrikerName: ballEvent.nonStriker.name,
      bowlerId: ballEvent.bowler.id,
      bowlerName: ballEvent.bowler.name,
      runsBatter: ballEvent.runs.batter,
      runsExtra: ballEvent.runs.extras,
      extraType: ballEvent.extraType,
      wicket: ballEvent.wicket,
      score: ballEvent.score,
      commentary: ballEvent.commentary,
      commentarySource: ballEvent.commentarySource,
    });

    await tx
      .update(matches)
      .set({
        status: nextState.resultText ? 'completed' : 'live',
        cycle: nextState.cycle,
        scriptNo: nextState.scriptNo,
        innings: nextState.currentInnings,
        ballIndex: nextState.ballIndex,
        lastSeq: nextState.lastSeq,
        state: nextState,
        updatedAt: new Date(),
      })
      .where(eq(matches.id, matchId));

    if (overEnded) {
      await this.predictionsRepo.scoreOverInTx(
        tx,
        matchId,
        overEnded.cycle,
        overEnded.innings,
        overEnded.over,
        overEnded.runs,
      );
    }

    let completedScorecard: InningsScorecard | null = null;
    if (inningsEnded) {
      const lastPlayedOver = overEnded?.over ?? (inningsEnded.innings === 1 ? nextState.innings1.currentOver : nextState.innings2!.currentOver);
      await this.predictionsRepo.voidRemainingInningsPredictionsInTx(
        tx,
        matchId,
        inningsEnded.cycle,
        inningsEnded.innings,
        lastPlayedOver,
      );
      completedScorecard =
        inningsEnded.innings === 1
          ? toInningsScorecard(nextState.innings1)
          : toInningsScorecard(nextState.innings2!);
    }

    const squadNames = [
      ...nextState.teamA.players.map((p) => p.name),
      ...nextState.teamB.players.map((p) => p.name),
    ];

    return {
      nextState,
      ballEvent,
      overStarted,
      overEnded,
      inningsEnded,
      completedScorecard,
      commentaryHash: comm.hash,
      commentaryCached: comm.cached,
      facts,
      squadNames,
    };
  }

  async runRetention(): Promise<void> {
    try {
      const allMatches = await this.matchesRepo.listMatches();
      for (const m of allMatches) {
        await this.matchesRepo.pruneOldBalls(m.id, 4000);
        await this.chatRepo.pruneOldMessages(m.id, 500);
      }
    } catch (err) {
      this.logger.warn(
        `Retention job failed: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    }
  }
}
