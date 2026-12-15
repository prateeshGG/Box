import type { HintTier } from '../types/level.js';

export type AnalyticsEvent =
  | {
      readonly name: 'session_start';
      readonly props: {
        readonly days_since_install: number;
        readonly app_version: string;
      };
    }
  | {
      readonly name: 'rewarded_ad_opt_in';
      readonly props: {
        readonly placement: 'hint' | 'coins' | 'skip';
        readonly level_id: number;
      };
    }
  | {
      readonly name: 'hint_used';
      readonly props: {
        readonly level_id: number;
        readonly tier: HintTier;
      };
    }
  | {
      readonly name: 'level_quit';
      readonly props: {
        readonly level_id: number;
        readonly moves: number;
        readonly difficulty_score: number;
      };
    }
  | {
      readonly name: 'level_complete';
      readonly props: {
        readonly level_id: number;
        readonly moves: number;
        readonly par: number;
        readonly stars: 0 | 1 | 2 | 3;
      };
    }
  | {
      readonly name: 'purchase_completed';
      readonly props: {
        readonly product_id: string;
        readonly coins_granted: number;
      };
    };

export interface AnalyticsSink {
  send(event: AnalyticsEvent, timestampMs: number): void;
}

/**
 * Consent-gated telemetry client tracking exact monetization & retention metrics.
 */
export class AnalyticsClient {
  private readonly sink: AnalyticsSink;
  private consentEnabled: boolean;

  public constructor(sink: AnalyticsSink, initialConsent = true) {
    this.sink = sink;
    this.consentEnabled = initialConsent;
  }

  public setConsent(enabled: boolean): void {
    this.consentEnabled = enabled;
  }

  public isConsentEnabled(): boolean {
    return this.consentEnabled;
  }

  public track(event: AnalyticsEvent, nowMs: number = Date.now()): boolean {
    if (!this.consentEnabled) {
      return false;
    }
    this.sink.send(event, nowMs);
    return true;
  }
}
