import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { BallsResponse, MatchDetailResponse, MatchSummary } from '@krikbuzz/contracts';
import { AppException } from '../../common/exceptions.js';
import { MatchesRepository } from './matches.repository.js';
import { MatchesSnapshotService } from './matches.snapshot.js';

@Injectable()
export class MatchesService {
  constructor(
    @Inject(MatchesSnapshotService) private readonly snapshot: MatchesSnapshotService,
    @Inject(MatchesRepository) private readonly repo: MatchesRepository,
  ) {}

  async listMatches(): Promise<{ matches: MatchSummary[] }> {
    const cached = this.snapshot.listSummaries();
    if (cached.length > 0) {
      return { matches: cached };
    }
    await this.snapshot.reloadFromDatabase();
    return { matches: this.snapshot.listSummaries() };
  }

  async getMatchDetail(matchId: string): Promise<MatchDetailResponse> {
    const detail = await this.snapshot.getDetail(matchId);
    if (!detail) {
      throw new AppException(HttpStatus.NOT_FOUND, 'MATCH_NOT_FOUND', `Match ${matchId} not found`);
    }
    return detail;
  }

  async getBallsSince(matchId: string, sinceSeq = 0): Promise<BallsResponse> {
    const res = await this.snapshot.getBallsSince(matchId, sinceSeq, 5000);
    if (!res) {
      throw new AppException(HttpStatus.NOT_FOUND, 'MATCH_NOT_FOUND', `Match ${matchId} not found`);
    }
    return res;
  }

  async getLatestCycleBalls(matchId: string, cycle: number) {
    return this.repo.getBallsForCycle(matchId, cycle);
  }
}
