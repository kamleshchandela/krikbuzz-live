import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  CreatePredictionRequest,
  LeaderboardResponse,
  PredictionRecord,
} from '@krikbuzz/contracts';
import { AppException } from '../../common/exceptions.js';
import { MatchesSnapshotService } from '../matches/matches.snapshot.js';
import { PredictionsRepository } from './predictions.repository.js';

@Injectable()
export class PredictionsService {
  constructor(
    @Inject(PredictionsRepository) private readonly repo: PredictionsRepository,
    @Inject(MatchesSnapshotService) private readonly snapshot: MatchesSnapshotService,
  ) {}

  async createPrediction(
    matchId: string,
    userId: string,
    dto: CreatePredictionRequest,
  ): Promise<{ prediction: PredictionRecord }> {
    const prediction = await this.repo.submitPrediction({
      userId,
      matchId,
      innings: dto.innings,
      over: dto.over,
      bucket: dto.bucket,
    });
    return { prediction };
  }

  async getMyPredictions(
    matchId: string,
    userId: string,
  ): Promise<{ predictions: PredictionRecord[] }> {
    const match = await this.snapshot.getOrLoadState(matchId);
    if (!match) {
      throw new AppException(HttpStatus.NOT_FOUND, 'MATCH_NOT_FOUND', `Match ${matchId} not found`);
    }
    const list = await this.repo.getMyPredictions(matchId, userId);
    return { predictions: list };
  }

  async getLeaderboard(
    matchId: string,
    currentUserId?: string,
  ): Promise<LeaderboardResponse> {
    const match = await this.snapshot.getOrLoadState(matchId);
    if (!match) {
      throw new AppException(HttpStatus.NOT_FOUND, 'MATCH_NOT_FOUND', `Match ${matchId} not found`);
    }
    return this.repo.getLeaderboard(matchId, 20, currentUserId);
  }
}
