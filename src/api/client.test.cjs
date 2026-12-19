const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ApiClientError, createApiClient } = require('./client');
const PREVIEW_API_URL = 'https://certificates-shut-import-modification.trycloudflare.com';
const SUPABASE_PROJECT_URL = 'https://project.example.test';
const SUPABASE_PUBLISHABLE_KEY = 'test-publishable-key';

process.env.EXPO_PUBLIC_SUPABASE_URL = SUPABASE_PROJECT_URL;
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = SUPABASE_PUBLISHABLE_KEY;

function makeSecureStore() {
  const values = new Map();
  return {
    values,
    async getItemAsync(key) { return values.get(key) || null; },
    async setItemAsync(key, value) { values.set(key, value); },
    async deleteItemAsync(key) { values.delete(key); },
  };
}

function jsonResponse(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async json() { return body; },
  };
}

test('public API requests require a valid reachable API URL', async () => {
  const secureStore = makeSecureStore();
  await assert.rejects(
    createApiClient({ apiBaseUrl: '', secureStore }).getSupportConfig(),
    { code: 'API_URL_NOT_CONFIGURED' },
  );
  await assert.rejects(
    createApiClient({ apiBaseUrl: 'https://certificates-shut-import-modification.trycloudflare.com', secureStore }).getSupportConfig(),
    { code: 'API_URL_INVALID_FOR_DEVICE' },
  );
  const webRequests = [];
  const webClient = createApiClient({
    apiBaseUrl: 'https://certificates-shut-import-modification.trycloudflare.com',
    platform: 'web',
    secureStore,
    fetchImpl: async (url) => {
      webRequests.push(url);
      return jsonResponse(200, { configured: true });
    },
  });
  assert.deepEqual(await webClient.getSupportConfig(), { configured: true });
  assert.deepEqual(webRequests, ['https://certificates-shut-import-modification.trycloudflare.com/api/support/config']);
  assert.doesNotThrow(() => createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async () => {},
  }));
});

test('support configuration and messages remain public backend operations', async () => {
  const requests = [];
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return url.endsWith('/api/support/config')
        ? jsonResponse(200, { configured: true, supportEmail: 'support@example.com' })
        : jsonResponse(202, { message: 'Your support request was accepted by the email service.' });
    },
  });

  assert.deepEqual(await client.getSupportConfig(), {
    configured: true,
    supportEmail: 'support@example.com',
  });
  assert.deepEqual(await client.sendSupportMessage({
    email: 'person@example.com',
    message: 'Please help me with a saved design.',
  }), { message: 'Your support request was accepted by the email service.' });
  assert.equal(requests[0].url.endsWith('/api/support/config'), true);
  assert.equal(requests[1].url.endsWith('/api/support/messages'), true);
  assert.equal(requests[1].options.method, 'POST');
  assert.equal(requests[1].options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(requests[1].options.body), {
    email: 'person@example.com',
    message: 'Please help me with a saved design.',
  });
});

test('public support and subscription catalog errors remain visible', async () => {
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    fetchImpl: async () => jsonResponse(502, {
      error: {
        code: 'SUPPORT_EMAIL_AUTH_FAILED',
        message: 'Support email authentication failed. Please try again later.',
      },
    }),
  });

  await assert.rejects(client.sendSupportMessage({
    email: 'person@example.com',
    message: 'Please help me.',
  }), {
    status: 502,
    code: 'SUPPORT_EMAIL_AUTH_FAILED',
    message: 'Support email authentication failed. Please try again later.',
  });
});

test('subscription plan catalog remains a public Supabase Edge Function call', async () => {
  const catalog = {
    plans: [
      { planType: 'monthly', amountMinor: 1000, currency: 'USD', interval: 'MONTH', intervalCount: 1 },
      { planType: 'yearly', amountMinor: 9900, currency: 'USD', interval: 'YEAR', intervalCount: 1 },
    ],
  };
  let request;
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse(200, catalog);
    },
  });

  assert.deepEqual(await client.getSubscriptionPlans(), catalog);
  assert.equal(request.url, `${SUPABASE_PROJECT_URL}/functions/v1/stripe-billing/plans`);
  assert.equal(request.options.headers.apikey, SUPABASE_PUBLISHABLE_KEY);
  assert.equal(request.options.headers.Authorization, undefined);
});

