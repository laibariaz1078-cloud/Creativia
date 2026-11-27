const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHealthController } = require('../src/controllers/healthController');

async function callHealth(checkDatabase) {
  let responseStatus;
  let responseBody;
  const controller = createHealthController(checkDatabase);
  await controller({}, {
    status(status) {
      responseStatus = status;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  });
  return { status: responseStatus, body: responseBody };
}

test('health reports connected Supabase readiness', async () => {
  const result = await callHealth(async () => ({ status: 'connected', connected: true }));

  assert.equal(result.status, 200);
  assert.equal(result.body.status, 'ok');
  assert.deepEqual(result.body.database, {
    provider: 'supabase',
    status: 'connected',
    connected: true,
  });
});

test('health fails closed and does not expose Supabase error details', async () => {
  const result = await callHealth(async () => {
    throw new Error('sensitive connection information');
  });

  assert.equal(result.status, 503);
  assert.equal(result.body.status, 'degraded');
  assert.deepEqual(result.body.database, {
    provider: 'supabase',
    status: 'disconnected',
    connected: false,
  });
  assert.equal(JSON.stringify(result.body).includes('sensitive'), false);
});
