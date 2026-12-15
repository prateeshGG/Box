export interface RateLimitConfig {
  readonly maxRequests: number;
  readonly windowMs: number;
}

export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterMs: number;
}

/**
 * Sliding-window per-user and per-IP rate limiter for Edge Functions.
 */
export class RateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly config: RateLimitConfig;

  public constructor(config: RateLimitConfig) {
    this.config = config;
  }

  public check(key: string, nowMs: number = Date.now()): RateLimitDecision {
    const cutoff = nowMs - this.config.windowMs;
    const existing = this.buckets.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= this.config.maxRequests) {
      const oldest = recent[0] ?? nowMs;
      const retryAfterMs = Math.max(0, oldest + this.config.windowMs - nowMs);
      this.buckets.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
      };
    }

    recent.push(nowMs);
    this.buckets.set(key, recent);
    return {
      allowed: true,
      remaining: Math.max(0, this.config.maxRequests - recent.length),
      retryAfterMs: 0,
    };
  }
}
