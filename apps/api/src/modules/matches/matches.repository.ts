import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, lte } from 'drizzle-orm';
import type { BallEvent, TeamInfo } from '@krikbuzz/contracts';
import type { MatchEngineState } from '@krikbuzz/cricket-engine';
import { DB_TOKEN, type Database } from '../../database/client.js';
import { balls, matches } from '../../database/schema/index.js';

export interface MatchRow {
  id: string;
  title: string;
  teamA: TeamInfo;
  teamB: TeamInfo;
  status: 'live' | 'completed' | 'scheduled';
  cycle: number;
  scriptNo: number;
  innings: number;
  ballIndex: number;
  lastSeq: number;
  state: MatchEngineState;
  updatedAt: Date;
}

export function ballRowToEvent(row: typeof balls.$inferSelect): BallEvent {
  return {
    type: 'ball',
    seq: Number(row.seq),
    matchId: row.matchId,
    cycle: row.cycle,
    innings: row.innings as 1 | 2,
    over: row.overNo,
    ballInOver: row.ballInOver,
    legal: row.legal,
    batter: { id: row.batterId, name: row.batterName },
    nonStriker: { id: row.nonStrikerId, name: row.nonStrikerName },
    bowler: { id: row.bowlerId, name: row.bowlerName },
    runs: {
      batter: row.runsBatter,
      extras: row.runsExtra,
      total: row.runsBatter + row.runsExtra,
    },
    extraType: row.extraType ?? null,
    wicket: row.wicket ?? null,
    score: row.score,
    commentary: row.commentary ?? null,
    commentarySource: row.commentarySource ?? null,
    emittedAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class MatchesRepository {
  constructor(@Inject(DB_TOKEN) private readonly db: Database) {}

  async listMatches(): Promise<MatchRow[]> {
    return this.db.select().from(matches).orderBy(asc(matches.id));
  }

  async findMatchById(id: string): Promise<MatchRow | null> {
    const rows = await this.db.select().from(matches).where(eq(matches.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async getRecentBalls(matchId: string, limit = 500): Promise<BallEvent[]> {
    const rows = await this.db
      .select()
      .from(balls)
      .where(eq(balls.matchId, matchId))
      .orderBy(desc(balls.seq))
      .limit(limit);
    return rows.reverse().map(ballRowToEvent);
  }

  async getBallsSince(matchId: string, sinceSeq: number, limit = 5000): Promise<BallEvent[]> {
    const rows = await this.db
      .select()
      .from(balls)
      .where(and(eq(balls.matchId, matchId), gt(balls.seq, sinceSeq)))
      .orderBy(asc(balls.seq))
      .limit(limit);
    return rows.map(ballRowToEvent);
  }

  async getBallsForCycle(matchId: string, cycle: number): Promise<BallEvent[]> {
    const rows = await this.db
      .select()
      .from(balls)
      .where(and(eq(balls.matchId, matchId), eq(balls.cycle, cycle)))
      .orderBy(asc(balls.seq));
    return rows.map(ballRowToEvent);
  }

  async updateBallCommentary(
    matchId: string,
    seq: number,
    commentary: string,
    source: 'gemini' | 'groq' | 'template',
  ): Promise<void> {
    await this.db
      .update(balls)
      .set({ commentary, commentarySource: source })
      .where(and(eq(balls.matchId, matchId), eq(balls.seq, seq)));
  }

  async pruneOldBalls(matchId: string, keepCount = 4000): Promise<number> {
    const match = await this.findMatchById(matchId);
    if (!match || match.lastSeq <= keepCount) {
      return 0;
    }
    const cutoffSeq = Number(match.lastSeq) - keepCount;
    const deleted = await this.db
      .delete(balls)
      .where(and(eq(balls.matchId, matchId), lte(balls.seq, cutoffSeq)))
      .returning({ seq: balls.seq });
    return deleted.length;
  }
}
