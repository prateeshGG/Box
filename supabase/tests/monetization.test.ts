import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemorySupabaseDb, type CallerContext } from '../functions/_shared/rlsSimulator.js';
import { computeHmacSha256, redactSecrets } from '../functions/_shared/security.js';
import { RateLimiter } from '../functions/_shared/rateLimit.js';
import { handleRevenueCatWebhook } from '../functions/revenuecat-webhook/index.js';
import {
  buildAdMobSsvSigningPayload,
  handleAdMobSsv,
  REWARDED_AD_COINS,
} from '../functions/admob-ssv/index.js';

const SERVICE_CTX: CallerContext = { role: 'service_role', uid: null };

describe('RevenueCat Webhook & AdMob SSV Monetization', () => {
  it('credits sandbox purchase coins once even on duplicate webhook delivery and rejects invalid signature', () => {
    const db = new InMemorySupabaseDb();
    const secret = 'rc-sandbox-webhook-secret';
    const rawBody = JSON.stringify({
      eventType: 'NON_RENEWING_PURCHASE',
      transactionId: 'rc_tx_sandbox_001',
      userId: 'player-1',
      productId: 'starter_bundle',
      environment: 'SANDBOX',
    });

    // Forged signature rejected
    const badSig = handleRevenueCatWebhook(db, rawBody, 'deadbeef', secret);
    assert.equal(badSig.status, 401);
    assert.equal(db.getCoinBalance(SERVICE_CTX, 'player-1'), 0);

    // Valid signature credits 500 coins + entitlements
    const validSig = computeHmacSha256(rawBody, secret);
    const first = handleRevenueCatWebhook(db, rawBody, validSig, secret);
    assert.equal(first.status, 200);
    assert.equal(first.body.ok, true);
    if (first.body.ok) {
      assert.equal(first.body.duplicate, false);
      assert.equal(first.body.coinsGranted, 500);
      assert.deepEqual(first.body.entitlements, ['remove_ads', 'starter_bundle']);
    }

    // Duplicate webhook delivery must NOT credit coins a second time
    const duplicate = handleRevenueCatWebhook(db, rawBody, validSig, secret);
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.body.ok, true);
    if (duplicate.body.ok) {
      assert.equal(duplicate.body.duplicate, true);
      assert.equal(duplicate.body.coinsGranted, 0);
    }
    assert.equal(db.getCoinBalance(SERVICE_CTX, 'player-1'), 500);
  });

  it('credits AdMob rewarded coins only after valid SSV signature and rejects forged or duplicate callbacks', () => {
    const db = new InMemorySupabaseDb();
    const ssvSecret = 'admob-ssv-secret-key';
    const fields = {
      adNetworkTxId: 'admob_tx_9001',
      userId: 'player-2',
      rewardType: 'coins' as const,
      nonce: 'nonce-12345678',
    };

    // Forged signature rejected
    const forgedBody = JSON.stringify({
      ...fields,
      signature: '0'.repeat(64),
    });
    const forgedRes = handleAdMobSsv(db, forgedBody, ssvSecret);
    assert.equal(forgedRes.status, 401);
    assert.equal(db.getCoinBalance(SERVICE_CTX, 'player-2'), 0);

    // Valid SSV signature credits coins
    const validSignature = computeHmacSha256(buildAdMobSsvSigningPayload(fields), ssvSecret);
    const validBody = JSON.stringify({ ...fields, signature: validSignature });
    const okRes = handleAdMobSsv(db, validBody, ssvSecret);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.ok, true);
    if (okRes.body.ok) {
      assert.equal(okRes.body.duplicate, false);
      assert.equal(okRes.body.coinsGranted, REWARDED_AD_COINS);
    }

    // Duplicate callback does not double-credit
    const dupRes = handleAdMobSsv(db, validBody, ssvSecret);
    assert.equal(dupRes.status, 200);
    assert.equal(db.getCoinBalance(SERVICE_CTX, 'player-2'), REWARDED_AD_COINS);
  });

  it('scrubs tokens/receipts from logs and enforces rate limits', () => {
    const scrubbed = redactSecrets({
      userId: 'player-1',
      receipt: 'super-secret-apple-receipt',
      authorization: 'Bearer eyJhbGciOi...',
      nested: { accessToken: 'tok_123' },
    }) as Record<string, unknown>;

    assert.equal(scrubbed['userId'], 'player-1');
    assert.equal(scrubbed['receipt'], '[REDACTED]');
    assert.equal(scrubbed['authorization'], '[REDACTED]');
    assert.equal((scrubbed['nested'] as Record<string, unknown>)['accessToken'], '[REDACTED]');

    const limiter = new RateLimiter({ maxRequests: 2, windowMs: 1000 });
    assert.equal(limiter.check('ip:1.2.3.4', 100).allowed, true);
    assert.equal(limiter.check('ip:1.2.3.4', 200).allowed, true);
    assert.equal(limiter.check('ip:1.2.3.4', 300).allowed, false);
    assert.equal(limiter.check('ip:1.2.3.4', 1200).allowed, true);
  });
});
