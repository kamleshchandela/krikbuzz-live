# AGENTS.md

Guidelines for contributors and AI agents working on **Krikbuzz Live**:

1. **Contract Fidelity**: Never rename endpoints, payload fields, error codes, or WebSocket message types defined in `docs/PRD.md` Section 8 & 9 and `packages/contracts`.
2. **Pure Cricket Engine**: `packages/cricket-engine` must remain 100% pure TypeScript with zero I/O, zero wall-clock calls, and deterministic seeded RNG.
3. **Architecture Boundaries**:
   - API controllers contain zero business logic (delegate to services).
   - Only repositories touch Drizzle/Postgres.
   - Web features (`apps/web/src/features/*`) do not import from each other's internals.
4. **AI Grounding**: Never allow an LLM to generate match statistics or numbers in Ask/Summary responses. All stats must be queried from recorded match data and formatted server-side.
5. **Persist Before Broadcast**: In the ball pipeline, commit the database transaction (match lock, seq increment, ball insert, state update, prediction lock/score) before publishing to the EventBus.
6. **Verification**: Run `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, and `pnpm build` before committing.
