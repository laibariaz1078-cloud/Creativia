const assert = require('node:assert/strict');
const { test } = require('node:test');
const { getStripeCheckoutSessionId } = require('./stripeCheckoutReturn.cjs');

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