test('authenticated subscription requests use the Supabase Edge Function and bearer token', async () => {
  let request;
  const logs = [];
  const client = createApiClient({
    apiBaseUrl: `${PREVIEW_API_URL}/api/`,
    secureStore: makeSecureStore(),
    logger: { info: (message) => logs.push(message) },
    supabaseClient: {
      auth: {
        async getSession() {
          return { data: { session: { access_token: 'test-access-token' } }, error: null };
        },
      },
    },
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse(200, { entitlements: { plan: 'free' } });
    },
  });

  assert.deepEqual(await client.getSubscriptionEntitlements(), { plan: 'free' });
  assert.equal(request.url, `${SUPABASE_PROJECT_URL}/functions/v1/stripe-billing/me`);
  assert.equal(request.options.method, 'GET');
  assert.equal(request.options.headers.Authorization, 'Bearer test-access-token');
  assert.deepEqual(logs, [
    `[CustomStudio API] GET ${SUPABASE_PROJECT_URL}/functions/v1/stripe-billing/me`,
    `[CustomStudio API] HTTP 200 GET ${SUPABASE_PROJECT_URL}/functions/v1/stripe-billing/me`,
  ]);
});

test('AI generation sends the prompt with the current Supabase bearer token on web', async () => {
  const requests = [];
  const browserValues = new Map();
  const client = createApiClient({
    apiBaseUrl: 'https://certificates-shut-import-modification.trycloudflare.com',
    platform: 'web',
    webStorage: {
      getItem(key) { return browserValues.get(key) || null; },
      setItem(key, value) { browserValues.set(key, value); },
      removeItem(key) { browserValues.delete(key); },
    },
    supabaseClient: {
      auth: {
        async getSession() {
          return { data: { session: { access_token: 'signed-in-access-token' } }, error: null };
        },
      },
    },
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse(200, {
        type: 'text',
        summary: 'A warm invitation message.',
        versions: [{ label: 'Warm', text: 'Join us for a joyful celebration.' }],
      });
    },
  });
  const prompt = 'Write a warm wedding invitation.';

  const result = await client.generateAiDesign({
    module: 'invite',
    task: 'generate',
    prompt,
    selectedText: 'Partner One & Partner Two',
    selectedElement: { type: 'text', fontFamily: 'Georgia', fontSize: 24, align: 'center' },
  });

  assert.deepEqual(result.versions, [
    { label: 'Warm', text: 'Join us for a joyful celebration.' },
  ]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://certificates-shut-import-modification.trycloudflare.com/api/ai/generate');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.headers.Authorization, 'Bearer signed-in-access-token');
  assert.equal(requests[0].options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    module: 'invite',
    task: 'generate',
    prompt,
    selectedText: 'Partner One & Partner Two',
    selectedElement: { type: 'text', fontFamily: 'Georgia', fontSize: 24, align: 'center' },
  });
});

test('API URLs normalize the base prefix and health checks target the server root', async () => {
  const requests = [];
  const logs = [];
  const client = createApiClient({
    apiBaseUrl: '  https://api.example.test//api///  ',
    secureStore: makeSecureStore(),
    logger: { log: (message) => logs.push(message) },
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse(200, { ok: true });
    },
  });

  assert.deepEqual(await client.getSupportConfig(), { ok: true });
  assert.deepEqual(await client.testConnection(), { ok: true });
  assert.deepEqual(requests.map(({ url }) => url), [
    'https://api.example.test/api/support/config',
    'https://api.example.test/health',
  ]);
  assert.equal(requests[0].options.headers['Content-Type'], 'application/json');
  assert.deepEqual(logs, [
    '[CustomStudio API] GET https://api.example.test/api/support/config',
    '[CustomStudio API] HTTP 200 GET https://api.example.test/api/support/config',
    '[CustomStudio API] GET https://api.example.test/health',
    '[CustomStudio API] HTTP 200 GET https://api.example.test/health',
  ]);
});

test('network failures retry three times and distinguish offline from timeout', async () => {
  let attempts = 0;
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    networkRetryDelayMs: 0,
    sleep: async () => {},
    fetchImpl: async () => {
      attempts += 1;
      if (attempts < 4) throw new Error('network failed');
      return jsonResponse(200, { configured: true });
    },
  });

  assert.deepEqual(await client.getSupportConfig(), { configured: true });
  assert.equal(attempts, 4);

  const offlineClient = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    networkRetryDelayMs: 0,
    maxNetworkRetries: 0,
    isOnline: false,
    fetchImpl: async () => { throw new Error('offline'); },
  });
  await assert.rejects(offlineClient.getSupportConfig(), { code: 'API_NO_INTERNET' });

  const timeoutClient = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    requestTimeoutMs: 1,
    maxNetworkRetries: 0,
    logger: { log() {} },
    fetchImpl: async () => new Promise(() => {}),
  });
  await assert.rejects(timeoutClient.getSupportConfig(), { code: 'API_REQUEST_TIMEOUT' });
});

