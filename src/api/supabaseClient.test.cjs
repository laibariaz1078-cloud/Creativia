const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createSecureStoreAdapter, createSupabaseClient } = require('./supabaseClient');

function makeSecureStore() {
  const values = new Map();
  return {
    values,
    async getItemAsync(key) { return values.get(key) || null; },
    async setItemAsync(key, value) { values.set(key, value); },
    async deleteItemAsync(key) { values.delete(key); },
  };
}

test('creates a persistent Supabase client backed by SecureStore', async () => {
  const secureStore = makeSecureStore();
  let clientOptions;
  const client = createSupabaseClient({
    url: 'https://project.supabase.co/',
    key: 'publishable-key',
    secureStore,
    clientFactory: (url, key, options) => {
      clientOptions = { url, key, options };
      return { created: true };
    },
  });

  assert.deepEqual(client, { created: true });
  assert.equal(clientOptions.url, 'https://project.supabase.co');
  assert.equal(clientOptions.key, 'publishable-key');
  assert.equal(clientOptions.options.auth.persistSession, true);
  assert.equal(clientOptions.options.auth.autoRefreshToken, true);
  assert.equal(clientOptions.options.auth.flowType, 'pkce');
  assert.equal(clientOptions.options.auth.detectSessionInUrl, false);

  const storage = clientOptions.options.auth.storage;
  await storage.setItem('auth-token', 'session-value');
  assert.equal(await storage.getItem('auth-token'), 'session-value');
  await storage.removeItem('auth-token');
  assert.equal(await storage.getItem('auth-token'), null);
});

test('does not create an unconfigured client and rejects non-HTTPS URLs', () => {
  assert.equal(createSupabaseClient({ url: '', key: 'key', secureStore: makeSecureStore() }), null);
  assert.throws(
    () => createSupabaseClient({
      url: 'http://project.supabase.co',
      key: 'key',
      secureStore: makeSecureStore(),
    }),
    /HTTPS/,
  );
});

test('SecureStore adapter preserves the promise-based storage contract', async () => {
  const secureStore = makeSecureStore();
  const adapter = createSecureStoreAdapter(secureStore);
  await adapter.setItem('session', 'value');
  assert.equal(await adapter.getItem('session'), 'value');
  await adapter.removeItem('session');
  assert.equal(await adapter.getItem('session'), null);
});

test('uses browser storage for persistent Supabase auth on web', async () => {
  const values = new Map();
  const webStorage = {
    getItem(key) { return values.get(key) || null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); },
  };
  let clientOptions;
  createSupabaseClient({
    url: 'https://project.supabase.co',
    key: 'publishable-key',
    platform: 'web',
    webStorage,
    clientFactory: (_url, _key, options) => {
      clientOptions = options;
      return { created: true };
    },
  });

  const storage = clientOptions.auth.storage;
  await storage.setItem('auth-token', 'web-session');
  assert.equal(await storage.getItem('auth-token'), 'web-session');
  await storage.removeItem('auth-token');
  assert.equal(await storage.getItem('auth-token'), null);
});

test('SecureStore adapter chunks large sessions without exceeding the platform value limit', async () => {
  const values = new Map();
  const secureStore = {
    async getItemAsync(key) { return values.get(key) || null; },
    async setItemAsync(key, value) {
      assert.ok(Buffer.byteLength(value, 'utf8') <= 2048);
      values.set(key, value);
    },
    async deleteItemAsync(key) { values.delete(key); },
  };
  const adapter = createSecureStoreAdapter(secureStore);
  const legacySession = JSON.stringify({ access_token: 'legacy-session' });
  const largeSession = JSON.stringify({ access_token: 'x'.repeat(5000), refresh_token: 'y'.repeat(2000) });

  await secureStore.setItemAsync('supabase-session', legacySession);
  assert.equal(await adapter.getItem('supabase-session'), legacySession);

  await adapter.setItem('supabase-session', largeSession);
  assert.equal(await adapter.getItem('supabase-session'), largeSession);
  assert.ok([...values.values()].every((value) => Buffer.byteLength(value, 'utf8') <= 2048));

  await adapter.setItem('supabase-session', 'small-session');
  assert.equal(await adapter.getItem('supabase-session'), 'small-session');
  assert.equal([...values.keys()].some((key) => key.startsWith('supabase-session.chunk.')), false);

  await adapter.setItem('supabase-session', largeSession);
  await adapter.removeItem('supabase-session');
  assert.equal(await adapter.getItem('supabase-session'), null);
  assert.equal(values.size, 0);
});

test('SecureStore adapter keeps the prior session when writing replacement chunks fails', async () => {
  const values = new Map();
  const secureStore = {
    failWrites: false,
    async getItemAsync(key) { return values.get(key) || null; },
    async setItemAsync(key, value) {
      if (this.failWrites && key.includes('.chunk.')) throw new Error('simulated secure storage failure');
      values.set(key, value);
    },
    async deleteItemAsync(key) { values.delete(key); },
  };
  const adapter = createSecureStoreAdapter(secureStore);
  const previousSession = JSON.stringify({ access_token: 'p'.repeat(5000) });
  await adapter.setItem('supabase-session', previousSession);

  secureStore.failWrites = true;
  await assert.rejects(adapter.setItem('supabase-session', JSON.stringify({ access_token: 'n'.repeat(6000) })));
  assert.equal(await adapter.getItem('supabase-session'), previousSession);
});
