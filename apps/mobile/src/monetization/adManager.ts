export const INTERSTITIAL_MIN_LEVEL = 11; // strictly after level 10
export const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes

export interface InterstitialContext {
  readonly completedLevelId: number;
  readonly outcome: 'won' | 'failed' | 'mid_level';
  readonly hasRemoveAdsEntitlement: boolean;
  readonly nowMs: number;
}

/**
 * Client-side AdMob frequency-cap manager:
 * - Only after level 10 (levelId > 10)
 * - Max 1 interstitial per 3 minutes
 * - Never after a failed attempt
 * - Never mid-level
 * - Disabled when remove_ads entitlement is active
 */
export class AdManager {
  private lastInterstitialShownAtMs: number | null = null;

  public canShowInterstitial(ctx: InterstitialContext): boolean {
    if (ctx.hasRemoveAdsEntitlement) return false;
    if (ctx.outcome !== 'won') return false;
    if (ctx.completedLevelId < INTERSTITIAL_MIN_LEVEL) return false;
    if (
      this.lastInterstitialShownAtMs !== null &&
      ctx.nowMs - this.lastInterstitialShownAtMs < INTERSTITIAL_COOLDOWN_MS
    ) {
      return false;
    }
    return true;
  }

  public markInterstitialShown(nowMs: number): void {
    this.lastInterstitialShownAtMs = nowMs;
  }
}
