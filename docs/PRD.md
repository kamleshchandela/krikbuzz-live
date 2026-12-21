# Krikbuzz Live — Product Requirements Document (Summary Reference)

- **Version**: 1.0 (22 December 2026)
- **Roles**: Guest (read-only), `fan` (predict, chat, ask), `admin` (`fan` + simulate).
- **Goals**:
  1. Every ball reaches every connected fan in under 1 second (`p95 < 500 ms`, `max < 1000 ms` at 50 clients).
  2. Reconnecting fans receive every missed ball in ascending `seq` order with zero duplicates.
  3. Scoreboard rebuilt from recorded balls matches live state 100%.
  4. AI never invents a match number (intent-only Ask, facts-validated Commentary & Summary).
  5. Zero monthly running cost (Render free web service + Supabase Postgres free tier + Gemini/Groq free tiers + template fallbacks).
- **Bonus Features Implemented**:
  - Installable PWA with offline shell & cached scorecard (`apps/web/public/manifest.webmanifest`, `apps/web/public/sw.js`).
  - Opt-in Web Push wicket alerts with VAPID keys & 5-minute cooldown (`apps/api/src/modules/push`).
  - Voice Ask & Speak Answer via browser Web Speech API (`apps/web/src/features/ask/AskPanel.tsx`).
