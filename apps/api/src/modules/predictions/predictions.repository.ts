import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type {
  LeaderboardEntry,
  PredictionBucket,
  PredictionRecord,
} from '@krikbuzz/contracts';
import type { MatchEngineState } from '@krikbuzz/cricket-engine';
import { DB_TOKEN, type Database, type DatabaseClient } from '../../database/client.js';
import { leaderboard, predictions, users } from '../../database/schema/index.js';
import { AppException } from '../../common/exceptions.js';
import { scorePredictionBucket } from './predictions.scoring.js';

type TxDatabase = Parameters<Parameters<Database['transaction']>[0]>[0];

function toPredictionRecord(row: typeof predictions.$inferSelect): PredictionRecord {
  return {
    id: row.id,
    userId: row.userId,
    matchId: row.matchId,
    cycle: row.cycle,
    innings: row.innings as 1 | 2,
    over: row.overNo,
    bucket: row.bucket,
    points: row.points ?? null,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class PredictionsRepository {
  constructor(@Inject(DB_TOKEN) private readonly db: Database) {}

  async submitPrediction(input: {
    userId: string;
    matchId: string;
    innings: 1 | 2;
    over: number;
    bucket: PredictionBucket;
  }): Promise<PredictionRecord> {
    return this.db.transaction(async (tx) => {
      // Shared lock on match row removes the race at the over-lock moment across instances
      const matchResult = await tx.execute(
        sql`SELECT id, state FROM matches WHERE id = ${input.matchId} FOR SHARE`,
      );
      if (matchResult.rows.length === 0) {
        throw new AppException(
          HttpStatus.NOT_FOUND,
          'MATCH_NOT_FOUND',
          `Match ${input.matchId} not found`,
        );
      }

      const row = matchResult.rows[0] as { id: string; state: MatchEngineState };
      const openSlot = row.state.openSlot;

      if (input.innings !== openSlot.innings || input.over !== openSlot.over) {
        throw new AppException(
          HttpStatus.CONFLICT,
          'PREDICTION_LOCKED',
          `Prediction window is closed for innings ${input.innings} over ${input.over}. Open over is innings ${openSlot.innings} over ${openSlot.over}.`,
        );
      }

      try {
        const inserted = await tx
          .insert(predictions)
          .values({
            userId: input.userId,
            matchId: input.matchId,
            cycle: openSlot.cycle,
            innings: openSlot.innings,
            overNo: openSlot.over,
            bucket: input.bucket,
            status: 'open',
            points: null,
          })
          .returning();
        return toPredictionRecord(inserted[0]!);
      } catch (err: unknown) {
        const pgErr = err as { code?: string };
        if (pgErr?.code === '23505') {
          throw new AppException(
            HttpStatus.CONFLICT,
            'ALREADY_PREDICTED',
            'You have already submitted a prediction for this over',
          );
        }
        throw err;
      }
    });
  }

  async getMyPredictions(matchId: string, userId: string): Promise<PredictionRecord[]> {
    const rows = await this.db
      .select()
      .from(predictions)
      .where(and(eq(predictions.matchId, matchId), eq(predictions.userId, userId)))
      .orderBy(desc(predictions.createdAt))
      .limit(100);
    return rows.map(toPredictionRecord);
  }

  async scoreOverInTx(
    tx: TxDatabase | DatabaseClient['db'],
    matchId: string,
    cycle: number,
    innings: 1 | 2,
    overNo: number,
    actualRuns: number,
  ): Promise<number> {
    const openRows = await tx
      .select()
      .from(predictions)
      .where(
        and(
          eq(predictions.matchId, matchId),
          eq(predictions.cycle, cycle),
          eq(predictions.innings, innings),
          eq(predictions.overNo, overNo),
          eq(predictions.status, 'open'),
          isNull(predictions.points),
        ),
      );

    if (openRows.length === 0) return 0;

    for (const row of openRows) {
      const { points, isCorrect } = scorePredictionBucket(row.bucket, actualRuns);
      const updated = await tx
        .update(predictions)
        .set({ points, status: 'scored' })
        .where(and(eq(predictions.id, row.id), isNull(predictions.points)))
        .returning({ id: predictions.id });

      if (updated.length > 0) {
        const correctInc = isCorrect ? 1 : 0;
        await tx
          .insert(leaderboard)
          .values({
            matchId,
            userId: row.userId,
            points,
            correct: correctInc,
            total: 1,
          })
          .onConflictDoUpdate({
            target: [leaderboard.matchId, leaderboard.userId],
            set: {
              points: sql`${leaderboard.points} + ${points}`,
              correct: sql`${leaderboard.correct} + ${correctInc}`,
              total: sql`${leaderboard.total} + 1`,
            },
          });
      }
    }

    return openRows.length;
  }

  async voidRemainingInningsPredictionsInTx(
    tx: TxDatabase | DatabaseClient['db'],
    matchId: string,
    cycle: number,
    innings: 1 | 2,
    lastPlayedOver: number,
  ): Promise<void> {
    await tx
      .update(predictions)
      .set({ status: 'void' })
      .where(
        and(
          eq(predictions.matchId, matchId),
          eq(predictions.cycle, cycle),
          eq(predictions.innings, innings),
          gt(predictions.overNo, lastPlayedOver),
          eq(predictions.status, 'open'),
        ),
      );
  }

  async getLeaderboard(
    matchId: string,
    limit = 20,
    currentUserId?: string,
  ): Promise<{ entries: LeaderboardEntry[]; myEntry: LeaderboardEntry | null }> {
    const allRows = await this.db
      .select({
        userId: leaderboard.userId,
        name: users.name,
        points: leaderboard.points,
        correct: leaderboard.correct,
        total: leaderboard.total,
      })
      .from(leaderboard)
      .innerJoin(users, eq(leaderboard.userId, users.id))
      .where(eq(leaderboard.matchId, matchId))
      .orderBy(desc(leaderboard.points), desc(leaderboard.correct), asc(users.createdAt));

    const ranked: LeaderboardEntry[] = allRows.map((r, idx) => ({
      rank: idx + 1,
      userId: r.userId,
      name: r.name,
      points: r.points,
      correct: r.correct,
      total: r.total,
    }));

    const myEntry = currentUserId
      ? ranked.find((e) => e.userId === currentUserId) ?? null
      : null;

    return {
      entries: ranked.slice(0, limit),
      myEntry,
    };
  }
}
