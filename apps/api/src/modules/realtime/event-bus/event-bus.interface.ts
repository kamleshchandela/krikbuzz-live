import type { WsServerMessage } from '@krikbuzz/contracts';

export type EventBusHandler = (matchId: string, message: WsServerMessage) => void;

export interface EventBus {
  publish(matchId: string, message: WsServerMessage): Promise<void>;
  subscribe(handler: EventBusHandler): () => void;
  close?(): Promise<void>;
}

export const EVENT_BUS_TOKEN = 'EVENT_BUS';
