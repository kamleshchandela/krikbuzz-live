<div align="center">

# KRIKBUZZ LIVE

**Real-Time Mobile-First T20 Cricket Match Centre with Zero-Gap WebSocket Replay, Over Predictions & Grounded AI**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8_Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](tsconfig.base.json)
[![Node.js](https://img.shields.io/badge/Node.js-24_LTS-339933?style=flat-square&logo=node.js&logoColor=white)](Dockerfile)
[![NestJS](https://img.shields.io/badge/NestJS-Fastify_Monolith-E0234E?style=flat-square&logo=nestjs&logoColor=white)](apps/api/src/main.ts)
[![React](https://img.shields.io/badge/React-19_%2B_Vite_PWA-61DAFB?style=flat-square&logo=react&logoColor=black)](apps/web/src/main.tsx)
[![Postgres](https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-4169E1?style=flat-square&logo=postgresql&logoColor=white)](apps/api/src/database/schema/index.ts)
[![License: MIT](https://img.shields.io/badge/License-MIT-B6F23A?style=flat-square)](LICENSE)

[**Live App**](https://krikbuzz-live-1-jp69.onrender.com) · [**Architecture**](ARCHITECTURE.md) · [**Walkthrough Video**](#-3d-layered-architecture--delivery-workflow) · [**UI Showcase**](#-live-broadcast-ui-showcase) · [**Feature Status**](#-feature-status-problem-statement-coverage) · [**API Contract**](#-api--websocket-contract) · [**Benchmarks**](#-verified-benchmarks--tests) · [**Quick Start**](#-quick-start--test-logins) · [**AI Log**](#-ai-usage-log)

</div>

---

## Core Engineering Guarantees

| Challenge | Solution Built | Verified Outcome |
|---|---|---|
| **Sub-second score delivery** | Raw `ws` hub serializes each event **once** per room and pushes straight to `LIVE` sockets | **7 ms p95 / 8 ms max** across **50 clients** locally |
| **Zero missed / duplicate balls** | Server `BUFFERING -> snapshot -> replay(seq > since) -> flush -> LIVE` + client gap REST catch-up | **0 missed, 0 duplicate** after `10s` disconnect |
| **Race-free over predictions** | Postgres `FOR SHARE` on prediction insert vs `FOR UPDATE` on ball commit + unique constraint | Zero lock-boundary races across instances |
| **AI never invents numbers** | LLM selects an intent enum only (`Ask`) or writes single-ball flavor (`Commentary`) verified by validator | Out-of-scope & prompt injections deterministically refused |
| **Runs at \$0/month** | Single Render 512 MB Docker monolith + Supabase Session Pooler + RAM ring buffer + daily AI budgets | Starts and works cleanly even with zero AI keys |

---

## 3D Layered Architecture & Delivery Workflow

Every ball in the live `demo` match (every `2.5s`, cycling infinitely) and `practice` match flows through **5 strict architectural layers**—persisting to Postgres **before** broadcasting to any connected fan, while AI enrichment runs asynchronously so LLM latency never stalls the scoreboard.

> **3D Architecture Walkthrough Video & Interactive Explorer (`/architecture`)**: Watch the [**38s 3D System Workflow Film**](docs/media/architecture-workflow.mp4) auto-playing below (`720p HD` MP4 with audio on click) — or open the live app's lazy-loaded **`/architecture`** route to **drag and orbit the 3D cascade with your cursor, zoom, adjust layer Z-depth, and trace Steps 1–6**.

| 3D Architecture Walkthrough (Auto-Playing Loop · Click for Full HD Audio) | Interactive 3D Browser Explorer (`/architecture`) |
|---|---|
| [![3D Architecture Walkthrough Video](docs/media/architecture-workflow.webp)](docs/media/architecture-workflow.mp4) | ![Interactive 3D Architecture & Ball Pipeline Explorer](docs/screenshots/architecture-3d.png) |
| [**▶ Open Full 38s 720p HD Video with Audio (`architecture-workflow.mp4`)**](docs/media/architecture-workflow.mp4) | **Cursor Drag Orbit · Zoom · Depth Slider · Live Step Tracer** |

### Native GitHub System Topology

```mermaid
flowchart TB
  L1["LAYER 1 · CLIENT EDGE (React 19 PWA + Vite + Framer Motion)<br/>Tracks lastSeq · Gap REST Catch-Up · Jittered Backoff Reconnect"]
  L2["LAYER 2 · REALTIME GATEWAY (NestJS + Fastify · 512 MB Process)<br/>AuthGuard · Rate Limits · WsHubService: BUFFERING → Replay → Flush → LIVE"]
  L3["LAYER 3 · DETERMINISTIC DOMAIN & PUB/SUB<br/>packages/cricket-engine (0 I/O · SIM_SEED) · SimulatorService · EventBus"]
  L4["LAYER 4 · ACID STORAGE & RAM RING<br/>Postgres FOR UPDATE/SHARE · seq++ · Score 10/3/0 · 500-Ball RAM Ring"]
  L5["LAYER 5 · BOUNDED AI & WEB PUSH (Async Queue)<br/>Gemini → Groq → Templates · Daily Budgets · commentary_cache · VAPID Push"]

  L1 <-->|"HTTPS /api/* & WSS /ws?matchId&since"| L2
  L2 <-->|"Domain Calls & Single-Serialized Publish"| L3
  L3 -->|"ACID TX Commit (Steps 2-3)"| L4
  L3 -.->|"Non-Blocking Async Enqueue (Step 6)"| L5
```

### Temporal Execution Flow (Per Delivery & Reconnect)

```mermaid
sequenceDiagram
  autonumber
  participant Sim as Simulator / Admin
  participant Eng as cricket-engine (Pure TS)
  participant DB as Postgres (ACID TX)
  participant Mem as 500-Ball RAM Ring
  participant Bus as EventBus + WsHub
  participant Fan as Connected / Reconnecting Fan
  participant AI as Async AI & Push Queue

  Sim->>Eng: applyDelivery(state, nextBall)
  Sim->>DB: BEGIN -> SELECT matches FOR UPDATE
  DB->>DB: seq = last_seq + 1, insert ball, update state
  opt Over Completed or Innings Ended
    DB->>DB: Score predictions (10/3/0) & upsert leaderboard
  end
  DB-->>Sim: COMMIT (Persist Before Broadcast)
  Sim->>Mem: Append ball to 500-ball ring buffer
  Sim->>Bus: Publish ball (+ window / leaderboard)
  Bus->>Fan: Serialize JSON once -> send to all LIVE sockets (<10ms)
  Sim--)AI: Enqueue uncached commentary / innings summary / wicket push
```

---

## Live Broadcast UI Showcase

Built with a flat **"Broadcast" television scorecard aesthetic** (high-contrast `#0A0F1C` dark & crisp `#F5F7FB` light modes, self-hosted `Barlow Condensed` condensed numerals + `Inter` UI text, original team SVG crests, compressed `<video>` + `<picture>` media with zero uncredited or branded sports footage, and `prefers-reduced-motion` aware animations).

| Desktop Match Centre (`1440px` — 3 Columns) | Home Screen (`1440px` — Opens Directly on Live Match) |
|---|---|
| ![Desktop Match Centre](docs/screenshots/match-desktop.png) | ![Home Desktop](docs/screenshots/home-desktop.png) |

| Tablet (`768px`) | Mobile Live (`390px`) | Split Sign-In (`1440px`) |
|---|---|---|
| ![Match Tablet](docs/screenshots/match-tablet.png) | ![Match Mobile](docs/screenshots/match-mobile.png) | ![Sign In Split Layout](docs/screenshots/signin-desktop.png) |

---

## Feature Status (Problem Statement Coverage)

| Code | Requirement | Status | Implementation Highlights |
|---|---|---|---|
| **M1** | Auth & Server Roles | Done | `argon2id` password hashing, pinned 7-day JWT, `@Roles('fan' \| 'admin')` + global `AuthGuard`; signup ignores client `role` ([auth module](apps/api/src/modules/auth)) |
| **M2** | Sequenced Feed & Pure Scorecard | Done | Pure deterministic `packages/cricket-engine` (0 I/O); monotonic `seq`; exact runs, wickets, legal overs, CRR/RRR, target, partnerships, FOW, SVG charts |
| **M3** | `< 1s` WS Fan-Out & Exact Replay | Done | Raw `/ws?matchId&since` 5-stage state machine, once-per-room JSON serialization, client gap detection & exponential backoff ([ws-hub.service.ts](apps/api/src/modules/realtime/ws-hub.service.ts)) |
| **M4** | Over Predictions & Leaderboard | Done | Postgres `FOR SHARE` vs `FOR UPDATE` prevents lock-boundary races; `10/3/0` scoring, mid-over innings end scoring, `void` unplayed overs, cumulative ranking |
| **M5** | Realtime Chat & Moderation | Done | Sliding window `5 msg / 10s` (`429 Retry-After`); normalized English/Hindi/Hinglish/Gujarati Layer 1 + optional Layer 2 LLM classifier (`422 CHAT_BLOCKED`) |
| **M6** | Grounded AI Commentary & Ask | Done | Non-blocking batched commentary cached by facts hash (`commentary_cache`) with digit/player validator; intent-only Ask returns verified answers + data breakdown tables |
| **M7** | Responsive UI & Accessibility | Done | Mobile (`360/390px` bottom tabs), tablet (`768px`), desktop (`1440px` 3-col); skeletons, empty/error/retry/offline banners, keyboard focus, `aria-live` score announcements |
| **G1** | Multi-Instance Redis Pub/Sub | Done | Swappable `MemoryEventBus` \| `RedisEventBus`, Redis simulator lease, [docker-compose.yml](infra/docker-compose.yml) (2 APIs + Redis + Postgres + nginx) & [multi-instance-test.mjs](tests/load/multi-instance-test.mjs) |
| **G2** | AI Innings Summary (3 Highlights) | Done | Server computes exact Top Scorer, Best Bowling, Biggest Over + validates every digit before storing in `innings_summaries` ([summary.service.ts](apps/api/src/modules/ai/summary/summary.service.ts)) |
| **Bonus 1** | Web Push Wicket Notifications | Done | Opt-in VAPID Web Push ([push.service.ts](apps/api/src/modules/push/push.service.ts) + [sw.js](apps/web/public/sw.js)), throttled max 1 per 5 min, expired `410/404` cleanup |
| **Bonus 2** | Offline PWA Scorecard | Done | Installable `manifest.webmanifest` + service worker caching app shell & `/api/matches*` scorecard responses with offline status indicator |
| **Bonus 3** | Voice "Ask the Match" | Done | Browser Web Speech API voice input & speech synthesis output in `AskPanel.tsx` (hidden automatically when unsupported) |

---

## API & WebSocket Contract

Full request/response examples are documented in [docs/API.md](docs/API.md). Base path: `/api`. Standard error format: `{ "error": { "code": "STRING_CODE", "message": "..." } }`.

| Endpoint / Socket | Auth | Purpose |
|---|---|---|
| `GET /api/health` | Public | Liveness probe (`200 { "status": "ok" }`, zero DB calls) |
| `POST /api/auth/signup` · `POST /api/auth/login` · `GET /api/auth/me` | Public / Fan | Register `fan`, login, inspect current authenticated user |
| `GET /api/matches` · `GET /api/matches/:id` · `GET /api/matches/:id/balls?since=` | Public | Match list, live scorecard + open window, exclusive `seq > since` replay |
| `POST /api/matches/:id/predictions` · `GET /api/matches/:id/predictions/me` | Fan | Submit next-over prediction (`0-5`, `6-10`, `11+`), view personal history |
| `GET /api/matches/:id/leaderboard` | Optional | Ranked cumulative leaderboard + caller's own pinned rank |
| `GET /api/matches/:id/chat?before=` · `POST /api/matches/:id/chat` | Public / Fan | Paginated match chat & moderated realtime posting |
| `POST /api/matches/:id/ask` | Fan | Grounded match Q&A returning `{ answer, grounded, intent, table }` |
| `POST /api/matches/:id/simulate` | Admin | Manually step `practice` or `demo` deliveries (`{ count?: 1..36 }`) |
| `GET /api/push/vapid-public-key` · `POST\|DELETE /api/push/subscribe` | Public / Fan | VAPID public key & opt-in push subscription management |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Streams `snapshot`, `ball`, `commentary`, `chat`, `leaderboard`, `window`, `presence`, `summary`, `ping` |

---

## Verified Benchmarks & Tests

### Observed Local Verification (Current Build on `http://127.0.0.1:4000` + Supabase Postgres)

| Check | Command / Harness | Observed Result |
|---|---|---|
| **Workspace Build, Lint & Typecheck** | `pnpm build` · `pnpm lint` · `pnpm typecheck` | **Passed** (`0` ESLint errors, `0` TypeScript errors across 4 packages) |
| **Cricket Engine Unit Invariants** | `pnpm --filter @krikbuzz/cricket-engine test` | **7 / 7 passed** (`src/__tests__/engine.spec.ts`) |
| **API Module Unit Tests** | `pnpm --filter @krikbuzz/api test:unit` | **17 / 17 passed** (prediction scoring, env, Ask grounding, Layer-1 moderation, rate limiter, commentary validator) |
| **50-Client WS Load Test** | `TARGET_HTTP=http://127.0.0.1:4000 node tests/load/load-test.mjs` | `clients: 50`, `ballsChecked: 5` -> **`fanoutP95Ms: 7 ms`**, **`fanoutMaxMs: 8 ms`**, **`missedOrDuplicate: 0`** |
| **10s Disconnect Replay Test** | `TARGET_HTTP=http://127.0.0.1:4000 DISCONNECT_MS=10000 node tests/load/reconnect-test.mjs` | `lastSeqBeforeDisconnect: 1699`, `replayedAndLiveCount: 6` (`1700`–`1705`), **`missedOrDuplicate: 0`** |
| **Headless Chrome Browser E2E** | CDP suite at `360x800`, `390x844`, `768x1024`, `1440x900` | **All 24 assertions passed**: `0` console errors, `0` page exceptions, `0` unexpected HTTP errors, zero horizontal scroll |
| **Compressed Media Assets** | `pnpm exec tsx scripts/optimize-media.ts` | `hero-stadium.mp4` (`877 KB`), `hero-stadium.webm` (`852 KB`), `hero-stadium-poster.webp` (`62 KB`), `cricket-ball-grass.webp` (`83 KB`), `og-preview.jpg` (`115 KB`) |

### Live Production Benchmarks (Render Free Tier · Singapore)
Verified directly against the live deployment at **[https://krikbuzz-live-1-jp69.onrender.com](https://krikbuzz-live-1-jp69.onrender.com)**:
```bash
TARGET_HTTP=https://krikbuzz-live-1-jp69.onrender.com node tests/load/load-test.mjs
TARGET_HTTP=https://krikbuzz-live-1-jp69.onrender.com DISCONNECT_MS=20000 node tests/load/reconnect-test.mjs
```
- **Live URL**: https://krikbuzz-live-1-jp69.onrender.com (`GET /api/health` -> `200 { "status": "ok" }`)
- **50-Client Load Test Output**: `{"clients":50,"ballsChecked":5,"fanoutP95Ms":18,"fanoutMaxMs":40,"missedOrDuplicate":0}`
- **20s Reconnect Replay Output**: `{"disconnectedMs":20000,"lastSeqBeforeDisconnect":3486,"replayedAndLiveCount":10,"firstReplayedSeq":3487,"lastSeqReceived":3496,"missedOrDuplicate":0}`

---

## Quick Start & Test Logins

<details open>
<summary><strong>1. Local Development & Production Commands</strong></summary>

1. **Copy environment template**:
   ```bash
   cp .env.example .env
   ```
   Set `DATABASE_URL` (use Supabase **Session Pooler** URI for IPv4 compatibility), `JWT_SECRET` (32+ random characters), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `SIM_SEED`. `GEMINI_API_KEY` and `GROQ_API_KEY` are optional—set `GEMINI_DAILY_BUDGET=0` and `GROQ_DAILY_BUDGET=0` for zero external LLM calls during local development.
2. **Install, migrate, seed, and start**:
   ```bash
   pnpm install
   pnpm db:migrate
   pnpm db:seed
   pnpm dev
   ```
3. **Production single-server build** (API serves the Vite SPA from `apps/web/dist`):
   ```bash
   pnpm build
   node apps/api/dist/main.js
   ```
4. **Contract, Integration & Redis Cluster Tests**:
   ```bash
   pnpm test:contract       # Requires DATABASE_URL
   pnpm test:integration    # Requires DATABASE_URL
   docker compose -f infra/docker-compose.yml up --build
   node tests/load/multi-instance-test.mjs
   ```

</details>

<details open>
<summary><strong>2. Test Logins & Role Access</strong></summary>

| Role | Access Method | Capabilities |
|---|---|---|
| **Guest** | Open `/` or `/match/demo` unauthenticated | Watch live WS stream, scorecard, progression charts, leaderboard, read-only chat |
| **Fan** | Self-register at `/signup` (email, 8–128 char password, 2–30 char name; client `role` ignored server-side) | Guest rights + over predictions, live chat, grounded Ask, opt-in push alerts |
| **Admin** | Seeded idempotently from `ADMIN_EMAIL` & `ADMIN_PASSWORD` (`.env.example` local default: `admin@krikbuzz.live` / `ChangeMeAdmin123!`; live service uses private Render secrets) | Fan rights + `/admin` panel and `POST /api/matches/:id/simulate` (`fan` tokens receive `403 FORBIDDEN`) |

</details>

---

## AI Usage Log

Built with Antigravity / Gemini AI coding assistance following strict modular invariants in `AGENTS.md` and `docs/PRD.md`:

| Area | AI Assistance | Engineering Review & Verification |
|---|---|---|
| **Pure Cricket Engine** | Generated T20 scoring rules, seeded script generator, extras/free-hit handling, and scorecard rebuilders (`packages/cricket-engine`). | Audited zero I/O or wall-clock calls; verified 7 Vitest invariants (legal balls/over, batter + extras = total, `<= 10` wickets, scorecard reconstruction parity). |
| **API Modules & Migrations** | Scaffolded NestJS controllers/services/repositories, Zod contracts, and Drizzle Postgres schema/migrations. | Verified strict Controller -> Service -> Repository boundaries, `FOR SHARE`/`FOR UPDATE` prediction lock serialization, persist-before-broadcast ordering, and `argon2id` + `AuthGuard` role enforcement. |
| **Realtime Fan-Out Optimization** | Built 5-stage `BUFFERING -> LIVE` WebSocket hub and Memory/Redis `EventBus` adapters. | Diagnosed a `1,355 ms` 50-client fan-out bottleneck caused by per-socket DB reloads against remote Supabase; scoped DB sync to Redis multi-instance mode only, cutting 50-client fan-out to **`7 ms p95 / 8 ms max`**. |
| **Broadcast UI & Real Media** | Created React 19 UI components, Framer Motion boundary/wicket cues, SVG progression charts, and `sharp`/`ffmpeg` media pipelines. | Replaced unverified assets with licensed photography/video ([docs/CREDITS.md](docs/CREDITS.md)), visually verified screenshots at 4 viewports, and fixed Share clipboard fallback, tablet nav wrapping, and active-cycle feed filtering. |
| **Grounded AI & Moderation** | Built `LlmRouterService`, daily caps, `429/503` circuit breakers, deterministic Ask parser, SHA-256 `commentary_cache`, and Layer-1 abuse filter. | Verified LLM never writes Ask numbers (out-of-scope & injection refusals tested), `422` chat blocking preserves banter, and zero-key mode runs seamlessly via templates. |

---

## Repository Map & Walkthrough Notes

- **Monorepo Layout**: `apps/api` (NestJS + Fastify), `apps/web` (React + Vite PWA), `packages/contracts` (Zod), `packages/cricket-engine` (pure TS rules), `infra/` (Docker Compose 2-instance Redis demo), `scripts/` (Pexels fetch + Sharp/FFmpeg compression), `tests/` (unit/contract/integration/load/E2E), `docs/` (`DESIGN.md`, `API.md`, `DEPLOYMENT.md`, `CREDITS.md`, `DECISIONS.md`, `screenshots/`).
- **Related Docs**: [ARCHITECTURE.md](ARCHITECTURE.md) · [docs/DESIGN.md](docs/DESIGN.md) · [docs/API.md](docs/API.md) · [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/CREDITS.md](docs/CREDITS.md)
