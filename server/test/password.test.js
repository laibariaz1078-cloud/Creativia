const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { after, before, test } = require('node:test');

process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');

const { createPasswordController, constants } = require('../src/controllers/passwordController');
const app = require('../src/app');
const {
  changePasswordSchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  passwordResetVerifySchema,
} = require('../src/validation/authSchemas');

const EMAIL = 'person@example.com';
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

function makeHarness({ userExists = true, emailFails = false, emailConfigured = true } = {}) {
  let now = new Date('2026-01-01T00:00:00.000Z');
  const user = userExists
    ? { _id: 'user-id', id: 'user-id', email: EMAIL, passwordHash: 'hash:old-password' }
    : null;
  const refreshTokens = [{ user: 'user-id', revokedAt: null }, { user: 'user-id', revokedAt: null }];
  const state = { challenge: null, deliveredCodes: [], refreshTokens, transactionCount: 0 };

  const userModel = {
    findOne({ email }) { return query(user?.email === email ? user : null); },
    findById(id) { return query(user?._id === id ? user : null); },
    async updateOne(filter, update) {
      if (!user || filter._id !== user._id
          || (filter.passwordHash && filter.passwordHash !== user.passwordHash)) {
        return { matchedCount: 0 };
      }
      Object.assign(user, update.$set);
      user.sessionRevision = (user.sessionRevision || 0) + (update.$inc?.sessionRevision || 0);
      return { matchedCount: 1 };
    },
  };

  const challengeModel = {
    findOne() { return query(state.challenge); },
    async findOneAndUpdate(filter, update) {
      if (update.$set?.otpHash && update.$set?.resendAfter) {
        if (state.challenge && state.challenge.resendAfter > now && state.challenge.expiresAt > now) return null;
        state.challenge = {
          _id: 'challenge-id',
          user: 'user-id',
          attempts: 0,
          ...update.$set,
        };
        return state.challenge;
      }
      if (!state.challenge || (filter.otpHash && filter.otpHash !== state.challenge.otpHash)) return null;
      if (filter.attempts?.$lt !== undefined && state.challenge.attempts >= filter.attempts.$lt) return null;
      if (filter.expiresAt?.$gt && state.challenge.expiresAt <= filter.expiresAt.$gt) return null;
      if (filter.resetTokenExpiresAt?.$gt && state.challenge.resetTokenExpiresAt <= filter.resetTokenExpiresAt.$gt) return null;
      if (filter.resetTokenHash && filter.resetTokenHash !== state.challenge.resetTokenHash) return null;
      if (update.$inc?.attempts) state.challenge.attempts += update.$inc.attempts;
      if (update.$set) Object.assign(state.challenge, update.$set);
      return state.challenge;
    },
    async updateOne(filter, update) {
      if (!state.challenge || filter.otpHash !== state.challenge.otpHash
          || state.challenge.expiresAt <= filter.expiresAt.$gt
          || state.challenge.attempts >= filter.attempts.$lt) return { modifiedCount: 0 };
      Object.assign(state.challenge, update.$set);
      return { modifiedCount: 1 };
    },
    async deleteOne(filter) {
      if (state.challenge?.user === filter.user && state.challenge.otpHash === filter.otpHash) {
        state.challenge = null;
      }
    },
  };

  const refreshTokenModel = {
    async updateMany(filter, update) {
      for (const token of refreshTokens) {
        if (token.user === filter.user && token.revokedAt === null) Object.assign(token, update.$set);
      }
    },
  };
  const mongoose = {
    async startSession() {
      return {
        async withTransaction(callback) {
          state.transactionCount += 1;
          return callback();
        },
        async endSession() {},
      };
    },
  };
  const bcrypt = {
    async hash(value) { return `hash:${value}`; },
    async compare(value, hash) { return `hash:${value}` === hash; },
  };
  const emailService = {
    getPublicConfig() { return { configured: emailConfigured }; },
    async sendPasswordResetCode({ code }) {
      if (emailFails) throw new Error('test delivery failure');
      state.deliveredCodes.push(code);
    },
  };

  const controller = createPasswordController({
    User: userModel,
    RefreshToken: refreshTokenModel,
    PasswordResetChallenge: challengeModel,
    bcrypt,
    mongoose,
    emailService,
    now: () => new Date(now),
    generateInteger: (min, max) => {
      assert.equal(min, 1000);
      assert.equal(max, 10000);
      return 1234;
    },
    generateBytes: () => Buffer.from('0123456789abcdef0123456789abcdef'),
  });
  return {
    ...controller,
    state,
    user,
    setNow(value) { now = new Date(value); },
  };
}

