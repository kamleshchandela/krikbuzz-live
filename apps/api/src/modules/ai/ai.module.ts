import { Module } from '@nestjs/common';
import { MatchesModule } from '../matches/matches.module.js';
import { CommentaryService } from './commentary/commentary.service.js';
import { ModerationService } from './moderation/moderation.service.js';
import { LlmRouterService } from './providers/llm-provider.js';
import { SummaryService } from './summary/summary.service.js';

@Module({
  imports: [MatchesModule],
  providers: [LlmRouterService, ModerationService, CommentaryService, SummaryService],
  exports: [LlmRouterService, ModerationService, CommentaryService, SummaryService],
})
export class AiModule {}
