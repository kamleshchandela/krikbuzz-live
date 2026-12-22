# Architecture Decisions

1. **Fastify + raw `ws` instead of Socket.IO**: Lower memory overhead on 512 MB Render free instances, matches the exact `/ws?matchId&since` contract, and enables single-string serialization across rooms.
2. **PostgreSQL `FOR SHARE` vs `FOR UPDATE` for prediction lock**: Prediction inserts lock the match row `FOR SHARE` while ball commits lock `FOR UPDATE`, eliminating lock-boundary races even across multiple API instances without distributed app mutexes.
3. **Deterministic seeded match scripts + `commentary_cache`**: Pre-generated deliveries repeat across cycles with `SIM_SEED`, allowing commentary to be cached by ball-facts hash and served with zero LLM calls during steady-state operation.
4. **Intent-only LLM for Ask**: The LLM never formats match numbers; it only emits a validated `{ intent, playerName?, innings? }` enum when the deterministic English/Hinglish parser is unsure, guaranteeing zero hallucinated stats.
5. **In-memory 500-ball ring buffer**: Serves hot reads and short reconnect replays from RAM without hitting Supabase egress or connection pools.
