import { Module } from '@nestjs/common';
import { RateLimiterService } from '../../common/rate-limiter.service.js';
import { AiModule } from '../ai/ai.module.js';
import { MatchesModule } from '../matches/matches.module.js';
import { AskController } from './ask.controller.js';
import { AskService } from './ask.service.js';

@Module({
  imports: [MatchesModule, AiModule],
  controllers: [AskController],
  providers: [AskService, RateLimiterService],
})
export class AskModule {}
