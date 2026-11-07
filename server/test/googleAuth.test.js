const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { after, before, test } = require('node:test');

process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.CLIENT_ORIGIN = '';

const app = require('../src/app');
const { createGoogleAuthController } = require('../src/controllers/googleAuthController');
const { createGoogleTokenVerifier } = require('../src/services/googleTokenService');
const { googleLinkSchema, googleSignInSchema } = require('../src/validation/authSchemas');
const { responseUser } = require('../src/services/tokenService');
const User = require('../src/models/User');

const LEGAL_VERSION = require('../../src/config/legalConfig.cjs').LEGAL_VERSION;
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

function query(value) {
  return {
    select() { return this; },
    session() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

function createHarness(initialUsers = []) {
  const state = { users: initialUsers, issued: null };
  let nextId = state.users.length + 1;
  const UserModel = {
    findOne(filter) {
      return query(state.users.find((user) => {
        if (filter.googleSubject !== undefined) return user.googleSubject === filter.googleSubject;
        if (filter.email !== undefined) return user.email === filter.email;
        return false;
      }) || null);
    },
    findById(id) { return query(state.users.find((user) => user._id === id) || null); },
    async create(docs) {
      const created = docs.map((doc) => ({
        ...doc,
        _id: `user-${nextId++}`,
        id: `user-${nextId - 1}`,
        passwordLoginEnabled: doc.passwordLoginEnabled !== false,
      }));
      state.users.push(...created);
      return created;
    },
    async updateOne(filter, update) {
      const user = state.users.find((entry) => entry._id === filter._id
        && (!filter.email || entry.email === filter.email)
        && (!filter.passwordHash || entry.passwordHash === filter.passwordHash)
        && (!filter.googleSubject || filter.googleSubject.$in.includes(entry.googleSubject ?? null)));
      if (!user) return { matchedCount: 0 };
      Object.assign(user, update.$set);
      return { matchedCount: 1 };
    },
  };
  const mongoose = {
    async startSession() {
      return {
        async withTransaction(callback) { return callback(); },
        async endSession() {},
      };
    },
  };
  const controller = createGoogleAuthController({
    User: UserModel,
    bcrypt: {
      async hash(value) { return `hashed:${value}`; },
      async compare(value, hash) { return `hashed:${value}` === hash; },
    },
    mongoose,
    verifyIdToken: async () => ({ subject: 'google-subject', email: 'person@example.com', name: 'Google Person' }),
    issueTokens: async () => ({ accessToken: 'app-access-token', refreshToken: 'app-refresh-token' }),
    findForTokenIssue: async (id) => state.users.find((user) => user.id === id) || null,
    sendTokens(_res, user, tokens, status) { state.issued = { user, tokens, status }; },
  });
  return { ...controller, state };
}

test('Google token verification delegates signature, issuer, expiry, and audience verification to Google Auth Library', async () => {
  let verificationOptions;
  const verifier = createGoogleTokenVerifier({
    env: {
      GOOGLE_WEB_CLIENT_ID: 'web-client-id',
      GOOGLE_ANDROID_CLIENT_ID: 'android-client-id',
    },
    now: () => 1_800_000_000_000,
    OAuth2ClientClass: class {
      async verifyIdToken(options) {
        verificationOptions = options;
        return {
          getPayload() {
            return {
              iss: 'https://accounts.google.com',
              aud: 'web-client-id',
              exp: 1_800_000_100,
              email_verified: true,
              sub: 'google-subject',
              email: ' Person@Example.com ',
              name: 'Google Person',
            };
          },
        };
      }
    },
  });

  assert.deepEqual(await verifier.verifyGoogleIdToken('signed-id-token'), {
    subject: 'google-subject',
    email: 'person@example.com',
    name: 'Google Person',
  });
  assert.deepEqual(verificationOptions, {
    idToken: 'signed-id-token',
    audience: ['web-client-id', 'android-client-id'],
  });
});

test('Google token verification rejects missing configuration and unverified or expired claims', async () => {
  const missingConfig = createGoogleTokenVerifier({
    env: {},
    OAuth2ClientClass: class {},
  });
  await assert.rejects(missingConfig.verifyGoogleIdToken('id-token'), { code: 'GOOGLE_AUTH_NOT_CONFIGURED' });

  for (const payload of [
    { iss: 'https://accounts.google.com', aud: 'web', exp: 1_900_000_000, email_verified: false, sub: 'id', email: 'person@example.com' },
    { iss: 'https://attacker.example', aud: 'web', exp: 1_900_000_000, email_verified: true, sub: 'id', email: 'person@example.com' },
    { iss: 'https://accounts.google.com', aud: 'other', exp: 1_900_000_000, email_verified: true, sub: 'id', email: 'person@example.com' },
    { iss: 'https://accounts.google.com', aud: 'web', exp: 1_700_000_000, email_verified: true, sub: 'id', email: 'person@example.com' },
  ]) {
    const verifier = createGoogleTokenVerifier({
      env: { GOOGLE_WEB_CLIENT_ID: 'web' },
      now: () => 1_800_000_000_000,
      OAuth2ClientClass: class {
        async verifyIdToken() { return { getPayload: () => payload }; }
      },
    });
    await assert.rejects(verifier.verifyGoogleIdToken('id-token'), { code: 'GOOGLE_TOKEN_INVALID' });
  }
});

test('Google auth request schemas accept only ID token, legal consent, and explicit link password', () => {
  assert.equal(googleSignInSchema.safeParse({ idToken: 'x'.repeat(100), legalVersion: LEGAL_VERSION }).success, true);
  assert.equal(googleSignInSchema.safeParse({ idToken: 'x'.repeat(100), legalVersion: 'stale' }).success, false);
  assert.equal(googleLinkSchema.safeParse({ idToken: 'x'.repeat(100), currentPassword: 'current-password' }).success, true);
  assert.equal(googleLinkSchema.safeParse({ idToken: 'x'.repeat(100), currentPassword: 'x', email: 'attacker@example.com' }).success, false);
});

test('Google routes are mounted and account linking requires authentication', async () => {
  const validToken = 'x'.repeat(100);
  const response = await fetch(`${baseUrl}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: validToken, legalVersion: LEGAL_VERSION }),
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'DATABASE_UNAVAILABLE');

  const link = await fetch(`${baseUrl}/api/auth/google/link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: validToken, currentPassword: 'current-password' }),
  });
  assert.equal(link.status, 401);
  assert.equal((await link.json()).error.code, 'AUTHENTICATION_REQUIRED');
});