function response() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('password recovery schemas validate email, four-digit OTP, confirmation, and password limits', () => {
  assert.equal(passwordResetRequestSchema.safeParse({ email: EMAIL }).success, true);
  assert.equal(passwordResetRequestSchema.safeParse({ email: EMAIL, extra: true }).success, false);
  assert.equal(passwordResetVerifySchema.safeParse({ email: EMAIL, code: '1234' }).success, true);
  assert.equal(passwordResetVerifySchema.safeParse({ email: EMAIL, code: '123' }).success, false);
  assert.equal(passwordResetSchema.safeParse({
    email: EMAIL,
    resetAuthorization: 'x'.repeat(32),
    newPassword: 'new-password',
    confirmPassword: 'different-password',
  }).success, false);
  assert.equal(changePasswordSchema.safeParse({
    currentPassword: 'old-password',
    newPassword: 'new-password',
    confirmPassword: 'new-password',
  }).success, true);
});

test('password routes are mounted and password change requires authentication', async () => {
  const request = async (path, body) => fetch(`${baseUrl}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const resetRequest = await request('password-reset/request', { email: EMAIL });
  const verify = await request('password-reset/verify', { email: EMAIL, code: '1234' });
  const reset = await request('password-reset/reset', {
    email: EMAIL,
    resetAuthorization: 'x'.repeat(32),
    newPassword: 'new-password',
    confirmPassword: 'new-password',
  });
  const change = await request('change-password', {
    currentPassword: 'old-password',
    newPassword: 'new-password',
    confirmPassword: 'new-password',
  });

  assert.equal(resetRequest.status, 503);
  assert.equal((await resetRequest.json()).error.code, 'DATABASE_UNAVAILABLE');
  assert.equal(verify.status, 503);
  assert.equal(reset.status, 503);
  assert.equal(change.status, 401);
  assert.equal((await change.json()).error.code, 'AUTHENTICATION_REQUIRED');
});

test('reset request stores only a hashed OTP and returns a generic response', async () => {
  const harness = makeHarness();
  const res = response();
  await harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, res);

  assert.equal(res.statusCode, 202);
  assert.match(res.body.message, /If an account exists/);
  assert.equal(JSON.stringify(res.body).includes('1234'), false);
  assert.equal(harness.state.deliveredCodes[0], '1234');
  assert.notEqual(harness.state.challenge.otpHash, '1234');
  assert.equal(
    harness.state.challenge.expiresAt.getTime(),
    new Date('2026-01-01T00:00:00.000Z').getTime() + constants.OTP_LIFETIME_MS,
  );
});

test('unknown emails get the same generic accepted response without email delivery', async () => {
  const harness = makeHarness({ userExists: false });
  const res = response();
  await harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, res);
  assert.equal(res.statusCode, 202);
  assert.match(res.body.message, /If an account exists/);
  assert.equal(harness.state.deliveredCodes.length, 0);
});

test('missing SMTP configuration returns an error and does not create a challenge', async () => {
  const harness = makeHarness({ emailConfigured: false });
  await assert.rejects(
    harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, response()),
    { code: 'PASSWORD_RESET_EMAIL_NOT_CONFIGURED' },
  );
  assert.equal(harness.state.challenge, null);
});

test('invalid OTP attempts are capped and resend cooldown is enforced', async () => {
  const harness = makeHarness();
  await harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, response());
  for (let attempt = 0; attempt < constants.MAX_OTP_ATTEMPTS - 1; attempt += 1) {
    await assert.rejects(
      harness.verifyPasswordResetCode({ validatedBody: { email: EMAIL, code: '9999' } }, response()),
      { code: 'PASSWORD_RESET_CODE_INVALID' },
    );
  }
  await assert.rejects(
    harness.verifyPasswordResetCode({ validatedBody: { email: EMAIL, code: '9999' } }, response()),
    { code: 'PASSWORD_RESET_ATTEMPTS_EXCEEDED' },
  );
  assert.equal(harness.state.challenge.attempts, constants.MAX_OTP_ATTEMPTS);
  assert.ok(harness.state.challenge.otpHash);

  await harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, response());
  assert.equal(harness.state.deliveredCodes.length, 1);
  harness.setNow('2026-01-01T00:01:01.000Z');
  await harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, response());
  assert.equal(harness.state.deliveredCodes.length, 2);
});

test('expired OTPs cannot be verified', async () => {
  const harness = makeHarness();
  await harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, response());
  harness.setNow(new Date(Date.parse('2026-01-01T00:00:00.000Z') + constants.OTP_LIFETIME_MS));
  await assert.rejects(
    harness.verifyPasswordResetCode({ validatedBody: { email: EMAIL, code: '1234' } }, response()),
    { code: 'PASSWORD_RESET_CODE_EXPIRED' },
  );
});

test('email delivery failure is surfaced and the new challenge is removed', async () => {
  const harness = makeHarness({ emailFails: true });
  await assert.rejects(
    harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, response()),
    /test delivery failure/,
  );
  assert.equal(harness.state.challenge, null);
});

test('reset authorization expires after its short lifetime', async () => {
  const harness = makeHarness();
  await harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, response());
  const verified = response();
  await harness.verifyPasswordResetCode({ validatedBody: { email: EMAIL, code: '1234' } }, verified);
  harness.setNow(
    new Date(Date.parse('2026-01-01T00:00:00.000Z')
      + constants.OTP_LIFETIME_MS + constants.RESET_AUTHORIZATION_LIFETIME_MS),
  );
  await assert.rejects(
    harness.resetPassword({
      validatedBody: {
        email: EMAIL,
        resetAuthorization: verified.body.resetAuthorization,
        newPassword: 'new-password',
        confirmPassword: 'new-password',
      },
    }, response()),
    { code: 'PASSWORD_RESET_AUTHORIZATION_INVALID' },
  );
  assert.equal(harness.user.passwordHash, 'hash:old-password');
});

test('OTP verification is single-use; reset authorization updates password and revokes refresh sessions', async () => {
  const harness = makeHarness();
  await harness.requestPasswordReset({ validatedBody: { email: EMAIL } }, response());
  const verified = response();
  await harness.verifyPasswordResetCode({ validatedBody: { email: EMAIL, code: '1234' } }, verified);
  assert.ok(verified.body.resetAuthorization);
  assert.notEqual(harness.state.challenge.resetTokenHash, verified.body.resetAuthorization);
  await assert.rejects(
    harness.verifyPasswordResetCode({ validatedBody: { email: EMAIL, code: '1234' } }, response()),
    { code: 'PASSWORD_RESET_CODE_INVALID' },
  );

  const resetBody = {
    email: EMAIL,
    resetAuthorization: verified.body.resetAuthorization,
    newPassword: 'new-password',
    confirmPassword: 'new-password',
  };
  const resetResponse = response();
  await harness.resetPassword({ validatedBody: resetBody }, resetResponse);
  assert.match(resetResponse.body.message, /successfully/);
  assert.equal(harness.user.passwordHash, 'hash:new-password');
  assert.ok(harness.state.refreshTokens.every((token) => token.revokedAt instanceof Date));
  await assert.rejects(
    harness.resetPassword({ validatedBody: resetBody }, response()),
    { code: 'PASSWORD_RESET_AUTHORIZATION_INVALID' },
  );
});

test('change password requires the current password and revokes refresh sessions on success', async () => {
  const harness = makeHarness();
  const request = (currentPassword) => ({
    auth: { userId: 'user-id' },
    validatedBody: { currentPassword, newPassword: 'new-password', confirmPassword: 'new-password' },
  });
  await assert.rejects(
    harness.changePassword(request('incorrect-password'), response()),
    { code: 'CURRENT_PASSWORD_INVALID' },
  );
  assert.equal(harness.user.passwordHash, 'hash:old-password');
  await harness.changePassword(request('old-password'), response());
  assert.equal(harness.user.passwordHash, 'hash:new-password');
  assert.ok(harness.state.refreshTokens.every((token) => token.revokedAt instanceof Date));
});
