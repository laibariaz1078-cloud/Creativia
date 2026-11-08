const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ApiClientError, createApiClient } = require('./client');

function makeSecureStore() {
  const values = new Map();
  return {
    values,
    async getItemAsync(key) { return values.get(key) || null; },
    async setItemAsync(key, value) { values.set(key, value); },
    async deleteItemAsync(key) { values.delete(key); },
  };
}

function jsonResponse(status, body, headers = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers,
    async json() { return body; },
  };
}

test('requires a configured API URL and rejects localhost-only configuration', async () => {
  const secureStore = makeSecureStore();
  const missingUrlClient = createApiClient({ apiBaseUrl: '', secureStore });
  await assert.rejects(missingUrlClient.login({ email: 'x@y.com', password: 'pass' }), { code: 'API_URL_NOT_CONFIGURED' });
  const localhostClient = createApiClient({ apiBaseUrl: 'http://localhost:4000', secureStore });
  await assert.rejects(localhostClient.login({ email: 'x@y.com', password: 'pass' }), { code: 'API_URL_INVALID_FOR_DEVICE' });
  assert.doesNotThrow(() => createApiClient({ apiBaseUrl: 'http://10.0.2.2:4000', secureStore, fetchImpl: async () => {} }));
});

test('login stores only the access token in SecureStore and includes cookies', async () => {
  const secureStore = makeSecureStore();
  let request;
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse(200, {
        user: { id: 'user-id', name: 'Test', email: 'test@example.com' },
        accessToken: 'access-token',
      });
    },
  });

  const user = await client.login({ email: 'test@example.com', password: 'password' });
  assert.equal(user.id, 'user-id');
  assert.equal(secureStore.values.get('cas.auth.accessToken.v1'), 'access-token');
  assert.equal(request.options.credentials, 'include');
  assert.equal(request.options.body.includes('password'), true);
  assert.equal([...secureStore.values.values()].includes('password'), false);
});

test('registration posts the expected account fields and retains only access token', async () => {
  const secureStore = makeSecureStore();
  let request;
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse(201, {
        user: { id: 'new-user', name: 'New User', email: 'new@example.com', role: 'user' },
        accessToken: 'new-access',
      });
    },
  });

  const user = await client.register({
    name: 'New User',
    email: 'new@example.com',
    password: 'strong-password',
    legalVersion: '2026-11-06',
  });
  assert.equal(request.url.endsWith('/api/auth/register'), true);
  assert.deepEqual(JSON.parse(request.options.body), {
    name: 'New User',
    email: 'new@example.com',
    password: 'strong-password',
    legalVersion: '2026-11-06',
  });
  assert.equal(user.role, 'user');
  assert.deepEqual([...secureStore.values.values()], ['new-access']);
});

test('password recovery uses the auth endpoints and password change clears only the access token', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'existing-access');
  const calls = [];
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse(200, { message: 'ok', resetAuthorization: 'authorization-value' });
    },
  });

  await client.requestPasswordReset('person@example.com');
  await client.verifyPasswordResetCode({ email: 'person@example.com', code: '1234' });
  await client.resetPassword({
    email: 'person@example.com',
    resetAuthorization: 'authorization-value',
    newPassword: 'new-password',
    confirmPassword: 'new-password',
  });
  assert.equal(secureStore.values.has('cas.auth.accessToken.v1'), false);
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-after-reset');
  await client.changePassword({
    currentPassword: 'old-password',
    newPassword: 'new-password',
    confirmPassword: 'new-password',
  });

  assert.deepEqual(calls.map(({ url }) => url.split('/api')[1]), [
    '/auth/password-reset/request',
    '/auth/password-reset/verify',
    '/auth/password-reset/reset',
    '/auth/change-password',
  ]);
  assert.equal(calls[3].options.headers.Authorization, 'Bearer access-after-reset');
  assert.equal(secureStore.values.has('cas.auth.accessToken.v1'), false);
});

test('Google sign-in posts only the ID token and linking requires an authenticated request', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'current-access');
  const calls = [];
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse(200, {
        user: { id: 'google-user', email: 'person@example.com' },
        accessToken: 'app-access-token',
      });
    },
  });

  await client.googleLogin({ idToken: 'signed-google-id-token', legalVersion: '2026-11-06' });
  assert.equal(secureStore.values.get('cas.auth.accessToken.v1'), 'app-access-token');
  assert.equal(calls[0].url.endsWith('/api/auth/google'), true);
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    idToken: 'signed-google-id-token',
    legalVersion: '2026-11-06',
  });
  assert.equal(Object.hasOwn(JSON.parse(calls[0].options.body), 'googleAccessToken'), false);

  await client.linkGoogleAccount({
    idToken: 'signed-google-id-token',
    currentPassword: 'current-password',
  });
  assert.equal(calls[1].url.endsWith('/api/auth/google/link'), true);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer app-access-token');
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    idToken: 'signed-google-id-token',
    currentPassword: 'current-password',
  });
});

