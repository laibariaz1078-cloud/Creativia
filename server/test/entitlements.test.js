const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  EDITOR_ACCESS,
  isActiveSubscription,
} = require('../src/services/entitlementService');
const {
  FREE_DOWNLOAD_LIMIT,
  getUtcMonthRange,
  isDownloadQuotaAvailable,
} = require('../src/services/downloadUsageService');

test('all editor features are available regardless of subscription plan', () => {
  assert.deepEqual(EDITOR_ACCESS, {
    premiumTemplates: true,
    premiumFonts: true,
    advancedEffects: true,
    advancedLayers: true,
    advancedEditor: true,
  });
});

test('only an unexpired active subscription grants Pro status', () => {
  const now = new Date('2026-11-05T00:00:00.000Z');
  const future = new Date('2026-12-05T00:00:00.000Z');
  const active = {
    status: 'active',
    planType: 'monthly',
    provider: 'google_play',
    currency: 'USD',
    currentPeriodStart: new Date('2026-10-05T00:00:00.000Z'),
    currentPeriodEnd: future,
  };
  assert.equal(isActiveSubscription(active, now), true);
  assert.equal(isActiveSubscription({ ...active, provider: 'stripe', status: 'canceled' }, now), true);
  assert.equal(isActiveSubscription({ ...active, provider: 'stripe', status: 'past_due' }, now), false);
  assert.equal(isActiveSubscription({ ...active, currentPeriodEnd: now }, now), false);
  assert.equal(isActiveSubscription({ ...active, currentPeriodEnd: new Date(now.getTime() - 1) }, now), false);
  assert.equal(isActiveSubscription({ ...active, currentPeriodStart: future }, now), false);
  assert.equal(isActiveSubscription({ ...active, currentPeriodStart: null }, now), false);
  assert.equal(isActiveSubscription({ ...active, status: 'pending' }, now), false);
  assert.equal(isActiveSubscription({ ...active, currentPeriodEnd: null }, now), false);
  assert.equal(isActiveSubscription({ ...active, planType: 'unknown' }, now), false);
  assert.equal(isActiveSubscription({ ...active, provider: 'unknown' }, now), false);
  assert.equal(isActiveSubscription({ ...active, currency: 'EUR' }, now), false);
  assert.equal(isActiveSubscription(null, now), false);
});

test('monthly download limit is ten and accounting month boundaries are UTC', () => {
  const { start, end } = getUtcMonthRange(new Date('2026-11-30T23:59:59.000Z'));
  assert.equal(FREE_DOWNLOAD_LIMIT, 10);
  assert.equal(start.toISOString(), '2026-11-01T00:00:00.000Z');
  assert.equal(end.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(isDownloadQuotaAvailable('free', 9, 0), true);
  assert.equal(isDownloadQuotaAvailable('free', 9, 1), false);
  assert.equal(isDownloadQuotaAvailable('pro', 100, 25), true);
});
