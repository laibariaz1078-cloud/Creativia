const { randomBytes } = require('node:crypto');
const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.CLIENT_ORIGIN = '';

const app = require('../src/app');
const { getDatabaseStatus } = require('../src/config/database');
const { registerSchema, updateProfileSchema, deleteAccountSchema } = require('../src/validation/authSchemas');
const { LEGAL_VERSION } = require('../../src/config/legalConfig.cjs');
const { hashRefreshToken, responseUser } = require('../src/services/tokenService');
const User = require('../src/models/User');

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

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  return { response, body: response.status === 204 ? null : await response.json() };
}

test('health reports Supabase readiness without revealing configuration', async () => {
  assert.equal(getDatabaseStatus().connected, false);
  const { response, body } = await request('/api/health');
  assert.equal(response.status, 503);
  assert.equal(body.status, 'degraded');
  assert.equal(body.database.provider, 'supabase');
  assert.equal(body.database.connected, false);
  assert.equal(JSON.stringify(body).includes('MONGODB_URI'), false);
  assert.equal(JSON.stringify(body).includes('SUPABASE_SERVICE_ROLE_KEY'), false);
});

test('registration validates input and refuses public role assignment', async () => {
  const invalid = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'A', email: 'not-an-email', password: 'short' }),
  });
  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');
  assert.ok(invalid.body.error.details.length > 0);

  const missingConsent = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Test User', email: 'person@example.com', password: 'long-enough-password' }),
  });
  assert.equal(missingConsent.response.status, 400);
  assert.equal(missingConsent.body.error.code, 'VALIDATION_ERROR');

  const staleConsent = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Test User', email: 'person@example.com', password: 'long-enough-password', legalVersion: 'old-version' }),
  });
  assert.equal(staleConsent.response.status, 400);
  assert.equal(staleConsent.body.error.code, 'VALIDATION_ERROR');

  const roleAssignment = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Test User', email: 'person@example.com', password: 'long-enough-password', legalVersion: LEGAL_VERSION, role: 'admin' }),
  });
  assert.equal(roleAssignment.response.status, 400);
  assert.equal(roleAssignment.body.error.code, 'VALIDATION_ERROR');
});

test('validation normalizes email and limits profile updates to permitted fields', () => {
  const registration = registerSchema.parse({
    name: ' Test User ',
    email: ' Person@Example.COM ',
    password: 'long-enough-password',
    legalVersion: LEGAL_VERSION,
  });
  assert.equal(registration.name, 'Test User');
  assert.equal(registration.email, 'person@example.com');
  assert.equal(registration.legalVersion, LEGAL_VERSION);
  assert.equal(registerSchema.safeParse({
    name: 'Test User',
    email: 'person@example.com',
    password: 'long-enough-password',
  }).success, false);
  assert.equal(updateProfileSchema.safeParse({ role: 'admin' }).success, false);
  assert.equal(updateProfileSchema.safeParse({ password: 'new-password' }).success, false);
  assert.deepEqual(updateProfileSchema.parse({ phone: ' 555-0144 ', jobTitle: ' Designer ' }), {
    phone: '555-0144',
    jobTitle: 'Designer',
  });
  assert.equal(updateProfileSchema.safeParse({ phone: 'x'.repeat(41) }).success, false);
  assert.equal(updateProfileSchema.safeParse({ jobTitle: 'x'.repeat(81) }).success, false);
});

test('account deletion requires a current password and rejects extra request fields', () => {
  assert.equal(deleteAccountSchema.safeParse({ password: 'current-password' }).success, true);
  assert.equal(deleteAccountSchema.safeParse({}).success, false);
  assert.equal(deleteAccountSchema.safeParse({ password: 'short' }).success, false);
  assert.equal(deleteAccountSchema.safeParse({ password: 'current-password', userId: 'another-user' }).success, false);
});

test('public user profile includes contact details but excludes private authentication data', () => {
  const user = new User({
    name: 'Test User',
    email: 'person@example.com',
    phone: '555-0144',
    jobTitle: 'Designer',
    passwordHash: 'never-return-this',
  });
  const publicProfile = responseUser(user);
  assert.equal(publicProfile.phone, '555-0144');
  assert.equal(publicProfile.jobTitle, 'Designer');
  assert.equal(publicProfile.role, 'user');
  assert.equal(publicProfile.googleLinked, false);
  assert.equal(publicProfile.passwordLoginEnabled, true);
  assert.equal(Object.hasOwn(publicProfile, 'passwordHash'), false);
  assert.equal(Object.hasOwn(publicProfile, 'refreshToken'), false);
});

test('user records can retain explicit legal consent version and server timestamp', () => {
  const acceptedAt = new Date('2026-11-06T12:00:00.000Z');
  const user = new User({
    name: 'Test User',
    email: 'person@example.com',
    passwordHash: 'password-hash',
    legalConsent: { version: LEGAL_VERSION, acceptedAt },
  });

  assert.equal(user.validateSync(), undefined);
  assert.equal(user.legalConsent.version, LEGAL_VERSION);
  assert.equal(user.legalConsent.acceptedAt.toISOString(), acceptedAt.toISOString());
});