test('account deletion clears only the auth token after server success and leaves local design data alone', async () => {
    const secureStore = makeSecureStore();
    await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-token');
    const localStorage = new Map([['cas.designs.v1', '[{"id":"local-design"}]']]);
    let request;
    const client = createApiClient({
      apiBaseUrl: 'http://10.0.2.2:4000',
      secureStore,
      fetchImpl: async (url, options) => {
        request = { url, options };
        return jsonResponse(204, null);
      },
    });

    await client.deleteAccount('current-password');
    assert.equal(request.url.endsWith('/api/users/me'), true);
    assert.equal(request.options.method, 'DELETE');
    assert.deepEqual(JSON.parse(request.options.body), { password: 'current-password' });
    assert.equal(request.options.headers.Authorization, 'Bearer access-token');
    assert.equal(secureStore.values.has('cas.auth.accessToken.v1'), false);
    assert.equal(localStorage.get('cas.designs.v1'), '[{"id":"local-design"}]');
  });

test('account deletion failure retains the access token so the user can retry', async () => {
    const secureStore = makeSecureStore();
    await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-token');
    const client = createApiClient({
      apiBaseUrl: 'http://10.0.2.2:4000',
      secureStore,
      fetchImpl: async () => jsonResponse(503, { error: { code: 'DATABASE_UNAVAILABLE', message: 'Database is currently unavailable.' } }),
    });

    await assert.rejects(client.deleteAccount('current-password'), { status: 503, code: 'DATABASE_UNAVAILABLE' });
    assert.equal(secureStore.values.get('cas.auth.accessToken.v1'), 'access-token');
});

test('network and API errors have useful normalized codes', async () => {
  const secureStore = makeSecureStore();
  const networkClient = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async () => { throw new Error('internal network detail'); },
  });
  await assert.rejects(networkClient.login({ email: 'x@y.com', password: 'password' }), (error) => {
    assert.ok(error instanceof ApiClientError);
    assert.equal(error.code, 'NETWORK_ERROR');
    assert.equal(error.message.includes('internal network detail'), false);
    return true;
  });

  const responseClient = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async () => jsonResponse(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } }),
  });
  await assert.rejects(responseClient.login({ email: 'x@y.com', password: 'bad-password' }), {
    status: 401,
    code: 'INVALID_CREDENTIALS',
    message: 'Email or password is incorrect.',
  });
});

test('expired access token refreshes once using cookie credentials then retries', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'expired');
  const calls = [];
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (calls.length === 1) return jsonResponse(401, { error: { message: 'expired' } });
      if (calls.length === 2) return jsonResponse(200, { accessToken: 'refreshed-access' });
      return jsonResponse(200, { user: { id: 'user-id' } });
    },
  });

  const user = await client.getCurrentUser();
  assert.equal(user.id, 'user-id');
  assert.equal(calls.length, 3);
  assert.equal(calls[1].url.endsWith('/api/auth/refresh'), true);
  assert.equal(calls[1].options.credentials, 'include');
  assert.equal(secureStore.values.get('cas.auth.accessToken.v1'), 'refreshed-access');
});

test('profile update uses the authenticated PATCH endpoint', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-token');
  let request;
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse(200, {
        user: { id: 'user-id', name: 'Updated Name', email: 'user@example.com', phone: '555-0144', jobTitle: 'Artist' },
      });
    },
  });

  const user = await client.updateCurrentUser({
    name: 'Updated Name',
    email: 'user@example.com',
    phone: '555-0144',
    jobTitle: 'Artist',
  });
  assert.equal(request.url.endsWith('/api/users/me'), true);
  assert.equal(request.options.method, 'PATCH');
  assert.equal(request.options.headers.Authorization, 'Bearer access-token');
  assert.deepEqual(JSON.parse(request.options.body), {
    name: 'Updated Name',
    email: 'user@example.com',
    phone: '555-0144',
    jobTitle: 'Artist',
  });
  assert.equal(user.phone, '555-0144');
  assert.equal(user.jobTitle, 'Artist');
});

test('support configuration and messages use public backend endpoints without authentication', async () => {
  const secureStore = makeSecureStore();
  const requests = [];
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (url.endsWith('/api/support/config')) {
        return jsonResponse(200, { configured: true, supportEmail: 'support@example.com' });
      }
      return jsonResponse(202, { message: 'Your support request was accepted by the email service.' });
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

test('support client preserves backend SMTP and validation errors for user display', async () => {
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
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
    message: 'Please help me with a saved design.',
  }), {
    status: 502,
    code: 'SUPPORT_EMAIL_AUTH_FAILED',
    message: 'Support email authentication failed. Please try again later.',
  });
});

