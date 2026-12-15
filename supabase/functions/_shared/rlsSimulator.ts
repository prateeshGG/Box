export type DbRole = 'authenticated' | 'service_role';

export interface ProfileRow {
  readonly id: string;
  readonly display_name: string;
  readonly avatar_id: string;
  readonly is_guest: boolean;
  readonly created_at: string;
  readonly deleted_at: string | null;
}

export interface LevelProgressRow {
  readonly user_id: string;
  readonly level_id: number;
  readonly best_moves: number;
  readonly best_stars: 0 | 1 | 2 | 3;
  readonly completed_at: string;
  readonly skipped: boolean;
}

export interface CoinLedgerRow {
  readonly id: string;
  readonly user_id: string;
  readonly delta: number;
  readonly reason: string;
  readonly idempotency_key: string;
  readonly created_at: string;
}

export interface IapTransactionRow {
  readonly transaction_id: string;
  readonly user_id: string;
  readonly product_id: string;
  readonly coins_granted: number;
  readonly entitlements: readonly string[];
  readonly created_at: string;
}

export interface AdRewardRow {
  readonly reward_id: string;
  readonly user_id: string;
  readonly ad_network_tx_id: string;
  readonly coins_granted: number;
  readonly created_at: string;
}

export interface OwnedCosmeticRow {
  readonly user_id: string;
  readonly cosmetic_id: string;
  readonly equipped: boolean;
  readonly acquired_at: string;
}

export interface LevelScoreRow {
  readonly user_id: string;
  readonly level_id: number;
  readonly moves: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly move_string: string;
  readonly submitted_at: string;
}

export interface PackReleaseRow {
  readonly version: number;
  readonly pack_hash: string;
  readonly created_at: string;
}

export interface CallerContext {
  readonly role: DbRole;
  readonly uid: string | null;
}

export interface MigrationRlsAudit {
  readonly tablesCreated: readonly string[];
  readonly tablesWithRls: readonly string[];
  readonly tablesMissingRls: readonly string[];
  readonly tablesWithSelectPolicy: readonly string[];
  readonly clientWritePolicies: readonly string[];
}

/**
 * Audits a SQL migration file to verify every created table enables RLS
 * in the same migration and has no direct client write policies.
 */
