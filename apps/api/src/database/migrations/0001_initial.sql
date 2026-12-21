CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS matches (
  id text PRIMARY KEY,
  title text NOT NULL,
  team_a jsonb NOT NULL,
  team_b jsonb NOT NULL,
  status text NOT NULL DEFAULT 'live',
  cycle integer NOT NULL DEFAULT 1,
  script_no integer NOT NULL DEFAULT 0,
  innings integer NOT NULL DEFAULT 1,
  ball_index integer NOT NULL DEFAULT 0,
  last_seq bigint NOT NULL DEFAULT 0,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS balls (
  match_id text NOT NULL,
  seq bigint NOT NULL,
  cycle integer NOT NULL,
  innings integer NOT NULL,
  over_no integer NOT NULL,
  ball_in_over integer NOT NULL,
  legal boolean NOT NULL,
  batter_id text NOT NULL,
  batter_name text NOT NULL,
  non_striker_id text NOT NULL,
  non_striker_name text NOT NULL,
  bowler_id text NOT NULL,
  bowler_name text NOT NULL,
  runs_batter integer NOT NULL,
  runs_extra integer NOT NULL,
  extra_type text,
  wicket jsonb,
  score jsonb NOT NULL,
  commentary text,
  commentary_source text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_cycle_inn_seq
  ON balls (match_id, cycle, innings, seq);

CREATE TABLE IF NOT EXISTS predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id text NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle integer NOT NULL,
  innings integer NOT NULL,
  over_no integer NOT NULL,
  bucket text NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  points integer,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'scored', 'void')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_predictions_user_match_cycle_inn_over UNIQUE (user_id, match_id, cycle, innings, over_no)
);

CREATE INDEX IF NOT EXISTS idx_predictions_match_cycle_inn_over
  ON predictions (match_id, cycle, innings, over_no);

CREATE TABLE IF NOT EXISTS leaderboard (
  match_id text NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  points integer NOT NULL DEFAULT 0,
  correct integer NOT NULL DEFAULT 0,
  total integer NOT NULL DEFAULT 0,
  PRIMARY KEY (match_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_match_points
  ON leaderboard (match_id, points DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
  id bigserial PRIMARY KEY,
  match_id text NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name text NOT NULL,
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_match_id_desc
  ON chat_messages (match_id, id DESC);

CREATE TABLE IF NOT EXISTS commentary_cache (
  facts_hash text PRIMARY KEY,
  text text NOT NULL,
  source text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS innings_summaries (
  match_id text NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle integer NOT NULL,
  innings integer NOT NULL,
  highlights jsonb NOT NULL,
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, cycle, innings)
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  keys jsonb NOT NULL,
  last_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable Row Level Security with no public policies so Supabase PostgREST cannot expose tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE balls ENABLE ROW LEVEL SECURITY;
ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboard ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE commentary_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE innings_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