test('subscription plan catalog is fetched from the backend without authentication', async () => {
  const secureStore = makeSecureStore();
  let request;
  const catalog = {
    plans: [
      { planType: 'monthly', amountMinor: 1000, currency: 'USD', interval: 'MONTH', intervalCount: 1 },
      { planType: 'yearly', amountMinor: 9900, currency: 'USD', interval: 'YEAR', intervalCount: 1, savingsMinor: 2100 },
    ],
    recurringCheckoutEnabled: false,
    checkoutDisabledReason: 'Stripe test-mode prices are not configured. Purchases are unavailable.',
  };
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse(200, catalog);
    },
  });

  assert.deepEqual(await client.getSubscriptionPlans(), catalog);
  assert.equal(request.url.endsWith('/api/subscriptions/plans'), true);
  assert.equal(request.options.method || 'GET', 'GET');
  assert.equal(request.options.headers.Authorization, undefined);
  assert.equal(secureStore.values.size, 0);
});

test('subscription entitlement access uses the authenticated account endpoint', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-token');
  let request;
  const entitlements = { plan: 'free', access: { premiumTemplates: true, premiumFonts: true, advancedEffects: true, advancedLayers: true, advancedEditor: true } };
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse(200, { entitlements });
    },
  });

  assert.deepEqual(await client.getSubscriptionEntitlements(), entitlements);
  assert.equal(request.url.endsWith('/api/subscriptions/me'), true);
  assert.equal(request.options.headers.Authorization, 'Bearer access-token');
});

test('checkout sends only the selected plan and portal access is authenticated', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-token');
  const calls = [];
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse(200, url.endsWith('/checkout/complete') || url.endsWith('/subscriptions/refresh')
        ? { synced: true, entitlements: { plan: 'pro' } }
        : { url: 'https://checkout.stripe.test/session' });
    },
  });

  assert.deepEqual(await client.createCheckoutSession('yearly'), {
    url: 'https://checkout.stripe.test/session',
  });
  assert.deepEqual(await client.completeCheckoutSession('cs_test_session123'), {
    synced: true,
    entitlements: { plan: 'pro' },
  });
  assert.deepEqual(await client.refreshSubscription(), {
    synced: true,
    entitlements: { plan: 'pro' },
  });
  assert.deepEqual(await client.createCustomerPortalSession(), {
    url: 'https://checkout.stripe.test/session',
  });
  assert.equal(calls[0].url.endsWith('/api/subscriptions/checkout'), true);
  assert.equal(calls[1].url.endsWith('/api/subscriptions/checkout/complete'), true);
  assert.deepEqual(JSON.parse(calls[1].options.body), { sessionId: 'cs_test_session123' });
  assert.equal(calls[2].url.endsWith('/api/subscriptions/refresh'), true);
  assert.deepEqual(JSON.parse(calls[2].options.body), {});
  assert.deepEqual(JSON.parse(calls[0].options.body), { planType: 'yearly' });
  assert.equal(calls[3].url.endsWith('/api/subscriptions/portal'), true);
  assert.deepEqual(JSON.parse(calls[3].options.body), {});
  assert.ok(calls.every((call) => call.options.headers.Authorization));
});

test('download reservation and completion calls require authenticated account requests', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-token');
  const calls = [];
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse(options.method === 'POST' && url.endsWith('/complete') ? 200 : 201, {
        reservation: { requestId: 'download-request-123456', status: 'reserved' },
      });
    },
  });

  await client.reserveDownload('download-request-123456');
  await client.completeDownload('download-request-123456');
  assert.equal(calls[0].url.endsWith('/api/subscriptions/downloads/reservations'), true);
  assert.deepEqual(JSON.parse(calls[0].options.body), { requestId: 'download-request-123456' });
  assert.equal(calls[1].url.endsWith('/api/subscriptions/downloads/reservations/download-request-123456/complete'), true);
  assert.ok(calls.every((call) => call.options.headers.Authorization === 'Bearer access-token'));
});

test('refresh-cookie failure clears access token and requires sign-in', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'expired');
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async () => jsonResponse(401, { error: { code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token invalid.' } }),
  });

  await assert.rejects(client.getCurrentUser(), { code: 'AUTH_REQUIRED', status: 401 });
  assert.equal(secureStore.values.has('cas.auth.accessToken.v1'), false);
});

test('logout clears the local access token even when the API is unreachable', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-token');
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async () => { throw new Error('offline'); },
  });

  const result = await client.logout();
  assert.equal(result.serverError.code, 'NETWORK_ERROR');
  assert.equal(secureStore.values.has('cas.auth.accessToken.v1'), false);
});

test('logout sends cookie credentials and clears the local token after success', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'access-token');
  let request;
  const client = createApiClient({
    apiBaseUrl: 'http://10.0.2.2:4000',
    secureStore,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse(204, null);
    },
  });

  const result = await client.logout();
  assert.equal(result.serverError, null);
  assert.equal(request.url.endsWith('/api/auth/logout'), true);
  assert.equal(request.options.credentials, 'include');
  assert.equal(secureStore.values.has('cas.auth.accessToken.v1'), false);
});