test('valid auth requests report database unavailable when MongoDB is disconnected', async () => {
  const payload = { name: 'Test User', email: 'person@example.com', password: 'long-enough-password', legalVersion: LEGAL_VERSION };
  const registration = await request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
  assert.equal(registration.response.status, 503);
  assert.equal(registration.body.error.code, 'DATABASE_UNAVAILABLE');

  const login = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: payload.email, password: payload.password }),
  });
  assert.equal(login.response.status, 503);
  assert.equal(login.body.error.code, 'DATABASE_UNAVAILABLE');
});

test('cloud design API is not exposed', async () => {
  const result = await request('/api/designs');
  assert.equal(result.response.status, 404);
});

test('protected profile rejects missing and invalid access tokens', async () => {
  const missing = await request('/api/users/me');
  assert.equal(missing.response.status, 401);
  assert.equal(missing.body.error.code, 'AUTHENTICATION_REQUIRED');

  const invalid = await request('/api/users/me', {
    headers: { Authorization: 'Bearer not-a-valid-token' },
  });

  assert.equal(invalid.response.status, 401);
  assert.equal(invalid.body.error.code, 'INVALID_ACCESS_TOKEN');
});

test('public legal pages are accessible without authentication', async () => {
    const privacy = await fetch(`${baseUrl}/privacy-policy`);
    assert.equal(privacy.status, 200);
    assert.match(privacy.headers.get('content-type'), /text\/html/);
    assert.equal(privacy.headers.get('x-legal-version'), LEGAL_VERSION);
    const privacyHtml = await privacy.text();
    assert.match(privacyHtml, /cas\.designs\.v1/);
    assert.match(privacyHtml, new RegExp(`Version ${LEGAL_VERSION}`));
    assert.equal(privacyHtml.includes('{{LEGAL_VERSION}}'), false);

    const terms = await fetch(`${baseUrl}/terms`);
    assert.equal(terms.status, 200);
    assert.match(terms.headers.get('content-type'), /text\/html/);
    const termsHtml = await terms.text();
    assert.match(termsHtml, /ten downloads per UTC calendar month/);
    assert.equal(termsHtml.includes('{{LEGAL_VERSION}}'), false);

    const stylesheet = await fetch(`${baseUrl}/legal-assets/legal.css`);
    assert.equal(stylesheet.status, 200);
    assert.match(stylesheet.headers.get('content-type'), /text\/css/);
  });

  test('account deletion requires a valid access token and database connection', async () => {
    const missing = await request('/api/users/me', { method: 'DELETE' });
    assert.equal(missing.response.status, 401);
    assert.equal(missing.body.error.code, 'AUTHENTICATION_REQUIRED');

    const userId = '507f1f77bcf86cd799439011';
    const accessToken = jwt.sign({ tokenUse: 'access' }, process.env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: userId,
      issuer: 'customstudio-app-api',
      audience: 'customstudio-app-mobile',
      expiresIn: 60,
    });
    const unavailable = await request('/api/users/me', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(unavailable.response.status, 503);
    assert.equal(unavailable.body.error.code, 'DATABASE_UNAVAILABLE');
});

test('valid access token is accepted by auth middleware and admin assignment is rejected', async () => {
  const userId = '507f1f77bcf86cd799439011';
  const accessToken = jwt.sign({ tokenUse: 'access' }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    issuer: 'customstudio-app-api',
    audience: 'customstudio-app-mobile',
    expiresIn: 60,
  });
  const profile = await request('/api/users/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  assert.equal(profile.response.status, 503);
  assert.equal(profile.body.error.code, 'DATABASE_UNAVAILABLE');

  const escalation = await request('/api/users/me', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ role: 'admin' }),
  });
  assert.equal(escalation.response.status, 400);
  assert.equal(escalation.body.error.code, 'VALIDATION_ERROR');
});

test('refresh and logout endpoints report unavailable database when disconnected', async () => {
  const refresh = await request('/api/auth/refresh', { method: 'POST', body: '{}' });
  assert.equal(refresh.response.status, 503);
  assert.equal(refresh.body.error.code, 'DATABASE_UNAVAILABLE');

  const logout = await request('/api/auth/logout', { method: 'POST', body: '{}' });
  assert.equal(logout.response.status, 503);
  assert.equal(logout.body.error.code, 'DATABASE_UNAVAILABLE');
});

test('refresh-token storage uses a one-way hash', () => {
  const token = randomBytes(48).toString('base64url');
  const firstHash = hashRefreshToken(token);
  assert.equal(firstHash, hashRefreshToken(token));
  assert.notEqual(firstHash, token);
  assert.match(firstHash, /^[a-f0-9]{64}$/);
});

test('authentication endpoints enforce the per-IP rate limit', async () => {
  const responses = [];
  for (let attempt = 0; attempt < 11; attempt++) {
    const result = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: `limit-${attempt}@example.com`, password: 'long-enough-password' }),
    });
    responses.push(result.response.status);
  }

  assert.equal(responses[10], 429);
});
