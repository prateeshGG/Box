import crypto from 'node:crypto';
import { z } from 'zod';
import { verifyHmacSha256 } from '../_shared/security.js';
import { parseStrictJson, UserIdSchema } from '../_shared/validation.js';
import type { CallerContext, InMemorySupabaseDb } from '../_shared/rlsSimulator.js';

export const REWARDED_AD_COINS = 30;

export const AdMobSsvSchema = z
  .object({
    adNetworkTxId: z.string().min(4).max(128),
    userId: UserIdSchema,
    rewardType: z.enum(['coins', 'free_hint']),
    nonce: z.string().min(8).max(128),
    signature: z.string().min(16).max(256),
  })
  .strict();

export interface AdMobSsvResponse {
  readonly status: number;
  readonly body:
    | { readonly ok: true; readonly duplicate: boolean; readonly coinsGranted: number }
    | { readonly ok: false; readonly error: string };
}

const SERVICE_CTX: CallerContext = { role: 'service_role', uid: null };

export function buildAdMobSsvSigningPayload(fields: {
  readonly adNetworkTxId: string;
  readonly userId: string;
  readonly rewardType: 'coins' | 'free_hint';
  readonly nonce: string;
}): string {
  return `${fields.adNetworkTxId}|${fields.userId}|${fields.rewardType}|${fields.nonce}`;
}

/**
 * AdMob Server-Side Verification (SSV) callback handler.
 * Credits coins idempotently by ad_network_tx_id ONLY after verifying the SSV signature.
 */
export function handleAdMobSsv(
  db: InMemorySupabaseDb,
  rawBody: string,
  ssvSecret: string,
): AdMobSsvResponse {
  const parsed = parseStrictJson(rawBody, AdMobSsvSchema);
  if (!parsed.ok) {
    return { status: parsed.status, body: { ok: false, error: parsed.error } };
  }

  const { adNetworkTxId, userId, rewardType, nonce, signature } = parsed.data;
  const signingPayload = buildAdMobSsvSigningPayload({ adNetworkTxId, userId, rewardType, nonce });

  if (!verifyHmacSha256(signingPayload, signature, ssvSecret)) {
    return { status: 401, body: { ok: false, error: 'Invalid AdMob SSV signature' } };
  }

  const coinsGranted = rewardType === 'coins' ? REWARDED_AD_COINS : 0;
  const inserted = db.insertAdReward(SERVICE_CTX, {
    reward_id: crypto.randomUUID(),
    user_id: userId,
    ad_network_tx_id: adNetworkTxId,
    coins_granted: coinsGranted,
    created_at: new Date().toISOString(),
  });

  if (!inserted.inserted) {
    return { status: 200, body: { ok: true, duplicate: true, coinsGranted: 0 } };
  }

  if (coinsGranted > 0) {
    db.insertCoinLedger(SERVICE_CTX, {
      id: crypto.randomUUID(),
      user_id: userId,
      delta: coinsGranted,
      reason: `ad_reward:${adNetworkTxId}`,
      idempotency_key: `ad:${adNetworkTxId}`,
      created_at: new Date().toISOString(),
    });
  }

  return { status: 200, body: { ok: true, duplicate: false, coinsGranted } };
}
