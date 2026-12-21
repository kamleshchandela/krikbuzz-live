import { Redis } from 'ioredis';
import type { WsServerMessage } from '@krikbuzz/contracts';
import type { EventBus, EventBusHandler } from './event-bus.interface.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';

export class RedisEventBus implements EventBus {
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly handlers = new Set<EventBusHandler>();

  constructor(redisUrl: string) {
    this.pub = new Redis(redisUrl, { maxRetriesPerRequest: 3 });
    this.sub = new Redis(redisUrl, { maxRetriesPerRequest: 3 });

    this.pub.on('error', () => undefined);
    this.sub.on('error', () => undefined);

    void this.sub.psubscribe(`${CHANNEL_PREFIX}*`);
    this.sub.on('pmessage', (_pattern, channel, raw) => {
      const matchId = channel.slice(CHANNEL_PREFIX.length);
      try {
        const message = JSON.parse(raw) as WsServerMessage;
        for (const handler of this.handlers) {
          handler(matchId, message);
        }
      } catch {
        // Ignore malformed messages
      }
    });
  }

  async publish(matchId: string, message: WsServerMessage): Promise<void> {
    await this.pub.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(message));
  }

  subscribe(handler: EventBusHandler): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  async close(): Promise<void> {
    await Promise.all([
      this.pub.quit().catch(() => undefined),
      this.sub.quit().catch(() => undefined),
    ]);
  }
}
