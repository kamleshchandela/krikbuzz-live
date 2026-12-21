import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { BallEvent, WsServerMessage } from '@krikbuzz/contracts';
import { WebSocket, WebSocketServer } from 'ws';
import { ENV_TOKEN } from '../../common/auth.guard.js';
import type { AppEnv } from '../../config/env.js';
import { MatchesRepository } from '../matches/matches.repository.js';
import { MatchesSnapshotService } from '../matches/matches.snapshot.js';
import { EVENT_BUS_TOKEN, type EventBus } from './event-bus/event-bus.interface.js';

const MAX_BUFFERED_AMOUNT = 1_048_576; // 1 MB
const HEARTBEAT_INTERVAL_MS = 25_000;
const PRESENCE_THROTTLE_MS = 5_000;
const MAX_INBOUND_PAYLOAD = 1024; // 1 KB

type SocketState = 'BUFFERING' | 'LIVE';

interface ClientEntry {
  ws: WebSocket;
  matchId: string;
  state: SocketState;
  buffer: BallEvent[];
  lastSentSeq: number;
  isAlive: boolean;
}

@Injectable()
export class WsHubService implements OnModuleInit, OnModuleDestroy {
  private wss: WebSocketServer | null = null;
  private readonly rooms = new Map<string, Set<ClientEntry>>();
  private readonly lastPresenceBroadcast = new Map<string, number>();
  private readonly presenceTimers = new Map<string, NodeJS.Timeout>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private unsubscribeBus: (() => void) | null = null;
  private attachedServer: { on: (event: string, listener: (...args: unknown[]) => void) => void } | null = null;

  constructor(
    @Inject(EVENT_BUS_TOKEN) private readonly eventBus: EventBus,
    @Inject(MatchesSnapshotService) private readonly snapshotService: MatchesSnapshotService,
    @Inject(MatchesRepository) private readonly matchesRepo: MatchesRepository,
    @Inject(ENV_TOKEN) private readonly env: AppEnv,
  ) {}

  onModuleInit(): void {
    this.wss = new WebSocketServer({
      noServer: true,
      perMessageDeflate: false,
      maxPayload: MAX_INBOUND_PAYLOAD,
    });

    this.unsubscribeBus = this.eventBus.subscribe((matchId, message) => {
      this.handleBusMessage(matchId, message);
    });

    this.heartbeatTimer = setInterval(() => {
      this.runHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const timer of this.presenceTimers.values()) {
      clearTimeout(timer);
    }
    this.presenceTimers.clear();

    if (this.unsubscribeBus) {
      this.unsubscribeBus();
      this.unsubscribeBus = null;
    }

    if (this.wss) {
      for (const client of this.wss.clients) {
        client.terminate();
      }
      await new Promise<void>((resolve) => {
        this.wss!.close(() => resolve());
      });
      this.wss = null;
    }

    if (this.eventBus.close) {
      await this.eventBus.close();
    }
  }

  attachToHttpServer(server: {
    on: (
      event: string,
      listener: (req: IncomingMessage, socket: Duplex, head: Buffer) => void,
    ) => void;
  }): void {
    if (this.attachedServer === server) return;
    this.attachedServer = server as unknown as typeof this.attachedServer;

    server.on('upgrade', (req, socket, head) => {
      const urlRaw = req.url ?? '/';
      const parsed = new URL(urlRaw, 'http://localhost');
      if (parsed.pathname !== '/ws') {
        socket.destroy();
        return;
      }

      const matchId = parsed.searchParams.get('matchId')?.trim() ?? '';
      const sinceParam = parsed.searchParams.get('since');

      if (!matchId || !/^[a-zA-Z0-9_-]{1,64}$/.test(matchId)) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        socket.destroy();
        return;
      }

      let since: number | null = null;
      if (sinceParam !== null && sinceParam !== '') {
        const num = Number(sinceParam);
        if (!Number.isInteger(num) || num < 0) {
          socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
          socket.destroy();
          return;
        }
        since = num;
      }

      void this.handleUpgrade(req, socket, head, matchId, since);
    });
  }

