const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  EXPECTED_SUPABASE_URL,
  checkSupabaseDatabase,
  getSupabaseConfiguration,
  requestSupabase,
  verifySupabaseAccessToken,
} = require('../src/services/supabaseBackend');

const TEST_ENV = {
  SUPABASE_URL: EXPECTED_SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-server-only-key',
};
const USER_ID = 'e3a8b7b2-7f6d-4c36-9db6-8a4c442ddab1';

test('backend is pinned to the Supabase project used by the applied billing migration', () => {
  assert.equal(EXPECTED_SUPABASE_URL, 'https://bnvpnjrddrfzcekkwenz.supabase.co');
});

test('requires complete backend configuration and blocks the wrong Supabase project', () => {
  assert.throws(
    () => getSupabaseConfiguration({}),
    { code: 'SUPABASE_BACKEND_NOT_CONFIGURED' },
  );
  assert.throws(
    () => getSupabaseConfiguration({
      ...TEST_ENV,
      SUPABASE_URL: 'https://different-project.supabase.co',
    }),
    { code: 'SUPABASE_PROJECT_MISMATCH' },
  );
});

test('rejects missing and malformed access tokens without contacting Supabase', async () => {
  let requests = 0;
  const fetchImpl = async () => {
    requests += 1;
    return new Response('{}', { status: 401 });
  };
  await assert.rejects(
    verifySupabaseAccessToken('', { env: TEST_ENV, fetchImpl }),
    { status: 401, code: 'INVALID_ACCESS_TOKEN' },
  );
  await assert.rejects(
    verifySupabaseAccessToken('contains whitespace token', { env: TEST_ENV, fetchImpl }),
    { status: 401, code: 'INVALID_ACCESS_TOKEN' },
  );
  assert.equal(requests, 0);
});

test('delegates signature, issuer, audience, and expiry verification to Supabase Auth', async () => {
  let request;
  const user = {
    id: USER_ID,
    email: 'person@example.test',
    email_confirmed_at: '2026-11-09T00:00:00Z',
  };
  const result = await verifySupabaseAccessToken('opaque-test-access-token-value', {
    env: TEST_ENV,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response(JSON.stringify(user), { status: 200 });
    },
  });
  assert.deepEqual(result, user);
  assert.equal(request.url, `${EXPECTED_SUPABASE_URL}/auth/v1/user`);
  assert.equal(request.options.headers.apikey, TEST_ENV.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(request.options.headers.Authorization, 'Bearer opaque-test-access-token-value');
});

test('rejects expired, invalid-issuer, and invalid-audience tokens rejected by Supabase Auth', async () => {
  for (const status of [401, 403]) {
    await assert.rejects(
      verifySupabaseAccessToken('rejected-test-access-token-value', {
        env: TEST_ENV,
        fetchImpl: async () => new Response(JSON.stringify({ message: 'invalid token' }), { status }),
      }),
      { status: 401, code: 'INVALID_ACCESS_TOKEN' },
    );
  }
});

test('fails closed when Supabase Auth is unreachable or returns malformed identity data', async () => {
  await assert.rejects(
    verifySupabaseAccessToken('opaque-test-access-token-value', {
      env: TEST_ENV,
      fetchImpl: async () => { throw new Error('private network detail'); },
    }),
    { status: 503, code: 'SUPABASE_AUTH_UNAVAILABLE' },
  );
  await assert.rejects(
    verifySupabaseAccessToken('opaque-test-access-token-value', {
      env: TEST_ENV,
      fetchImpl: async () => new Response(JSON.stringify({ id: 'not-a-uuid' }), { status: 200 }),
    }),
    { status: 401, code: 'INVALID_ACCESS_TOKEN' },
  );
});

test('service database requests use server-only credentials and sanitize failures', async () => {
  let request;
  await requestSupabase('rpc/get_server_entitlements', {
    env: TEST_ENV,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response(JSON.stringify({ plan: 'free' }), { status: 200 });
    },
  });
  assert.equal(request.url, `${EXPECTED_SUPABASE_URL}/rest/v1/rpc/get_server_entitlements`);
  assert.equal(request.options.headers.apikey, TEST_ENV.SUPABASE_SERVICE_ROLE_KEY);
  assert.equal(request.options.headers.Authorization, `Bearer ${TEST_ENV.SUPABASE_SERVICE_ROLE_KEY}`);

  await assert.rejects(
    requestSupabase('rpc/get_server_entitlements', {
      env: TEST_ENV,
      fetchImpl: async () => new Response(JSON.stringify({ message: 'database internals' }), { status: 500 }),
    }),
    { status: 503, code: 'SUPABASE_DATABASE_UNAVAILABLE' },
  );
});

test('Supabase health check performs a read-only zero-row profiles query', async () => {
  let request;
  const result = await checkSupabaseDatabase({
    env: TEST_ENV,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response('[]', { status: 200 });
    },
  });

  assert.deepEqual(result, { status: 'connected', connected: true });
  assert.equal(request.url, `${EXPECTED_SUPABASE_URL}/rest/v1/profiles?select=id&limit=0`);
  assert.equal(request.options.method, 'GET');
  assert.equal(request.options.body, undefined);
  assert.equal(request.options.headers.apikey, TEST_ENV.SUPABASE_SERVICE_ROLE_KEY);
});
