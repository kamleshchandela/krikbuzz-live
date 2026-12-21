import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import {
  CreatePredictionRequestSchema,
  type CreatePredictionRequest,
  type LeaderboardResponse,
  type PredictionRecord,
} from '@krikbuzz/contracts';
import { CurrentUser, OptionalAuth, Roles, type AuthUser } from '../../common/auth.decorators.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { PredictionsService } from './predictions.service.js';

@Controller('matches/:id')
export class PredictionsController {
  constructor(
    @Inject(PredictionsService) private readonly predictionsService: PredictionsService,
  ) {}

  @Roles('fan')
  @Post('predictions')
  @HttpCode(HttpStatus.CREATED)
  async createPrediction(
    @Param('id') matchId: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreatePredictionRequestSchema)) body: CreatePredictionRequest,
  ): Promise<{ prediction: PredictionRecord }> {
    return this.predictionsService.createPrediction(matchId, user.id, body);
  }

  @Roles('fan')
  @Get('predictions/me')
  async getMyPredictions(
    @Param('id') matchId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ predictions: PredictionRecord[] }> {
    return this.predictionsService.getMyPredictions(matchId, user.id);
  }

  @OptionalAuth()
  @Get('leaderboard')
  async getLeaderboard(
    @Param('id') matchId: string,
    @CurrentUser() user?: AuthUser,
  ): Promise<LeaderboardResponse> {
    return this.predictionsService.getLeaderboard(matchId, user?.id);
  }
}
