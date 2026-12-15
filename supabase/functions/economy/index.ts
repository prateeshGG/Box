import crypto from 'node:crypto';
import { z } from 'zod';
import { IdempotencyKeySchema, parseStrictJson } from '../_shared/validation.js';
import type { CallerContext, InMemorySupabaseDb } from '../_shared/rlsSimulator.js';

export const HINT_COSTS = {
  next_move: 25,
  next_3_moves: 60,
  full_solution: 150,
} as const;

export const SKIP_LEVEL_COST = 120;
export const MAX_SKIPS_PER_CHAPTER = 2;
export const DAILY_REWARD_COINS = 50;

export const COSMETIC_CATALOG: Readonly<Record<string, number>> = {
  'cobalt-prism': 200,
  'emerald-block': 250,
  'neon-slate': 300,
  'cyan-spark': 150,
};

const SERVICE_CTX: CallerContext = { role: 'service_role', uid: null };

export const SpendHintSchema = z
  .object({
    levelId: z.number().int().min(1).max(100),
    tier: z.enum(['next_move', 'next_3_moves', 'full_solution']),
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();

export const SkipLevelSchema = z
  .object({
    levelId: z.number().int().min(1).max(100),
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();

export const ClaimDailyRewardSchema = z
  .object({
    dayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();

export const BuyCosmeticSchema = z
  .object({
    cosmeticId: z.string().min(1).max(64),
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();

export interface EconomyResponse {
  readonly status: number;
  readonly body:
    | { readonly ok: true; readonly balance: number; readonly idempotentReplay: boolean }
    | { readonly ok: false; readonly error: string };
}

function alreadyProcessed(db: InMemorySupabaseDb, userId: string, idempotencyKey: string): boolean {
  return db
    .selectCoinLedger(SERVICE_CTX, userId)
    .some((row) => row.idempotency_key === idempotencyKey);
}

export function handleSpendHint(
  db: InMemorySupabaseDb,
  userId: string | null,
  rawBody: string,
): EconomyResponse {
  if (!userId) return { status: 401, body: { ok: false, error: 'Unauthorized' } };
  const parsed = parseStrictJson(rawBody, SpendHintSchema);
  if (!parsed.ok) return { status: parsed.status, body: { ok: false, error: parsed.error } };

  const { levelId, tier, idempotencyKey } = parsed.data;
  if (alreadyProcessed(db, userId, idempotencyKey)) {
    return {
      status: 200,
      body: { ok: true, balance: db.getCoinBalance(SERVICE_CTX, userId), idempotentReplay: true },
    };
  }

  const cost = HINT_COSTS[tier];
  const balance = db.getCoinBalance(SERVICE_CTX, userId);
  if (balance < cost) {
    return { status: 402, body: { ok: false, error: 'Insufficient coins' } };
  }

  db.insertCoinLedger(SERVICE_CTX, {
    id: crypto.randomUUID(),
    user_id: userId,
    delta: -cost,
    reason: `hint:${tier}:level_${levelId}`,
    idempotency_key: idempotencyKey,
    created_at: new Date().toISOString(),
  });

  return {
    status: 200,
    body: { ok: true, balance: db.getCoinBalance(SERVICE_CTX, userId), idempotentReplay: false },
  };
}

export function handleSkipLevel(
  db: InMemorySupabaseDb,
  userId: string | null,
  rawBody: string,
): EconomyResponse {
  if (!userId) return { status: 401, body: { ok: false, error: 'Unauthorized' } };
  const parsed = parseStrictJson(rawBody, SkipLevelSchema);
  if (!parsed.ok) return { status: parsed.status, body: { ok: false, error: parsed.error } };

  const { levelId, idempotencyKey } = parsed.data;
  if (alreadyProcessed(db, userId, idempotencyKey)) {
    return {
      status: 200,
      body: { ok: true, balance: db.getCoinBalance(SERVICE_CTX, userId), idempotentReplay: true },
    };
  }

  const chapter = Math.ceil(levelId / 10);
  const chapterStart = (chapter - 1) * 10 + 1;
  const chapterEnd = chapter * 10;
  const skippedInChapter = db
    .selectLevelProgress(SERVICE_CTX, userId)
    .filter((r) => r.skipped && r.level_id >= chapterStart && r.level_id <= chapterEnd).length;

  if (skippedInChapter >= MAX_SKIPS_PER_CHAPTER) {
    return {
      status: 409,
      body: { ok: false, error: `Chapter skip limit (${MAX_SKIPS_PER_CHAPTER}) reached` },
    };
  }

  const balance = db.getCoinBalance(SERVICE_CTX, userId);
  if (balance < SKIP_LEVEL_COST) {
    return { status: 402, body: { ok: false, error: 'Insufficient coins' } };
  }

  db.insertCoinLedger(SERVICE_CTX, {
    id: crypto.randomUUID(),
    user_id: userId,
    delta: -SKIP_LEVEL_COST,
    reason: `skip:level_${levelId}`,
    idempotency_key: idempotencyKey,
    created_at: new Date().toISOString(),
  });

  db.upsertLevelProgress(SERVICE_CTX, {
    user_id: userId,
    level_id: levelId,
    best_moves: 999,
    best_stars: 0,
    completed_at: new Date().toISOString(),
    skipped: true,
  });

  return {
    status: 200,
    body: { ok: true, balance: db.getCoinBalance(SERVICE_CTX, userId), idempotentReplay: false },
  };
}

export function handleClaimDailyReward(
  db: InMemorySupabaseDb,
  userId: string | null,
  rawBody: string,
): EconomyResponse {
  if (!userId) return { status: 401, body: { ok: false, error: 'Unauthorized' } };
  const parsed = parseStrictJson(rawBody, ClaimDailyRewardSchema);
  if (!parsed.ok) return { status: parsed.status, body: { ok: false, error: parsed.error } };

  const { dayKey, idempotencyKey } = parsed.data;
  const effectiveKey = `daily:${dayKey}:${idempotencyKey}`;
  if (alreadyProcessed(db, userId, effectiveKey)) {
    return {
      status: 200,
      body: { ok: true, balance: db.getCoinBalance(SERVICE_CTX, userId), idempotentReplay: true },
    };
  }

  db.insertCoinLedger(SERVICE_CTX, {
    id: crypto.randomUUID(),
    user_id: userId,
    delta: DAILY_REWARD_COINS,
    reason: `daily_reward:${dayKey}`,
    idempotency_key: effectiveKey,
    created_at: new Date().toISOString(),
  });

  return {
    status: 200,
    body: { ok: true, balance: db.getCoinBalance(SERVICE_CTX, userId), idempotentReplay: false },
  };
}

export function handleBuyCosmetic(
  db: InMemorySupabaseDb,
  userId: string | null,
  rawBody: string,
): EconomyResponse {
  if (!userId) return { status: 401, body: { ok: false, error: 'Unauthorized' } };
  const parsed = parseStrictJson(rawBody, BuyCosmeticSchema);
  if (!parsed.ok) return { status: parsed.status, body: { ok: false, error: parsed.error } };

  const { cosmeticId, idempotencyKey } = parsed.data;
  if (alreadyProcessed(db, userId, idempotencyKey)) {
    return {
      status: 200,
      body: { ok: true, balance: db.getCoinBalance(SERVICE_CTX, userId), idempotentReplay: true },
    };
  }

  const price = COSMETIC_CATALOG[cosmeticId];
  if (price === undefined) {
    return { status: 404, body: { ok: false, error: 'Unknown cosmetic item' } };
  }

  const balance = db.getCoinBalance(SERVICE_CTX, userId);
  if (balance < price) {
    return { status: 402, body: { ok: false, error: 'Insufficient coins' } };
  }

  db.insertCoinLedger(SERVICE_CTX, {
    id: crypto.randomUUID(),
    user_id: userId,
    delta: -price,
    reason: `cosmetic:${cosmeticId}`,
    idempotency_key: idempotencyKey,
    created_at: new Date().toISOString(),
  });

  db.upsertOwnedCosmetic(SERVICE_CTX, {
    user_id: userId,
    cosmetic_id: cosmeticId,
    equipped: false,
    acquired_at: new Date().toISOString(),
  });

  return {
    status: 200,
    body: { ok: true, balance: db.getCoinBalance(SERVICE_CTX, userId), idempotentReplay: false },
  };
}
