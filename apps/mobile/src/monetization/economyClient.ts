import type { HintTier } from '../types/level.js';

export interface EconomyApiTransport {
  post<TReq, TRes>(path: string, payload: TReq): Promise<TRes>;
}

export interface EconomyActionResult {
  readonly ok: boolean;
  readonly balance?: number;
  readonly error?: string;
}

/**
 * Client wrapper for server-authoritative economy Edge Functions.
 */
export class EconomyClient {
  private readonly transport: EconomyApiTransport;

  public constructor(transport: EconomyApiTransport) {
    this.transport = transport;
  }

  public spendHint(
    levelId: number,
    tier: HintTier,
    idempotencyKey: string,
  ): Promise<EconomyActionResult> {
    return this.transport.post('/functions/v1/economy/spend-hint', {
      levelId,
      tier,
      idempotencyKey,
    });
  }

  public skipLevel(levelId: number, idempotencyKey: string): Promise<EconomyActionResult> {
    return this.transport.post('/functions/v1/economy/skip-level', {
      levelId,
      idempotencyKey,
    });
  }

  public claimDailyReward(dayKey: string, idempotencyKey: string): Promise<EconomyActionResult> {
    return this.transport.post('/functions/v1/economy/claim-daily-reward', {
      dayKey,
      idempotencyKey,
    });
  }

  public buyCosmetic(cosmeticId: string, idempotencyKey: string): Promise<EconomyActionResult> {
    return this.transport.post('/functions/v1/economy/buy-cosmetic', {
      cosmeticId,
      idempotencyKey,
    });
  }
}
