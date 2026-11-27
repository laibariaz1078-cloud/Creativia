const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  getStripeCheckoutSessionId,
  waitForProEntitlement,
} = require('./stripeCheckoutReturn.cjs');

test('checkout return extracts a valid Test-mode session ID from the app deep link', () => {
  assert.equal(
    getStripeCheckoutSessionId('customstudio://subscription-return?session_id=cs_test_a1B2c3'),
    'cs_test_a1B2c3',
  );
});

test('checkout return rejects missing, malformed, or unrelated deep links', () => {
  for (const value of [
    null,
    'not a URL',
    'customstudio://subscription-return',
    'customstudio://subscription-return?session_id=cs_live_a1B2c3',
    'https://example.test/?session_id=cs_test_a1B2c3',
  ]) {
    assert.equal(getStripeCheckoutSessionId(value), null);
  }
});

test('verified checkout return waits for webhook-backed Pro entitlement before unlocking', async () => {
  const states = [
    { plan: 'free' },
    { plan: 'free' },
    { plan: 'pro' },
  ];
  const waits = [];
  let requests = 0;
  const result = await waitForProEntitlement(states[0], async () => {
    requests += 1;
    return states[requests];
  }, {
    attempts: 5,
    intervalMs: 750,
    wait: async (milliseconds) => waits.push(milliseconds),
  });
  assert.deepEqual(result, { plan: 'pro' });
  assert.equal(requests, 2);
  assert.deepEqual(waits, [750, 750]);
});

test('verified Checkout polling remains bounded if webhook entitlement stays Free', async () => {
  let requests = 0;
  const result = await waitForProEntitlement({ plan: 'free' }, async () => {
    requests += 1;
    return { plan: 'free' };
  }, {
    attempts: 3,
    intervalMs: 0,
    wait: async () => {},
  });
  assert.deepEqual(result, { plan: 'free' });
  assert.equal(requests, 3);
});