test('new Google account creation requires accepted legal terms and never stores a Google access token', async () => {
  const harness = createHarness();
  const response = { json(body) { this.body = body; } };
  await harness.googleSignIn({
    validatedBody: { idToken: 'signed-id-token', legalVersion: LEGAL_VERSION },
  }, response);

  assert.equal(harness.state.users.length, 1);
  assert.equal(harness.state.users[0].email, 'person@example.com');
  assert.equal(harness.state.users[0].googleSubject, 'google-subject');
  assert.equal(harness.state.users[0].passwordLoginEnabled, false);
  assert.match(harness.state.users[0].passwordHash, /^hashed:/);
  assert.equal(harness.state.issued.tokens.accessToken, 'app-access-token');
  assert.equal(harness.state.issued.status, 201);
  assert.equal(Object.hasOwn(harness.state.issued.tokens, 'googleAccessToken'), false);
  assert.deepEqual(harness.state.users[0].legalConsent, {
    version: LEGAL_VERSION,
    acceptedAt: harness.state.users[0].legalConsent.acceptedAt,
  });
});

test('existing linked Google account signs in without changing its profile', async () => {
  const existing = {
    _id: 'linked-id',
    id: 'linked-id',
    email: 'person@example.com',
    googleSubject: 'google-subject',
    name: 'Existing Profile Name',
    passwordLoginEnabled: true,
  };
  const harness = createHarness([existing]);
  await harness.googleSignIn({
    validatedBody: { idToken: 'signed-id-token', legalVersion: LEGAL_VERSION },
  }, {});

  assert.equal(harness.state.users.length, 1);
  assert.equal(harness.state.users[0].name, 'Existing Profile Name');
  assert.equal(harness.state.issued.status, 200);
});

test('matching password account is not silently linked or duplicated by Google sign-in', async () => {
  const existing = {
    _id: 'existing-id',
    id: 'existing-id',
    email: 'person@example.com',
    googleSubject: undefined,
    passwordHash: 'hashed:current-password',
    passwordLoginEnabled: true,
  };
  const harness = createHarness([existing]);

  await assert.rejects(
    harness.googleSignIn({ validatedBody: { idToken: 'signed-id-token', legalVersion: LEGAL_VERSION } }, {}),
    { code: 'GOOGLE_ACCOUNT_LINK_REQUIRED' },
  );
  assert.equal(harness.state.users.length, 1);
  assert.equal(existing.googleSubject, undefined);
});

test('linking requires current-password proof and the same verified email', async () => {
  const existing = {
    _id: 'existing-id',
    id: 'existing-id',
    email: 'person@example.com',
    passwordHash: 'hashed:current-password',
    passwordLoginEnabled: true,
  };
  const harness = createHarness([existing]);
  const req = {
    auth: { userId: 'existing-id' },
    validatedBody: { idToken: 'signed-id-token', currentPassword: 'current-password' },
  };
  await harness.linkGoogleAccount(req, { json(body) { this.body = body; } });
  assert.equal(existing.googleSubject, 'google-subject');

  const wrongPassword = createHarness([{
    ...existing,
    googleSubject: undefined,
  }]);
  await assert.rejects(
    wrongPassword.linkGoogleAccount({
      ...req,
      validatedBody: { ...req.validatedBody, currentPassword: 'wrong-password' },
    }, {}),
    { code: 'CURRENT_PASSWORD_INVALID' },
  );

  const mismatch = createGoogleAuthController({
    User: { findById() { return query({ ...existing, googleSubject: undefined }); } },
    bcrypt: { async compare() { return true; } },
    mongoose: {
      async startSession() {
        return { async withTransaction(callback) { return callback(); }, async endSession() {} };
      },
    },
    verifyIdToken: async () => ({ subject: 'other-subject', email: 'other@example.com', name: '' }),
  });
  await assert.rejects(mismatch.linkGoogleAccount(req, {}), { code: 'GOOGLE_EMAIL_MISMATCH' });
});

test('public user profile reports sign-in methods without exposing the Google subject', () => {
  const user = new User({
    name: 'Google Person',
    email: 'person@example.com',
    passwordHash: 'private-hash',
    googleSubject: 'private-google-subject',
  });
  const result = responseUser(user);
  assert.equal(result.googleLinked, true);
  assert.equal(result.passwordLoginEnabled, true);
  assert.equal(Object.hasOwn(result, 'googleSubject'), false);
});
