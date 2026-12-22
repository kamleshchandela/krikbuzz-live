# Deployment Guide (Render + Supabase Free Tier)

1. **Supabase Postgres (Singapore)**:
   - Create a free project in Singapore.
   - Copy the **Session Pooler** connection string (`postgres://...pooler.supabase.com:5432/postgres`), not the direct IPv6-only host.
   - Migrations automatically enable Row Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) with no public policies so PostgREST exposes nothing.

2. **Optional Free LLM Keys**:
   - Create a Gemini API key (`GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_DAILY_BUDGET=300`) and/or Groq API key (`GROQ_MODEL=openai/gpt-oss-20b`, `GROQ_DAILY_BUDGET=80`).
   - Leaving both blank works cleanly using template commentary, deterministic Ask parsing, and Layer 1 moderation.

3. **Render Free Web Service (Singapore)**:
   - Push repository to GitHub.
   - Create a Render Web Service from `render.yaml` (`runtime: docker`, `plan: free`, `region: singapore`).
   - Configure required secrets in Render Dashboard: `DATABASE_URL`, `JWT_SECRET` (32+ random bytes), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SIM_SEED`, and optional AI/VAPID keys.
   - Container entrypoint runs `migrate.js`, `seed.js`, and `main.js` idempotently.

4. **Keep-Alive & Load Verification**:
   - Add an external monitor (UptimeRobot or cron-job.org) pinging `GET https://<your-app>/api/health` every 5 minutes.
   - Verify live performance with:
     ```bash
     TARGET_HTTP=https://<your-app> node tests/load/load-test.mjs
     TARGET_HTTP=https://<your-app> node tests/load/reconnect-test.mjs
     ```
