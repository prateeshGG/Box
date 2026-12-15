import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  auditMigrationRls,
  InMemorySupabaseDb,
  type CallerContext,
} from '../functions/_shared/rlsSimulator.js';
import { handleSyncProgress } from '../functions/sync-progress/index.js';
import { handleDeleteAccount } from '../functions/delete-account/index.js';

const migrationSql = fs.readFileSync(
  new URL('../../migrations/0001_initial_schema.sql', import.meta.url),
  'utf8',
);

const EXPECTED_TABLES = [
  'profiles',
  'level_progress',
  'coin_ledger',
  'iap_transactions',
  'ad_rewards',
  'owned_cosmetics',
  'level_scores',
  'pack_releases',
] as const;

describe('Supabase Schema RLS & Tenant Isolation', () => {
  it('enables RLS on every table in 0001_initial_schema.sql with no direct client write policies', () => {
    const audit = auditMigrationRls(migrationSql);

    for (const table of EXPECTED_TABLES) {
      assert.ok(audit.tablesCreated.includes(table), `Missing CREATE TABLE for ${table}`);
      assert.ok(audit.tablesWithRls.includes(table), `Missing ENABLE ROW LEVEL SECURITY for ${table}`);
      assert.ok(audit.tablesWithSelectPolicy.includes(table), `Missing SELECT policy for ${table}`);
    }

    assert.deepEqual(audit.tablesMissingRls, []);
    assert.deepEqual(audit.clientWritePolicies, []);
  });

  it('prevents User B from reading or writing User A rows across all tables', () => {
    const db = new InMemorySupabaseDb();
    const service: CallerContext = { role: 'service_role', uid: null };
    const userA: CallerContext = { role: 'authenticated', uid: 'user-a' };
    const userB: CallerContext = { role: 'authenticated', uid: 'user-b' };

    db.upsertProfile(service, {
      id: 'user-a',
      display_name: 'Alice',
      avatar_id: 'default',
      is_guest: false,
      created_at: '2026-12-15T00:00:00Z',
      deleted_at: null,
    });
    db.upsertLevelProgress(service, {
      user_id: 'user-a',
      level_id: 1,
      best_moves: 4,
      best_stars: 3,
      completed_at: '2026-12-15T00:00:00Z',
      skipped: false,
    });
    db.insertCoinLedger(service, {
      id: 'tx-1',
      user_id: 'user-a',
      delta: 100,
      reason: 'welcome',
      idempotency_key: 'welcome-a',
      created_at: '2026-12-15T00:00:00Z',
    });

    // User A can read own rows
    assert.equal(db.selectProfile(userA, 'user-a')?.display_name, 'Alice');
    assert.equal(db.selectLevelProgress(userA, 'user-a').length, 1);
    assert.equal(db.getCoinBalance(userA, 'user-a'), 100);

    // User B cannot read User A's rows
    assert.equal(db.selectProfile(userB, 'user-a'), null);
    assert.equal(db.selectLevelProgress(userB, 'user-a').length, 0);
    assert.equal(db.selectCoinLedger(userB, 'user-a').length, 0);

    // Direct client writes from User B (or User A) throw RLS violation
    assert.throws(
      () =>
        db.upsertLevelProgress(userB, {
          user_id: 'user-a',
          level_id: 1,
          best_moves: 1,
          best_stars: 3,
          completed_at: '2026-12-15T00:00:00Z',
          skipped: false,
        }),
      /RLS violation/,
    );
    assert.throws(
      () =>
        db.insertCoinLedger(userB, {
          id: 'tx-hack',
          user_id: 'user-a',
          delta: 9999,
          reason: 'hack',
          idempotency_key: 'hack-1',
          created_at: '2026-12-15T00:00:00Z',
        }),
      /RLS violation/,
    );

    // Sync progress merges monotonically and rejects unknown fields
    const badSync = handleSyncProgress(
      db,
      'user-a',
      JSON.stringify({ entries: [], extraField: true }),
    );
    assert.equal(badSync.status, 400);

    const goodSync = handleSyncProgress(
      db,
      'user-a',
      JSON.stringify({
        entries: [{ levelId: 2, bestMoves: 5, bestStars: 3, completedAt: '2026-12-15T01:00:00Z' }],
      }),
    );
    assert.equal(goodSync.status, 200);
    assert.equal(db.selectLevelProgress(userA, 'user-a').length, 2);

    // Delete account requires exact "DELETE" confirmation and cascades all user data
    const badDelete = handleDeleteAccount(db, 'user-a', JSON.stringify({ confirmation: 'delete' }));
    assert.equal(badDelete.status, 400);
    const okDelete = handleDeleteAccount(db, 'user-a', JSON.stringify({ confirmation: 'DELETE' }));
    assert.equal(okDelete.status, 200);
    assert.equal(db.selectProfile(service, 'user-a'), null);
    assert.equal(db.selectLevelProgress(service, 'user-a').length, 0);
    assert.equal(db.selectCoinLedger(service, 'user-a').length, 0);
  });
});
