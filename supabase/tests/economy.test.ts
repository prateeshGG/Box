import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { InMemorySupabaseDb, type CallerContext } from '../functions/_shared/rlsSimulator.js';
import {
  DAILY_REWARD_COINS,
  handleBuyCosmetic,
  handleClaimDailyReward,
  handleSkipLevel,
  handleSpendHint,
  HINT_COSTS,
  SKIP_LEVEL_COST,
} from '../functions/economy/index.js';

const SERVICE_CTX: CallerContext = { role: 'service_role', uid: null };

function seedUserBalance(db: InMemorySupabaseDb, userId: string, coins: number): void {
  db.insertCoinLedger(SERVICE_CTX, {
    id: `seed-${userId}`,
    user_id: userId,
    delta: coins,
    reason: 'seed',
    idempotency_key: `seed-${userId}`,
    created_at: '2026-12-15T00:00:00Z',
  });
}

describe('Server-Authoritative Economy', () => {
  it('processes spend-hint and claim-daily-reward idempotently on duplicate keys', () => {
    const db = new InMemorySupabaseDb();
    seedUserBalance(db, 'u1', 100);

    const reqBody = JSON.stringify({
      levelId: 5,
      tier: 'next_move',
      idempotencyKey: 'hint-req-0001',
    });

    const first = handleSpendHint(db, 'u1', reqBody);
    assert.equal(first.status, 200);
    assert.equal(first.body.ok, true);
    if (first.body.ok) {
      assert.equal(first.body.balance, 100 - HINT_COSTS.next_move);
      assert.equal(first.body.idempotentReplay, false);
    }

    // Replaying exact same idempotencyKey must NOT deduct coins a second time
    const replay = handleSpendHint(db, 'u1', reqBody);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.ok, true);
    if (replay.body.ok) {
      assert.equal(replay.body.balance, 100 - HINT_COSTS.next_move);
      assert.equal(replay.body.idempotentReplay, true);
    }

    // Daily reward credit idempotency
    const dailyBody = JSON.stringify({ dayKey: '2026-12-16', idempotencyKey: 'daily-0001' });
    const d1 = handleClaimDailyReward(db, 'u1', dailyBody);
    const d2 = handleClaimDailyReward(db, 'u1', dailyBody);
    assert.equal(d1.status, 200);
    assert.equal(d2.status, 200);
    assert.equal(
      db.getCoinBalance(SERVICE_CTX, 'u1'),
      100 - HINT_COSTS.next_move + DAILY_REWARD_COINS,
    );
  });

  it('rejects insufficient coins and enforces per-chapter skip limit', () => {
    const db = new InMemorySupabaseDb();
    seedUserBalance(db, 'u2', 50);

    // Insufficient coins for full_solution (150)
    const poorRes = handleSpendHint(
      db,
      'u2',
      JSON.stringify({ levelId: 1, tier: 'full_solution', idempotencyKey: 'hint-poor-1' }),
    );
    assert.equal(poorRes.status, 402);

    // Insufficient coins for cosmetic
    const poorCosmetic = handleBuyCosmetic(
      db,
      'u2',
      JSON.stringify({ cosmeticId: 'cobalt-prism', idempotencyKey: 'cos-poor-1' }),
    );
    assert.equal(poorCosmetic.status, 402);

    // Top up balance and verify chapter skip cap (max 2 skips per chapter)
    seedUserBalance(db, 'u2-rich', 1000);
    const skip1 = handleSkipLevel(
      db,
      'u2-rich',
      JSON.stringify({ levelId: 1, idempotencyKey: 'skip-ch1-a' }),
    );
    const skip2 = handleSkipLevel(
      db,
      'u2-rich',
      JSON.stringify({ levelId: 2, idempotencyKey: 'skip-ch1-b' }),
    );
    const skip3 = handleSkipLevel(
      db,
      'u2-rich',
      JSON.stringify({ levelId: 3, idempotencyKey: 'skip-ch1-c' }),
    );

    assert.equal(skip1.status, 200);
    assert.equal(skip2.status, 200);
    assert.equal(skip3.status, 409);
    assert.equal(db.getCoinBalance(SERVICE_CTX, 'u2-rich'), 1000 - 2 * SKIP_LEVEL_COST);

    // Buying cosmetic succeeds when balance is sufficient
    const buyOk = handleBuyCosmetic(
      db,
      'u2-rich',
      JSON.stringify({ cosmeticId: 'cobalt-prism', idempotencyKey: 'cos-ok-1' }),
    );
    assert.equal(buyOk.status, 200);
    assert.equal(db.selectOwnedCosmetics(SERVICE_CTX, 'u2-rich').length, 1);
  });
});
