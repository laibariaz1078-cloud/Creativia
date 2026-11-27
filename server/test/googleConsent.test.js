const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { createGoogleConsentController } = require('../src/controllers/googleConsentController');
const { googleConsentSchema } = require('../src/validation/authSchemas');
const { LEGAL_VERSION } = require('../../src/config/legalConfig.cjs');
const app = require('../src/app');

const VALID_TOKEN = 'x'.repeat(100);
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

test('accepted Google consent is recorded server-side for the verified Google subject', async () => {
  const saved = [];
  const controller = createGoogleConsentController({
    verifyIdToken: async (idToken) => {
      assert.equal(idToken, VALID_TOKEN);
      return { subject: 'verified-google-subject' };
    },
    recordConsent: async (consent) => saved.push(consent),
  });
  let responseStatus;
  let ended = false;

  await controller.recordGoogleSignupConsent({
    validatedBody: { idToken: VALID_TOKEN, legalVersion: LEGAL_VERSION },
  }, {
    status(status) {
      responseStatus = status;
      return this;
    },
    end() { ended = true; },
  });

  assert.deepEqual(saved, [{
    googleSubject: 'verified-google-subject',
    legalVersion: LEGAL_VERSION,
  }]);
  assert.equal(responseStatus, 204);
  assert.equal(ended, true);
});

test('Google consent records the verified token subject instead of any client-supplied subject', async () => {
  const saved = [];
  const controller = createGoogleConsentController({
    verifyIdToken: async () => ({ subject: 'verified-google-subject' }),
    recordConsent: async (consent) => saved.push(consent),
  });

  await controller.recordGoogleSignupConsent({
    validatedBody: {
      idToken: VALID_TOKEN,
      legalVersion: LEGAL_VERSION,
      googleSubject: 'client-supplied-subject',
    },
  }, {
    status() { return this; },
    end() {},
  });

  assert.deepEqual(saved, [{
    googleSubject: 'verified-google-subject',
    legalVersion: LEGAL_VERSION,
  }]);
});

test('Google signup consent is rejected when missing or stale, before token verification', async () => {
  assert.equal(googleConsentSchema.safeParse({ idToken: VALID_TOKEN }).success, false);
  assert.equal(googleConsentSchema.safeParse({ idToken: VALID_TOKEN, legalVersion: 'stale' }).success, false);

  let tokenVerifications = 0;
  const controller = createGoogleConsentController({
    verifyIdToken: async () => {
      tokenVerifications += 1;
      return { subject: 'verified-google-subject' };
    },
    recordConsent: async () => assert.fail('Consent must not be recorded without the current version.'),
  });

  await assert.rejects(controller.recordGoogleSignupConsent({
    validatedBody: { idToken: VALID_TOKEN },
  }, {}), { code: 'LEGAL_CONSENT_REQUIRED' });
  await assert.rejects(controller.recordGoogleSignupConsent({
    validatedBody: { idToken: VALID_TOKEN, legalVersion: 'stale' },
  }, {}), { code: 'LEGAL_CONSENT_REQUIRED' });
  assert.equal(tokenVerifications, 0);
});

test('Google consent route rejects missing consent before checking backend configuration', async () => {
  const response = await fetch(`${baseUrl}/api/auth/google/consent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: VALID_TOKEN }),
  });

  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'VALIDATION_ERROR');
});
