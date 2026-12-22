import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { ChatMessage } from '@krikbuzz/contracts';
import type { AuthUser } from '../../common/auth.decorators.js';
import { AppException } from '../../common/exceptions.js';
import { RateLimiterService } from '../../common/rate-limiter.service.js';
import { ModerationService } from '../ai/moderation/moderation.service.js';
import { MatchesSnapshotService } from '../matches/matches.snapshot.js';
import { EVENT_BUS_TOKEN, type EventBus } from '../realtime/event-bus/event-bus.interface.js';
import { ChatRepository } from './chat.repository.js';

@Injectable()
export class ChatService {
  constructor(
    @Inject(ChatRepository) private readonly repo: ChatRepository,
    @Inject(MatchesSnapshotService) private readonly snapshot: MatchesSnapshotService,
    @Inject(RateLimiterService) private readonly rateLimiter: RateLimiterService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(EVENT_BUS_TOKEN) private readonly eventBus: EventBus,
  ) {}

  async listMessages(matchId: string, beforeId?: number): Promise<{ messages: ChatMessage[] }> {
    const match = await this.snapshot.getOrLoadState(matchId);
    if (!match) {
      throw new AppException(HttpStatus.NOT_FOUND, 'MATCH_NOT_FOUND', `Match ${matchId} not found`);
    }
    const messages = await this.repo.getMessages(matchId, beforeId, 50);
    return { messages };
  }

  async sendMessage(
    matchId: string,
    user: AuthUser,
    text: string,
  ): Promise<{ message: ChatMessage }> {
    // Order: auth -> rate limit -> validation -> moderation -> save -> broadcast
    const rateRes = await this.rateLimiter.consume(`chat:${matchId}:${user.id}`, 5, 10_000);
    if (!rateRes.allowed) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        'RATE_LIMITED',
        `You are sending messages too fast. Please wait ${rateRes.retryAfterSeconds}s.`,
        rateRes.retryAfterSeconds,
      );
    }

    const match = await this.snapshot.getOrLoadState(matchId);
    if (!match) {
      throw new AppException(HttpStatus.NOT_FOUND, 'MATCH_NOT_FOUND', `Match ${matchId} not found`);
    }

    const mod = await this.moderation.moderate(text);
    if (!mod.allowed) {
      throw new AppException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'CHAT_BLOCKED',
        'Please keep the match chat respectful. Your message was blocked by moderation.',
      );
    }

    const message = await this.repo.insertMessage({
      matchId,
      userId: user.id,
      userName: user.name,
      text,
    });

    await this.eventBus.publish(matchId, {
      type: 'chat',
      message,
    });

    return { message };
  }
}
