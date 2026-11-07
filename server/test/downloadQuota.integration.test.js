require('dotenv').config();

const { randomBytes } = require('node:crypto');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const testMongoUri = process.env.CAS_TEST_MONGODB_URI;
let testDatabaseName = '';
try {
  testDatabaseName = new URL(testMongoUri).pathname.replace(/^\/+/, '').split('/')[0] || '';
} catch (_error) {
  testDatabaseName = '';
}
const isolatedTestDatabase = /(?:^|[_-])(test|testing|integration)(?:$|[_-])/i.test(testDatabaseName);
const enabled = process.env.CAS_RUN_MONGODB_INTEGRATION === '1'
  && Boolean(testMongoUri)
  && isolatedTestDatabase;

process.env.JWT_ACCESS_SECRET ||= randomBytes(48).toString('base64url');
process.env.CLIENT_ORIGIN = '';

const app = require('../src/app');
const { connectToDatabase } = require('../src/config/database');
const DownloadUsage = require('../src/models/DownloadUsage');
const RefreshToken = require('../src/models/RefreshToken');
const Subscription = require('../src/models/Subscription');
const User = require('../src/models/User');

function accessToken(userId) {
  return jwt.sign({ tokenUse: 'access' }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    issuer: 'customstudio-app-api',
    audience: 'customstudio-app-mobile',
    expiresIn: 60,
  });
}

async function request(baseUrl, path, token, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Connection: 'close',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  return { response, body: await response.json() };
}

test('MongoDB download quotas enforce Free limits and leave active Pro unlimited', {
  skip: !enabled && 'Set CAS_RUN_MONGODB_INTEGRATION=1 and CAS_TEST_MONGODB_URI to an isolated test database.',
}, async () => {
  const originalMongoUri = process.env.MONGODB_URI;
  process.env.MONGODB_URI = testMongoUri;
  let server;
  const userIds = [];
  try {
    await connectToDatabase();
    await User.init();
    await DownloadUsage.init();
    await Subscription.init();
    const suffix = randomBytes(10).toString('hex');
    const [freeUser, proUser] = await User.create([
      { name: 'Temporary Free Quota User', email: `quota-free-${suffix}@example.invalid`, passwordHash: 'integration-only' },
      { name: 'Temporary Pro Quota User', email: `quota-pro-${suffix}@example.invalid`, passwordHash: 'integration-only' },
    ]);
    userIds.push(freeUser._id, proUser._id);
    const now = new Date();
    await Subscription.create({
      userId: proUser._id,
      planType: 'monthly',
      amount: 10,
      currency: 'USD',
      status: 'active',
      provider: 'google_play',
      currentPeriodStart: new Date(now.getTime() - 60_000),
      currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    });

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const freeToken = accessToken(freeUser.id);
    const proToken = accessToken(proUser.id);

    const failedRequestId = `failed-${suffix}-123456`;
    const failedReservation = await request(baseUrl, '/api/subscriptions/downloads/reservations', freeToken, { requestId: failedRequestId });
    assert.equal(failedReservation.response.status, 201);
    const failed = await request(baseUrl, `/api/subscriptions/downloads/reservations/${failedRequestId}/fail`, freeToken, {});
    assert.equal(failed.body.reservation.status, 'failed');

    for (let index = 0; index < 10; index += 1) {
      const requestId = `free-${suffix}-${index}`;
      const reserved = await request(baseUrl, '/api/subscriptions/downloads/reservations', freeToken, { requestId });
      assert.equal(reserved.response.status, 201);
      const completed = await request(baseUrl, `/api/subscriptions/downloads/reservations/${requestId}/complete`, freeToken, {});
      assert.equal(completed.response.status, 200);
      assert.equal(completed.body.reservation.status, 'completed');
    }

    const overLimit = await request(baseUrl, '/api/subscriptions/downloads/reservations', freeToken, {
      requestId: `free-extra-${suffix}`,
    });
    assert.equal(overLimit.response.status, 403);
    assert.equal(overLimit.body.error.code, 'DOWNLOAD_LIMIT_REACHED');

    const proEntitlements = await fetch(`${baseUrl}/api/subscriptions/me`, {
      headers: { Authorization: `Bearer ${proToken}`, Connection: 'close' },
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(proEntitlements.status, 200);
    assert.equal((await proEntitlements.json()).entitlements.plan, 'pro');
    for (let index = 0; index < 12; index += 1) {
      const reserved = await request(baseUrl, '/api/subscriptions/downloads/reservations', proToken, {
        requestId: `pro-${suffix}-${index}`,
      });
      assert.equal(reserved.response.status, 201);
    }
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    }
    if (userIds.length) {
      await DownloadUsage.deleteMany({ userId: { $in: userIds } });
      await Subscription.deleteMany({ userId: { $in: userIds } });
      await RefreshToken.deleteMany({ user: { $in: userIds } });
      await User.deleteMany({ _id: { $in: userIds } });
    }
    if (mongoose.connection.readyState) await mongoose.disconnect();
    if (originalMongoUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalMongoUri;
  }
});
