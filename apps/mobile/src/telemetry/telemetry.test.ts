import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AnalyticsClient, type AnalyticsEvent } from './analytics.js';
import { CrashReporter, type CrashReportPayload } from './crashReporting.js';
import { AdManager, INTERSTITIAL_COOLDOWN_MS } from '../monetization/adManager.js';
import { canConfirmAccountDeletion } from './accountDeletion.js';

describe('Telemetry, Crash Scrubbing, Ad Frequency Cap & Deletion Guard', () => {
  it('tracks all required monetization/retention analytics events and honors consent opt-out', () => {
    const received: AnalyticsEvent[] = [];
    const client = new AnalyticsClient(
      {
        send(event) {
          received.push(event);
        },
      },
      true,
    );

    const requiredEvents: readonly AnalyticsEvent[] = [
      { name: 'session_start', props: { days_since_install: 7, app_version: '1.0.0' } },
      { name: 'rewarded_ad_opt_in', props: { placement: 'hint', level_id: 12 } },
      { name: 'hint_used', props: { level_id: 12, tier: 'next_move' } },
      { name: 'level_quit', props: { level_id: 12, moves: 9, difficulty_score: 38.4 } },
      { name: 'level_complete', props: { level_id: 12, moves: 10, par: 10, stars: 3 } },
      { name: 'purchase_completed', props: { product_id: 'starter_bundle', coins_granted: 500 } },
    ];

    for (const evt of requiredEvents) {
      assert.equal(client.track(evt), true);
    }
    assert.equal(received.length, 6);

    // Opt-out stops all tracking immediately
    client.setConsent(false);
    assert.equal(client.isConsentEnabled(), false);
    assert.equal(
      client.track({ name: 'hint_used', props: { level_id: 13, tier: 'full_solution' } }),
      false,
    );
    assert.equal(received.length, 6);
  });

  it('scrubs tokens and receipts in crash reports and enforces AdManager frequency caps', () => {
    const reports: CrashReportPayload[] = [];
    const reporter = new CrashReporter({
      captureException(payload) {
        reports.push(payload);
      },
    });

    reporter.captureError(new Error('Network timeout'), {
      levelId: 42,
      accessToken: 'secret-jwt-token',
      iapReceipt: 'base64-receipt-data',
    });

    assert.equal(reports.length, 1);
    assert.equal(reports[0]!.context['levelId'], 42);
    assert.equal(reports[0]!.context['accessToken'], '[REDACTED]');
    assert.equal(reports[0]!.context['iapReceipt'], '[REDACTED]');

    // Interstitial frequency cap verification
    const ads = new AdManager();
    const t0 = 1_000_000;
    // Blocked on level <= 10
    assert.equal(
      ads.canShowInterstitial({
        completedLevelId: 10,
        outcome: 'won',
        hasRemoveAdsEntitlement: false,
        nowMs: t0,
      }),
      false,
    );
    // Blocked after failed attempt or mid-level
    assert.equal(
      ads.canShowInterstitial({
        completedLevelId: 15,
        outcome: 'failed',
        hasRemoveAdsEntitlement: false,
        nowMs: t0,
      }),
      false,
    );
    assert.equal(
      ads.canShowInterstitial({
        completedLevelId: 15,
        outcome: 'mid_level',
        hasRemoveAdsEntitlement: false,
        nowMs: t0,
      }),
      false,
    );
    // Blocked when remove_ads active
    assert.equal(
      ads.canShowInterstitial({
        completedLevelId: 15,
        outcome: 'won',
        hasRemoveAdsEntitlement: true,
        nowMs: t0,
      }),
      false,
    );
    // Allowed after level 10 on win
    assert.equal(
      ads.canShowInterstitial({
        completedLevelId: 11,
        outcome: 'won',
        hasRemoveAdsEntitlement: false,
        nowMs: t0,
      }),
      true,
    );
    ads.markInterstitialShown(t0);
    // Blocked during 3-minute cooldown
    assert.equal(
      ads.canShowInterstitial({
        completedLevelId: 12,
        outcome: 'won',
        hasRemoveAdsEntitlement: false,
        nowMs: t0 + INTERSTITIAL_COOLDOWN_MS - 1000,
      }),
      false,
    );
    // Allowed again once 3 minutes elapse
    assert.equal(
      ads.canShowInterstitial({
        completedLevelId: 12,
        outcome: 'won',
        hasRemoveAdsEntitlement: false,
        nowMs: t0 + INTERSTITIAL_COOLDOWN_MS,
      }),
      true,
    );
  });

  it('requires exact "DELETE" confirmation string for account deletion guard', () => {
    assert.equal(canConfirmAccountDeletion(''), false);
    assert.equal(canConfirmAccountDeletion('delete'), false);
    assert.equal(canConfirmAccountDeletion('DEL'), false);
    assert.equal(canConfirmAccountDeletion('DELETE'), true);
    assert.equal(canConfirmAccountDeletion('  DELETE  '), true);
  });
});
