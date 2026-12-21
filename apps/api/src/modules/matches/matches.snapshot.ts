import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { BallEvent, MatchDetailResponse, MatchSummary } from '@krikbuzz/contracts';
import { toMatchDetail, type MatchEngineState } from '@krikbuzz/cricket-engine';
import { MatchesRepository } from './matches.repository.js';

const RING_BUFFER_CAPACITY = 500;

interface MatchEntry {
  state: MatchEngineState;
  ring: BallEvent[];
}

@Injectable()
export class MatchesSnapshotService implements OnModuleInit {
  private readonly entries = new Map<string, MatchEntry>();

  constructor(@Inject(MatchesRepository) private readonly repo: MatchesRepository) {}

  async onModuleInit(): Promise<void> {
    await this.reloadFromDatabase();
  }

  async reloadFromDatabase(): Promise<void> {
    const rows = await this.repo.listMatches();
    for (const row of rows) {
      const recent = await this.repo.getRecentBalls(row.id, RING_BUFFER_CAPACITY);
      this.entries.set(row.id, {
        state: row.state,
        ring: recent,
      });
    }
  }

  async getOrLoadState(matchId: string): Promise<MatchEngineState | null> {
    const cached = this.entries.get(matchId);
    if (cached) return cached.state;

    const row = await this.repo.findMatchById(matchId);
    if (!row) return null;

    const recent = await this.repo.getRecentBalls(matchId, RING_BUFFER_CAPACITY);
    this.entries.set(matchId, { state: row.state, ring: recent });
    return row.state;
  }

  listSummaries(): MatchSummary[] {
    return Array.from(this.entries.values()).map((entry) => toMatchDetail(entry.state).match);
  }

  async getDetail(matchId: string): Promise<MatchDetailResponse | null> {
    const state = await this.getOrLoadState(matchId);
    if (!state) return null;
    return toMatchDetail(state);
  }

  recordBall(matchId: string, nextState: MatchEngineState, ball: BallEvent): void {
    let entry = this.entries.get(matchId);
    if (!entry) {
      entry = { state: nextState, ring: [] };
      this.entries.set(matchId, entry);
    } else {
      entry.state = nextState;
    }

    const last = entry.ring[entry.ring.length - 1];
    if (!last || ball.seq > last.seq) {
      entry.ring.push(ball);
      if (entry.ring.length > RING_BUFFER_CAPACITY) {
        entry.ring.shift();
      }
    }
  }

  syncStateFromExternal(matchId: string, state: MatchEngineState): void {
    const entry = this.entries.get(matchId);
    if (entry) {
      entry.state = state;
    } else {
      this.entries.set(matchId, { state, ring: [] });
    }
  }

  updateCommentary(
    matchId: string,
    seq: number,
    text: string,
    source: 'gemini' | 'groq' | 'template',
  ): void {
    const entry = this.entries.get(matchId);
    if (!entry) return;
    const ball = entry.ring.find((b) => b.seq === seq);
    if (ball) {
      ball.commentary = text;
      ball.commentarySource = source;
    }
  }

  async getBallsSince(
    matchId: string,
    sinceSeq: number,
    limit = 5000,
  ): Promise<{ balls: BallEvent[]; latestSeq: number } | null> {
    const entry = this.entries.get(matchId);
    if (!entry) {
      const row = await this.repo.findMatchById(matchId);
      if (!row) return null;
      await this.getOrLoadState(matchId);
      return this.getBallsSince(matchId, sinceSeq, limit);
    }

    const latestSeq = entry.state.lastSeq;
    const cappedLimit = Math.min(Math.max(1, limit), 5000);

    if (sinceSeq >= latestSeq) {
      return { balls: [], latestSeq };
    }

    const ring = entry.ring;
    const oldestInRing = ring[0]?.seq ?? latestSeq + 1;
    const ringCoversQuery =
      ring.length === 0
        ? latestSeq === 0
        : sinceSeq >= oldestInRing - 1 || (ring.length < RING_BUFFER_CAPACITY && oldestInRing === 1);

    if (ringCoversQuery) {
      const filtered = ring.filter((b) => b.seq > sinceSeq).slice(0, cappedLimit);
      return { balls: filtered, latestSeq };
    }

    const dbBalls = await this.repo.getBallsSince(matchId, sinceSeq, cappedLimit);
    return { balls: dbBalls, latestSeq };
  }

  getRingBalls(matchId: string): BallEvent[] {
    return this.entries.get(matchId)?.ring ?? [];
  }
}
