const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
for (const name of [
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_MONTHLY_PRICE_ID',
  'STRIPE_YEARLY_PRICE_ID',
]) process.env[name] = '';
const app = require('../src/app');
const { getPublicSubscriptionPlans } = require('../src/config/subscriptionPlans');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('backend plan catalog lists configured monthly and yearly display prices', () => {
  const catalog = getPublicSubscriptionPlans();
  assert.deepEqual(catalog.plans.map(({ planType, amountMinor, currency, interval, intervalCount }) => ({
    planType, amountMinor, currency, interval, intervalCount,
  })), [
    { planType: 'monthly', amountMinor: 1000, currency: 'USD', interval: 'MONTH', intervalCount: 1 },
    { planType: 'yearly', amountMinor: 9900, currency: 'USD', interval: 'YEAR', intervalCount: 1 },
  ]);
  assert.equal(catalog.plans[1].savingsMinor, 2100);
  assert.equal(catalog.recurringCheckoutEnabled, false);
  assert.match(catalog.checkoutDisabledReason, /stripe test-mode configuration is incomplete/i);
});

test('public plan catalog is readable without credentials and does not expose a checkout endpoint', async () => {
  const response = await fetch(`${baseUrl}/api/subscriptions/plans`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.plans, getPublicSubscriptionPlans().plans);
  assert.deepEqual(body.plans.map(({ planType, amountMinor, currency }) => ({ planType, amountMinor, currency })), [
    { planType: 'monthly', amountMinor: 1000, currency: 'USD' },
    { planType: 'yearly', amountMinor: 9900, currency: 'USD' },
  ]);
  assert.equal(body.recurringCheckoutEnabled, false);
  assert.match(body.checkoutDisabledReason, /STRIPE_/);
  assert.equal(JSON.stringify(body).includes('secret'), false);

  const checkout = await fetch(`${baseUrl}/api/subscriptions/checkout`, { method: 'POST' });
  assert.equal(checkout.status, 401);
});

test('Stripe webhook remains reachable at configured and legacy endpoint paths', async () => {
  for (const path of ['/api/stripe/webhook', '/api/subscriptions/webhook', '/api/webhooks/stripe']) {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.notEqual(response.status, 404, `${path} must be mounted`);
  }
});

test('account entitlements require authentication and cannot be set by client request', async () => {
  const unauthenticated = await fetch(`${baseUrl}/api/subscriptions/me`);
  assert.equal(unauthenticated.status, 401);

  const unauthenticatedReservation = await fetch(`${baseUrl}/api/subscriptions/downloads/reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: 'download-unauthenticated' }),
  });
  assert.equal(unauthenticatedReservation.status, 401);
  const unauthenticatedCompletion = await fetch(`${baseUrl}/api/subscriptions/downloads/reservations/download-unauthenticated/complete`, {
    method: 'POST',
  });
  assert.equal(unauthenticatedCompletion.status, 401);

  const fakePro = await fetch(`${baseUrl}/api/subscriptions/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan: 'pro', isPro: true }),
  });
  assert.equal(fakePro.status, 404);
});

test('Account Plan entitlement and refresh routes are mounted and require Supabase authentication', async () => {
  for (const [method, path] of [
    ['POST', '/api/subscriptions/refresh'],
    ['GET', '/api/subscriptions/me'],
  ]) {
    const response = await fetch(`${baseUrl}${path}`, { method });
    assert.equal(response.status, 401, `${method} ${path} must reach its auth-protected route`);
    assert.match(response.headers.get('content-type') || '', /application\/json/i);
    const body = await response.json();
    assert.equal(body.error.code, 'AUTHENTICATION_REQUIRED');
  }
});
