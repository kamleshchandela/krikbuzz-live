import { Module } from '@nestjs/common';
import { MatchesModule } from '../matches/matches.module.js';
import { PredictionsController } from './predictions.controller.js';
import { PredictionsRepository } from './predictions.repository.js';
import { PredictionsService } from './predictions.service.js';

@Module({
  imports: [MatchesModule],
  controllers: [PredictionsController],
  providers: [PredictionsRepository, PredictionsService],
  exports: [PredictionsRepository, PredictionsService],
})
export class PredictionsModule {}
