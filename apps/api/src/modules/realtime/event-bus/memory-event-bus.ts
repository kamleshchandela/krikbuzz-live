import type { WsServerMessage } from '@krikbuzz/contracts';
import type { EventBus, EventBusHandler } from './event-bus.interface.js';

export class MemoryEventBus implements EventBus {
  private readonly handlers = new Set<EventBusHandler>();

  async publish(matchId: string, message: WsServerMessage): Promise<void> {
    for (const handler of this.handlers) {
      handler(matchId, message);
    }
  }

  subscribe(handler: EventBusHandler): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }
}