export function auditMigrationRls(sql: string): MigrationRlsAudit {
  const createMatches = [...sql.matchAll(/CREATE\s+TABLE\s+(?:public\.)?([a-z_]+)\s*\(/gi)];
  const rlsMatches = [
    ...sql.matchAll(/ALTER\s+TABLE\s+(?:public\.)?([a-z_]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi),
  ];
  const selectPolicyMatches = [
    ...sql.matchAll(/ON\s+(?:public\.)?([a-z_]+)\s+FOR\s+SELECT/gi),
  ];
  const writePolicyMatches = [
    ...sql.matchAll(/CREATE\s+POLICY\s+"([^"]+)"\s+ON\s+(?:public\.)?[a-z_]+\s+FOR\s+(INSERT|UPDATE|DELETE|ALL)/gi),
  ];

  const tablesCreated = createMatches.map((m) => m[1]!.toLowerCase());
  const rlsSet = new Set(rlsMatches.map((m) => m[1]!.toLowerCase()));
  const selectSet = new Set(selectPolicyMatches.map((m) => m[1]!.toLowerCase()));

  const tablesMissingRls = tablesCreated.filter((t) => !rlsSet.has(t));
  const clientWritePolicies = writePolicyMatches.map((m) => `${m[1]} (${m[2]})`);

  return {
    tablesCreated,
    tablesWithRls: [...rlsSet],
    tablesMissingRls,
    tablesWithSelectPolicy: [...selectSet],
    clientWritePolicies,
  };
}

/**
 * In-memory Postgres + RLS policy simulator for deterministic local testing of
 * Edge Functions and tenant isolation.
 */
export class InMemorySupabaseDb {
  public profiles = new Map<string, ProfileRow>();
  public levelProgress = new Map<string, LevelProgressRow>();
  public coinLedger: CoinLedgerRow[] = [];
  public iapTransactions = new Map<string, IapTransactionRow>();
  public adRewards = new Map<string, AdRewardRow>();
  public ownedCosmetics = new Map<string, OwnedCosmeticRow>();
  public levelScores = new Map<string, LevelScoreRow>();
  public packReleases = new Map<number, PackReleaseRow>();

  private requireServiceRole(ctx: CallerContext, table: string): void {
    if (ctx.role !== 'service_role') {
      throw new Error(`RLS violation: role '${ctx.role}' cannot write directly to '${table}'`);
    }
  }

  public upsertProfile(ctx: CallerContext, row: ProfileRow): void {
    this.requireServiceRole(ctx, 'profiles');
    this.profiles.set(row.id, row);
  }

  public selectProfile(ctx: CallerContext, targetId: string): ProfileRow | null {
    const row = this.profiles.get(targetId) ?? null;
    if (!row) return null;
    if (ctx.role === 'service_role') return row;
    if (ctx.uid !== row.id || row.deleted_at !== null) return null;
    return row;
  }

  public upsertLevelProgress(ctx: CallerContext, row: LevelProgressRow): void {
    this.requireServiceRole(ctx, 'level_progress');
    this.levelProgress.set(`${row.user_id}:${row.level_id}`, row);
  }

  public selectLevelProgress(ctx: CallerContext, userId: string): LevelProgressRow[] {
    const rows = [...this.levelProgress.values()].filter((r) => r.user_id === userId);
    if (ctx.role === 'service_role') return rows;
    return rows.filter((r) => r.user_id === ctx.uid);
  }

  public insertCoinLedger(ctx: CallerContext, row: CoinLedgerRow): { readonly inserted: boolean } {
    this.requireServiceRole(ctx, 'coin_ledger');
    const duplicate = this.coinLedger.some(
      (existing) =>
        existing.user_id === row.user_id && existing.idempotency_key === row.idempotency_key,
    );
    if (duplicate) {
      return { inserted: false };
    }
    this.coinLedger.push(row);
    return { inserted: true };
  }

  public selectCoinLedger(ctx: CallerContext, userId: string): CoinLedgerRow[] {
    const rows = this.coinLedger.filter((r) => r.user_id === userId);
    if (ctx.role === 'service_role') return rows;
    return rows.filter((r) => r.user_id === ctx.uid);
  }

  public getCoinBalance(ctx: CallerContext, userId: string): number {
    return this.selectCoinLedger(ctx, userId).reduce((sum, r) => sum + r.delta, 0);
  }

  public insertIapTransaction(
    ctx: CallerContext,
    row: IapTransactionRow,
  ): { readonly inserted: boolean } {
    this.requireServiceRole(ctx, 'iap_transactions');
    if (this.iapTransactions.has(row.transaction_id)) {
      return { inserted: false };
    }
    this.iapTransactions.set(row.transaction_id, row);
    return { inserted: true };
  }

  public selectIapTransactions(ctx: CallerContext, userId: string): IapTransactionRow[] {
    const rows = [...this.iapTransactions.values()].filter((r) => r.user_id === userId);
    if (ctx.role === 'service_role') return rows;
    return rows.filter((r) => r.user_id === ctx.uid);
  }

  public insertAdReward(ctx: CallerContext, row: AdRewardRow): { readonly inserted: boolean } {
    this.requireServiceRole(ctx, 'ad_rewards');
    for (const existing of this.adRewards.values()) {
      if (existing.ad_network_tx_id === row.ad_network_tx_id) {
        return { inserted: false };
      }
    }
    this.adRewards.set(row.reward_id, row);
    return { inserted: true };
  }

  public upsertOwnedCosmetic(ctx: CallerContext, row: OwnedCosmeticRow): void {
    this.requireServiceRole(ctx, 'owned_cosmetics');
    this.ownedCosmetics.set(`${row.user_id}:${row.cosmetic_id}`, row);
  }

  public selectOwnedCosmetics(ctx: CallerContext, userId: string): OwnedCosmeticRow[] {
    const rows = [...this.ownedCosmetics.values()].filter((r) => r.user_id === userId);
    if (ctx.role === 'service_role') return rows;
    return rows.filter((r) => r.user_id === ctx.uid);
  }

  public upsertLevelScore(ctx: CallerContext, row: LevelScoreRow): void {
    this.requireServiceRole(ctx, 'level_scores');
    const key = `${row.user_id}:${row.level_id}`;
    const existing = this.levelScores.get(key);
    if (!existing || row.moves < existing.moves) {
      this.levelScores.set(key, row);
    }
  }

  public selectLevelScores(ctx: CallerContext, userId: string): LevelScoreRow[] {
    const rows = [...this.levelScores.values()].filter((r) => r.user_id === userId);
    if (ctx.role === 'service_role') return rows;
    return rows.filter((r) => r.user_id === ctx.uid);
  }

  public deleteAllUserData(ctx: CallerContext, userId: string): void {
    this.requireServiceRole(ctx, 'profiles');
    this.profiles.delete(userId);
    for (const key of [...this.levelProgress.keys()]) {
      if (key.startsWith(`${userId}:`)) this.levelProgress.delete(key);
    }
    this.coinLedger = this.coinLedger.filter((r) => r.user_id !== userId);
    for (const [txId, tx] of [...this.iapTransactions.entries()]) {
      if (tx.user_id === userId) this.iapTransactions.delete(txId);
    }
    for (const [rwId, rw] of [...this.adRewards.entries()]) {
      if (rw.user_id === userId) this.adRewards.delete(rwId);
    }
    for (const key of [...this.ownedCosmetics.keys()]) {
      if (key.startsWith(`${userId}:`)) this.ownedCosmetics.delete(key);
    }
    for (const key of [...this.levelScores.keys()]) {
      if (key.startsWith(`${userId}:`)) this.levelScores.delete(key);
    }
  }
}
