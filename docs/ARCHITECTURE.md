# Architecture

Krikbuzz Live is a modular monolith built on **NestJS + Fastify** serving the **React Vite PWA** static bundle and raw `ws` WebSockets from a single process.

## Ball Pipeline (Persist Before Broadcast)
1. **Simulator** (`apps/api/src/modules/simulator`) picks the next delivery from a deterministic script seeded by `SIM_SEED`.
2. **Single Postgres Transaction**:
   - `SELECT ... FROM matches WHERE id = $1 FOR UPDATE`
   - `applyDelivery()` in `packages/cricket-engine` advances pure state and increments `seq = last_seq + 1`
   - `INSERT INTO balls` with template or cached commentary
   - `UPDATE matches` with new state and `last_seq`
   - If over ended: score open predictions (`points IS NULL`) and upsert `leaderboard`
   - If innings ended: void unplayed open predictions
3. **Commit**, then update the in-memory `MatchesSnapshotService` (500-ball ring buffer).
4. **Publish** to `EventBus` (`MemoryEventBus` or `RedisEventBus`).
5. **WebSocket Hub** (`WsHubService`) serializes the message **once** and fans out to every `LIVE` socket in the match room.
6. **Background Queue**: AI commentary generation, innings summaries, and Web Push wicket alerts run asynchronously without blocking steps 1–5.

## No-Gap, No-Duplicate Replay
1. Incoming `/ws?matchId=<id>&since=<seq>` socket joins room in `BUFFERING` state (new live `ball` events queue in its private buffer).
2. Server sends `snapshot`.
3. If `since` is provided, server loads `seq > since` from the 500-ball ring buffer (or Postgres if older) and sends ascending.
4. Server flushes buffered balls where `seq > lastSentSeq`.
5. Socket transitions to `LIVE`.
6. Client tracks `lastSeq`, ignores `seq <= lastSeq`, and fetches `/api/matches/:id/balls?since=lastSeq` if a gap is detected.

## Scaling to 100,000 Fans
At 100,000 fans (~24 MB/s outbound at ~600B per ball every 2.5s), single-node socket fan-out and free egress saturate first. The scaling path swaps `MemoryEventBus` for `RedisEventBus` (demonstrated in `infra/docker-compose.yml`), scales stateless WS gateway pods behind nginx/LB, moves snapshots/range replays behind CDN caching, and isolates simulator/AI workers from client gateways.