  private async handleUpgrade(
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
    matchId: string,
    since: number | null,
  ): Promise<void> {
    if (!this.wss) {
      socket.destroy();
      return;
    }

    const detail = await this.snapshotService.getDetail(matchId);
    if (!detail) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      void this.onConnection(ws, matchId, since);
    });
  }

  private async onConnection(
    ws: WebSocket,
    matchId: string,
    since: number | null,
  ): Promise<void> {
    // 1. Register the socket in the room in BUFFERING state
    const entry: ClientEntry = {
      ws,
      matchId,
      state: 'BUFFERING',
      buffer: [],
      lastSentSeq: since ?? 0,
      isAlive: true,
    };

    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set<ClientEntry>();
      this.rooms.set(matchId, room);
    }
    room.add(entry);

    ws.on('pong', () => {
      entry.isAlive = true;
    });

    ws.on('message', (data) => {
      entry.isAlive = true;
      try {
        const text = typeof data === 'string' ? data : data.toString('utf8');
        if (text === 'pong') return;
        const parsed = JSON.parse(text) as { type?: string };
        if (parsed?.type === 'pong') {
          entry.isAlive = true;
        }
      } catch {
        // Ignore non-JSON or unrecognized client messages
      }
    });

    ws.on('close', () => {
      this.removeClient(entry);
    });

    ws.on('error', () => {
      this.removeClient(entry);
    });

    this.schedulePresenceBroadcast(matchId);

    try {
      // 2. Send snapshot from in-memory snapshot service (only query DB on secondary Redis instances)
      if (this.env.REDIS_URL) {
        const row = await this.matchesRepo.findMatchById(matchId);
        if (row) {
          this.snapshotService.syncStateFromExternal(matchId, row.state);
        }
      }
      const detail = await this.snapshotService.getDetail(matchId);
      if (!detail || ws.readyState !== WebSocket.OPEN) {
        this.removeClient(entry);
        return;
      }

      const snapshotMsg: WsServerMessage = {
        type: 'snapshot',
        match: detail.match,
        score: detail.score,
        scorecard: detail.scorecard,
        latestSeq: detail.match.lastSeq,
        openWindow: detail.openWindow,
        lockedWindow: detail.lockedWindow,
      };
      this.safeSend(entry, JSON.stringify(snapshotMsg));

      // 3. If since was supplied, load balls with seq > since and send in ascending order
      if (since !== null) {
        const replay = await this.snapshotService.getBallsSince(matchId, since, 5000);
        if (replay && ws.readyState === WebSocket.OPEN) {
          for (const ball of replay.balls) {
            if (ball.seq > entry.lastSentSeq) {
              this.safeSend(entry, JSON.stringify(ball));
              entry.lastSentSeq = ball.seq;
            }
          }
        }
      } else {
        entry.lastSentSeq = detail.match.lastSeq;
      }

      // 4. Flush buffered balls with seq > lastSentSeq
      if (ws.readyState === WebSocket.OPEN) {
        entry.buffer.sort((a, b) => a.seq - b.seq);
        for (const bufferedBall of entry.buffer) {
          if (bufferedBall.seq > entry.lastSentSeq) {
            this.safeSend(entry, JSON.stringify(bufferedBall));
            entry.lastSentSeq = bufferedBall.seq;
          }
        }
        entry.buffer = [];
        // 5. Switch socket to LIVE
        entry.state = 'LIVE';
        this.safeSend(
          entry,
          JSON.stringify({ type: 'presence', online: this.rooms.get(matchId)?.size ?? 1 }),
        );
      }
    } catch {
      this.removeClient(entry);
      ws.close();
    }
  }

  private removeClient(entry: ClientEntry): void {
    const room = this.rooms.get(entry.matchId);
    if (room) {
      room.delete(entry);
      if (room.size === 0) {
        this.rooms.delete(entry.matchId);
      }
      this.schedulePresenceBroadcast(entry.matchId);
    }
  }

  private handleBusMessage(matchId: string, message: WsServerMessage): void {
    // Keep ring buffer in sync on secondary instances for commentary updates
    if (message.type === 'commentary') {
      this.snapshotService.updateCommentary(
        matchId,
        message.seq,
        message.text,
        message.source,
      );
    }

    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    // Serialize ONCE and send the exact same string to every LIVE socket
    const serialized = JSON.stringify(message);

    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.ws.bufferedAmount > MAX_BUFFERED_AMOUNT) {
        client.ws.terminate();
        this.removeClient(client);
        continue;
      }

      if (client.state === 'BUFFERING') {
        if (message.type === 'ball') {
          client.buffer.push(message);
        }
        continue;
      }

      if (message.type === 'ball') {
        if (message.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = message.seq;
      }

      this.safeSend(client, serialized);
    }
  }

  private safeSend(client: ClientEntry, payload: string): void {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    if (client.ws.bufferedAmount > MAX_BUFFERED_AMOUNT) {
      client.ws.terminate();
      this.removeClient(client);
      return;
    }
    client.ws.send(payload);
  }

  private runHeartbeat(): void {
    const pingPayload = JSON.stringify({ type: 'ping', ts: Date.now() });
    for (const room of this.rooms.values()) {
      for (const client of room) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.removeClient(client);
          continue;
        }
        if (client.ws.bufferedAmount > MAX_BUFFERED_AMOUNT) {
          client.ws.terminate();
          this.removeClient(client);
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
          client.ws.send(pingPayload);
        }
      }
    }
  }

  private schedulePresenceBroadcast(matchId: string): void {
    const now = Date.now();
    const last = this.lastPresenceBroadcast.get(matchId) ?? 0;
    const elapsed = now - last;

    if (elapsed >= PRESENCE_THROTTLE_MS) {
      this.emitPresence(matchId);
      return;
    }

    if (this.presenceTimers.has(matchId)) return;
    const delay = PRESENCE_THROTTLE_MS - elapsed;
    const timer = setTimeout(() => {
      this.presenceTimers.delete(matchId);
      this.emitPresence(matchId);
    }, delay);
    timer.unref?.();
    this.presenceTimers.set(matchId, timer);
  }

  private emitPresence(matchId: string): void {
    this.lastPresenceBroadcast.set(matchId, Date.now());
    const online = this.rooms.get(matchId)?.size ?? 0;
    const msg: WsServerMessage = { type: 'presence', online };
    const serialized = JSON.stringify(msg);
    const room = this.rooms.get(matchId);
    if (!room) return;
    for (const client of room) {
      if (client.state === 'LIVE') {
        this.safeSend(client, serialized);
      }
    }
  }

  getOnlineCount(matchId: string): number {
    return this.rooms.get(matchId)?.size ?? 0;
  }
}
