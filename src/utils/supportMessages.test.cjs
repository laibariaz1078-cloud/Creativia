const assert = require('node:assert/strict');
const { test } = require('node:test');
const { supportErrorMessage } = require('./supportMessages.cjs');

test('support UI explains missing and unreachable API configuration', () => {
  assert.match(supportErrorMessage({ code: 'API_URL_NOT_CONFIGURED' }), /no API address/);
  assert.match(supportErrorMessage({ code: 'NETWORK_ERROR' }), /Could not reach the support service/);
});

test('support UI preserves the backend SMTP failure message', () => {
  assert.equal(
    supportErrorMessage({
      code: 'SUPPORT_EMAIL_AUTH_FAILED',
      message: 'Support email authentication failed. Please try again later.',
    }),
    'Support email authentication failed. Please try again later.',
  );
  assert.equal(supportErrorMessage({}), 'The support request failed. Please try again later.');
});
