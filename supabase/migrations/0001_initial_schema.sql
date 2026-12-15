-- 0001_initial_schema.sql
-- Initial Blockgame schema with Row Level Security enabled in the same migration
-- for every table. Direct client writes to economy, progress, and leaderboard
-- tables are disallowed; all mutations go through Edge Functions using service_role.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Player',
  avatar_id TEXT NOT NULL DEFAULT 'default',
  is_guest BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_owner_select"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id AND deleted_at IS NULL);

-- 2. level_progress
CREATE TABLE public.level_progress (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  level_id INTEGER NOT NULL CHECK (level_id BETWEEN 1 AND 100),
  best_moves INTEGER NOT NULL CHECK (best_moves > 0),
  best_stars SMALLINT NOT NULL CHECK (best_stars BETWEEN 0 AND 3),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  skipped BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (user_id, level_id)
);

ALTER TABLE public.level_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "level_progress_owner_select"
  ON public.level_progress
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 3. coin_ledger
CREATE TABLE public.coin_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL CHECK (delta <> 0),
  reason TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, idempotency_key)
);

ALTER TABLE public.coin_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "coin_ledger_owner_select"
  ON public.coin_ledger
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 4. iap_transactions
CREATE TABLE public.iap_transactions (
  transaction_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  coins_granted INTEGER NOT NULL DEFAULT 0 CHECK (coins_granted >= 0),
  entitlements TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.iap_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "iap_transactions_owner_select"
  ON public.iap_transactions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 5. ad_rewards
CREATE TABLE public.ad_rewards (
  reward_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ad_network_tx_id TEXT NOT NULL UNIQUE,
  coins_granted INTEGER NOT NULL CHECK (coins_granted >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.ad_rewards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ad_rewards_owner_select"
  ON public.ad_rewards
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 6. owned_cosmetics
CREATE TABLE public.owned_cosmetics (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cosmetic_id TEXT NOT NULL,
  equipped BOOLEAN NOT NULL DEFAULT FALSE,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, cosmetic_id)
);

ALTER TABLE public.owned_cosmetics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owned_cosmetics_owner_select"
  ON public.owned_cosmetics
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 7. level_scores
CREATE TABLE public.level_scores (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  level_id INTEGER NOT NULL CHECK (level_id BETWEEN 1 AND 100),
  moves INTEGER NOT NULL CHECK (moves > 0),
  stars SMALLINT NOT NULL CHECK (stars BETWEEN 0 AND 3),
  move_string TEXT NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, level_id)
);

ALTER TABLE public.level_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "level_scores_owner_select"
  ON public.level_scores
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 8. pack_releases
CREATE TABLE public.pack_releases (
  version INTEGER PRIMARY KEY CHECK (version > 0),
  pack_hash TEXT NOT NULL CHECK (char_length(pack_hash) = 64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pack_releases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pack_releases_authenticated_select"
  ON public.pack_releases
  FOR SELECT
  TO authenticated
  USING (TRUE);

CREATE INDEX idx_coin_ledger_user_created ON public.coin_ledger (user_id, created_at DESC);
CREATE INDEX idx_level_scores_level_moves ON public.level_scores (level_id, moves ASC, submitted_at ASC);
