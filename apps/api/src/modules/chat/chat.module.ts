import { Module } from '@nestjs/common';
import { RateLimiterService } from '../../common/rate-limiter.service.js';
import { AiModule } from '../ai/ai.module.js';
import { MatchesModule } from '../matches/matches.module.js';
import { ChatController } from './chat.controller.js';
import { ChatRepository } from './chat.repository.js';
import { ChatService } from './chat.service.js';

@Module({
  imports: [MatchesModule, AiModule],
  controllers: [ChatController],
  providers: [ChatRepository, ChatService, RateLimiterService],
  exports: [ChatRepository, ChatService],
})
export class ChatModule {}