test('AI errors without a server message expose their HTTP status and code', async () => {
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    supabaseClient: {
      auth: {
        async getSession() {
          return { data: { session: { access_token: 'signed-in-access-token' } }, error: null };
        },
      },
    },
    fetchImpl: async () => jsonResponse(502, { error: { code: 'AI_PROVIDER_ERROR' } }),
  });

  await assert.rejects(client.generateAiDesign({
    module: 'card',
    task: 'generate',
    prompt: 'Hello',
  }), (error) => {
    assert.equal(error.status, 502);
    assert.equal(error.code, 'AI_PROVIDER_ERROR');
    assert.equal(error.message, 'AI request failed (HTTP 502; code AI_PROVIDER_ERROR).');
    return true;
  });
});

test('subscription requests use the Supabase Edge Function regardless of API prefixes', async () => {
  const urls = [];
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000//api//',
    secureStore: makeSecureStore(),
    logger: { info() {} },
    fetchImpl: async (url) => {
      urls.push(url);
      return jsonResponse(200, { plans: [] });
    },
  });

  await client.getSubscriptionPlans();
  assert.deepEqual(urls, [`${SUPABASE_PROJECT_URL}/functions/v1/stripe-billing/plans`]);
});

test('configured preview URL is shared by Google consent, subscription, and Stripe Checkout requests', async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_URL;
  const previousEnvironment = process.env.EXPO_PUBLIC_APP_ENV;
  const previousSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const previousSupabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  process.env.EXPO_PUBLIC_API_URL = PREVIEW_API_URL;
  process.env.EXPO_PUBLIC_APP_ENV = 'preview';
  process.env.EXPO_PUBLIC_SUPABASE_URL = SUPABASE_PROJECT_URL;
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = SUPABASE_PUBLISHABLE_KEY;
  const requests = [];
  const client = createApiClient({
    secureStore: makeSecureStore(),
    supabaseClient: {
      auth: {
        async signInWithIdToken() {
          return {
            data: {
              user: { id: 'preview-user', email: 'person@example.com' },
              session: { access_token: 'preview-session' },
            },
            error: null,
          };
        },
        async getSession() {
          return { data: { session: { access_token: 'preview-session' } }, error: null };
        },
      },
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  async single() {
                    return {
                      data: {
                        id: 'preview-user',
                        name: 'Preview User',
                        phone: '',
                        job_title: '',
                        role: 'user',
                        password_login_enabled: false,
                      },
                      error: null,
                    };
                  },
                };
              },
            };
          },
        };
      },
    },
    googleIdTokenProvider: async () => 'verified-google-token',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (url.endsWith('/api/auth/google/consent')) return { status: 204, ok: true };
      if (url.endsWith('/functions/v1/stripe-billing/me')) return jsonResponse(200, { entitlements: { plan: 'free' } });
      return jsonResponse(201, { url: 'https://checkout.stripe.com/session' });
    },
  });

  try {
    await client.googleLogin({ legalVersion: '2026-11-06.1' });
    assert.deepEqual(await client.getSubscriptionEntitlements(), { plan: 'free' });
    assert.deepEqual(await client.createCheckoutSession('monthly'), {
      url: 'https://checkout.stripe.com/session',
    });
    assert.deepEqual(requests.map(({ url, options }) => [url, options.method || 'GET']), [
      [`${PREVIEW_API_URL}/api/auth/google/consent`, 'POST'],
      [`${SUPABASE_PROJECT_URL}/functions/v1/stripe-billing/me`, 'GET'],
      [`${SUPABASE_PROJECT_URL}/functions/v1/stripe-billing/checkout`, 'POST'],
    ]);
  } finally {
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousUrl;
    if (previousEnvironment === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = previousEnvironment;
    if (previousSupabaseUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = previousSupabaseUrl;
    if (previousSupabaseKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousSupabaseKey;
  }
});

test('preview and production reject HTTP API URLs without making a request', async () => {
  const previousEnvironment = process.env.EXPO_PUBLIC_APP_ENV;
  let requests = 0;
  try {
    for (const environment of ['preview', 'production']) {
      process.env.EXPO_PUBLIC_APP_ENV = environment;
      const client = createApiClient({
        apiBaseUrl: 'http://api.example.test',
        secureStore: makeSecureStore(),
        fetchImpl: async () => {
          requests += 1;
          return jsonResponse(200, {});
        },
      });
      await assert.rejects(client.getSupportConfig(), {
        code: 'API_URL_MUST_USE_HTTPS',
      });
    }
    assert.equal(requests, 0);
  } finally {
    if (previousEnvironment === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = previousEnvironment;
  }
});

test('subscription and checkout show a clear connection error when Supabase is unreachable', async () => {
  const client = createApiClient({
    apiBaseUrl: PREVIEW_API_URL,
    secureStore: makeSecureStore(),
    networkRetryDelayMs: 0,
    maxNetworkRetries: 0,
    supabaseClient: {
      auth: {
        async getSession() {
          return { data: { session: { access_token: 'preview-session' } }, error: null };
        },
      },
    },
    fetchImpl: async () => { throw new Error('private network detail'); },
  });

  for (const request of [
    () => client.getSubscriptionEntitlements(),
    () => client.createCheckoutSession('monthly'),
  ]) {
    await assert.rejects(request(), (error) => {
      assert.equal(error.code, 'NETWORK_ERROR');
      assert.equal(error.message, 'Could not reach the subscription service. Check your internet connection.');
      assert.equal(error.message.includes('private network detail'), false);
      return true;
    });
  }
});

test('authenticated Supabase operations fail closed when no session is configured', async () => {
  let requests = 0;
  const previousUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    const client = createApiClient({
      apiBaseUrl: 'https://api.example.test',
      secureStore: makeSecureStore(),
      networkRetryDelayMs: 0,
      maxNetworkRetries: 0,
      fetchImpl: async () => {
        requests += 1;
        return jsonResponse(200, {});
      },
    });

    await assert.rejects(client.createCheckoutSession('monthly'), {
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    await assert.rejects(client.getSubscriptionEntitlements(), {
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    await assert.rejects(client.reserveDownload('download-request-123456'), {
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    assert.equal(requests, 0);
  } finally {
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});

test('authenticated API requests ask the user to log in again when no access token is available', async () => {
  let requests = 0;
  for (const session of [null, {}]) {
    const client = createApiClient({
      apiBaseUrl: 'https://api.example.test',
      secureStore: makeSecureStore(),
      logger: { info() {} },
      supabaseClient: {
        auth: {
          async getSession() {
            return { data: { session }, error: null };
          },
        },
      },
      fetchImpl: async () => {
        requests += 1;
        return jsonResponse(200, {});
      },
    });

    await assert.rejects(client.getSubscriptionEntitlements(), {
      code: 'AUTH_REQUIRED',
      message: 'Please log in again to continue.',
    });
  }
  assert.equal(requests, 0);
});

test('network failures do not expose internal backend errors', async () => {
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    networkRetryDelayMs: 0,
    maxNetworkRetries: 0,
    fetchImpl: async () => { throw new Error('internal network detail'); },
  });

  await assert.rejects(client.getSupportConfig(), (error) => {
    assert.ok(error instanceof ApiClientError);
    assert.equal(error.code, 'API_SERVER_WAKING');
    assert.equal(error.message.includes('internal network detail'), false);
    return true;
  });
});

test('non-JSON Edge Function responses report safe errors without exposing response bodies', async () => {
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    fetchImpl: async () => ({
      status: 502,
      ok: false,
      headers: { get: () => 'text/html; charset=utf-8' },
      async json() { throw new Error('private proxy response'); },
    }),
  });

  await assert.rejects(client.getSubscriptionPlans(), (error) => {
    assert.ok(error instanceof ApiClientError);
    assert.equal(error.status, 502);
    assert.equal(error.code, 'INVALID_SERVER_RESPONSE');
    assert.equal(error.message, 'The subscription service returned an invalid response.');
    assert.equal(error.message.includes('private proxy response'), false);
    return true;
  });
});

test('authentication does not fall back to the legacy API when Supabase is missing', async () => {
  let requests = 0;
  const previousUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const previousAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  try {
    const client = createApiClient({
      apiBaseUrl: 'https://api.example.test',
      secureStore: makeSecureStore(),
      fetchImpl: async () => {
        requests += 1;
        return jsonResponse(200, {});
      },
    });
    await assert.rejects(
      client.login({ email: 'person@example.com', password: 'password' }),
      { code: 'SUPABASE_NOT_CONFIGURED' },
    );
    assert.equal(requests, 0);
  } finally {
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
    if (previousAnonKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = previousAnonKey;
  }
});
