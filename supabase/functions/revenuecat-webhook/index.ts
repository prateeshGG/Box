import crypto from 'node:crypto';
import { z } from 'zod';
import { verifyHmacSha256 } from '../_shared/security.js';
import { parseStrictJson, UserIdSchema } from '../_shared/validation.js';
import type { CallerContext, InMemorySupabaseDb } from '../_shared/rlsSimulator.js';

export interface ProductGrant {
  readonly coins: number;
  readonly entitlements: readonly string[];
}

export const IAP_CATALOG: Readonly<Record<string, ProductGrant>> = {
  remove_ads: { coins: 0, entitlements: ['remove_ads'] },
  starter_bundle: { coins: 500, entitlements: ['remove_ads', 'starter_bundle'] },
  coins_500: { coins: 500, entitlements: [] },
  coins_1500: { coins: 1500, entitlements: [] },
};

export const RevenueCatWebhookSchema = z
  .object({
    eventType: z.enum(['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE', 'RENEWAL']),
    transactionId: z.string().min(4).max(128),
    userId: UserIdSchema,
    productId: z.enum(['remove_ads', 'starter_bundle', 'coins_500', 'coins_1500']),
    environment: z.enum(['SANDBOX', 'PRODUCTION']),
  })
  .strict();

export interface WebhookResponse {
  readonly status: number;
  readonly body:
    | {
        readonly ok: true;
        readonly duplicate: boolean;
        readonly coinsGranted: number;
        readonly entitlements: readonly string[];
      }
    | { readonly ok: false; readonly error: string };
}

const SERVICE_CTX: CallerContext = { role: 'service_role', uid: null };

/**
 * RevenueCat webhook handler: verifies HMAC signature, parses strict Zod payload,
 * and grants coins/entitlements idempotently by transaction_id without logging receipts/tokens.
 */
export function handleRevenueCatWebhook(
  db: InMemorySupabaseDb,
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
): WebhookResponse {
  if (!signatureHeader || !verifyHmacSha256(rawBody, signatureHeader, webhookSecret)) {
    return { status: 401, body: { ok: false, error: 'Invalid webhook signature' } };
  }

  const parsed = parseStrictJson(rawBody, RevenueCatWebhookSchema);
  if (!parsed.ok) {
    return { status: parsed.status, body: { ok: false, error: parsed.error } };
  }

  const { transactionId, userId, productId } = parsed.data;
  const grant = IAP_CATALOG[productId]!;

  const inserted = db.insertIapTransaction(SERVICE_CTX, {
    transaction_id: transactionId,
    user_id: userId,
    product_id: productId,
    coins_granted: grant.coins,
    entitlements: [...grant.entitlements],
    created_at: new Date().toISOString(),
  });

  if (!inserted.inserted) {
    return {
      status: 200,
      body: {
        ok: true,
        duplicate: true,
        coinsGranted: 0,
        entitlements: [...grant.entitlements],
      },
    };
  }

  if (grant.coins > 0) {
    db.insertCoinLedger(SERVICE_CTX, {
      id: crypto.randomUUID(),
      user_id: userId,
      delta: grant.coins,
      reason: `iap:${productId}`,
      idempotency_key: `iap:${transactionId}`,
      created_at: new Date().toISOString(),
    });
  }

  return {
    status: 200,
    body: {
      ok: true,
      duplicate: false,
      coinsGranted: grant.coins,
      entitlements: [...grant.entitlements],
    },
  };
}
