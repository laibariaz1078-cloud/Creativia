const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { createApiClient } = require('./client');
const authScreen = readFileSync(path.join(__dirname, '../screens/AuthScreen.js'), 'utf8');

process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://project.example.test';
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-publishable-key';

const PROFILE = {
  id: 'supabase-user-id',
  name: 'Test Account',
  phone: '',
  job_title: '',
  role: 'user',
  password_login_enabled: true,
};
const USER = {
  id: PROFILE.id,
  email: 'test@example.com',
  identities: [{ id: 'identity-id' }],
};

function makeSecureStore() {
  const values = new Map();
  return {
    values,
    async getItemAsync(key) { return values.get(key) || null; },
    async setItemAsync(key, value) { values.set(key, value); },
    async deleteItemAsync(key) { values.delete(key); },
  };
}

function makeSupabaseClient(overrides = {}) {
  const calls = [];
  const defaultAuth = {
    async signUp(input) {
      calls.push(['signUp', input]);
      return { data: { user: USER, session: { access_token: 'session' } }, error: null };
    },
    async signInWithPassword(input) {
      calls.push(['signInWithPassword', input]);
      return { data: { user: USER, session: { access_token: 'session' } }, error: null };
    },
    async signInWithIdToken(input) {
      calls.push(['signInWithIdToken', input]);
      return { data: { user: USER, session: { access_token: 'google-session' } }, error: null };
    },
    async getUser() { return { data: { user: USER }, error: null }; },
    async getSession() { return { data: { session: { access_token: 'session' } }, error: null }; },
    async signOut(options) {
      calls.push(['signOut', options]);
      return { error: null };
    },
    async resetPasswordForEmail(email, options) {
      calls.push(['resetPasswordForEmail', email, options]);
      return { error: null };
    },
    async verifyOtp(input) {
      calls.push(['verifyOtp', input]);
      return { data: { user: USER, session: { access_token: 'recovery-session' } }, error: null };
    },
    async updateUser(input) {
      calls.push(['updateUser', input]);
      return { data: { user: USER }, error: null };
    },
    async exchangeCodeForSession(code) {
      calls.push(['exchangeCodeForSession', code]);
      return { data: { user: USER, session: { access_token: 'callback-session' } }, error: null };
    },
    async setSession(input) {
      calls.push(['setSession', input]);
      return { data: { user: USER, session: { access_token: 'callback-session' } }, error: null };
    },
  };
  const supabase = {
    calls,
    auth: { ...defaultAuth, ...overrides.auth },
    from(table) {
      calls.push(['from', table]);
      return {
        select(columns) {
          calls.push(['select', columns]);
          return {
            eq(column, value) {
              calls.push(['eq', column, value]);
              return {
                async single() { return { data: PROFILE, error: null }; },
              };
            },
          };
        },
        update(values) {
          calls.push(['update', values]);
          return {
            eq(column, value) {
              calls.push(['updateEq', column, value]);
              return {
                select(columns) {
                  calls.push(['updateSelect', columns]);
                  return {
                    async single() { return { data: { id: value }, error: null }; },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
  return supabase;
}

function makeClient(options = {}) {
  return createApiClient({
    secureStore: makeSecureStore(),
    supabaseClient: makeSupabaseClient(),
    apiBaseUrl: 'https://api.example.test',
    fetchImpl: async () => ({ status: 204, ok: true }),
    ...options,
  });
}

test('signup uses Supabase with the accepted legal metadata and callback URL', async () => {
  const supabase = makeSupabaseClient({
    auth: {
      async signUp(input) {
        supabase.calls.push(['signUp', input]);
        return { data: { user: USER, session: null }, error: null };
      },
    },
  });
  const client = createApiClient({ secureStore: makeSecureStore(), supabaseClient: supabase });

  await assert.rejects(
    client.register({
      name: PROFILE.name,
      email: USER.email,
      password: 'a-strong-password',
      legalVersion: '2026-11-06.1',
    }),
    { code: 'EMAIL_CONFIRMATION_REQUIRED' },
  );
  const signup = supabase.calls.find(([name]) => name === 'signUp')[1];
  assert.deepEqual(signup.options.data, { name: PROFILE.name, legal_version: '2026-11-06.1' });
  assert.equal(new URL(signup.options.emailRedirectTo).searchParams.get('flow'), 'signup');
});

test('signup rejects duplicate email and invalid or fabricated consent before calling Supabase', async () => {
  const duplicateClient = createApiClient({
    secureStore: makeSecureStore(),
    supabaseClient: makeSupabaseClient({
      auth: {
        async signUp() { return { data: { user: { ...USER, identities: [] }, session: null }, error: null }; },
      },
    }),
  });
  await assert.rejects(
    duplicateClient.register({ name: PROFILE.name, email: USER.email, password: 'password', legalVersion: '2026-11-06.1' }),
    { code: 'ACCOUNT_ALREADY_EXISTS' },
  );

  const supabase = makeSupabaseClient();
  const client = createApiClient({ secureStore: makeSecureStore(), supabaseClient: supabase });
  await assert.rejects(
    client.register({ name: PROFILE.name, email: USER.email, password: 'password', legalVersion: 'not-accepted' }),
    { code: 'LEGAL_CONSENT_REQUIRED' },
  );
  assert.equal(supabase.calls.length, 0);
});

test('new Google users sign in through Supabase and load the auth-linked profile', async () => {
  const supabase = makeSupabaseClient({
    auth: {
      async signInWithIdToken(input) {
        supabase.calls.push(['signInWithIdToken', input]);
        return {
          data: {
            user: {
              ...USER,
              identities: [{ id: 'google-identity-id', provider: 'google' }],
            },
            session: { access_token: 'google-session' },
          },
          error: null,
        };
      },
    },
  });
  const secureStore = makeSecureStore();
  const client = createApiClient({
    secureStore,
    supabaseClient: supabase,
    apiBaseUrl: 'https://api.example.test',
    fetchImpl: async () => ({ status: 204, ok: true }),
    googleIdTokenProvider: async () => 'verified-google-id-token',
  });

  const account = await client.googleLogin({ legalVersion: '2026-11-06.1' });
  assert.equal(account.id, USER.id);
  assert.equal(account.email, USER.email);
  assert.equal(account.name, PROFILE.name);
  assert.equal(account.phone, PROFILE.phone);
  assert.equal(account.jobTitle, PROFILE.job_title);
  assert.deepEqual(supabase.calls.find(([name]) => name === 'signInWithIdToken'), [
    'signInWithIdToken',
    { provider: 'google', token: 'verified-google-id-token' },
  ]);
  assert.deepEqual(supabase.calls.find(([name]) => name === 'eq'), ['eq', 'id', USER.id]);
  assert.equal(supabase.calls.some(([name]) => name === 'signUp' || name === 'update'), false);
  assert.equal(await client.hasAccessToken(), true);
  assert.equal(secureStore.values.size, 0);
});

test('Google signup stops before Supabase when the trusted consent check fails', async () => {
  const supabase = makeSupabaseClient();
  const client = makeClient({
    supabaseClient: supabase,
    googleIdTokenProvider: async () => 'verified-google-id-token',
    fetchImpl: async () => ({
      status: 400,
      ok: false,
      async json() {
        return { error: { code: 'LEGAL_CONSENT_REQUIRED', message: 'Accept the current legal terms.' } };
      },
    }),
  });

  await assert.rejects(client.googleLogin({ legalVersion: '2026-11-06.1' }), {
    code: 'LEGAL_CONSENT_REQUIRED',
  });
  assert.equal(supabase.calls.some(([name]) => name === 'signInWithIdToken'), false);
});

test('existing Supabase accounts use provider identity linking without replacing profile fields', async () => {
  const supabase = makeSupabaseClient({
    auth: {
      async signInWithIdToken(input) {
        supabase.calls.push(['signInWithIdToken', input]);
        return {
          data: {
            user: {
              ...USER,
              identities: [
                { id: 'email-identity-id', provider: 'email' },
                { id: 'google-identity-id', provider: 'google' },
              ],
            },
            session: { access_token: 'linked-google-session' },
          },
          error: null,
        };
      },
    },
  });
  const backendRequests = [];
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore: makeSecureStore(),
    supabaseClient: supabase,
    googleIdTokenProvider: async () => 'verified-google-id-token',
    fetchImpl: async (url, options) => {
      backendRequests.push({ url, options });
      return { status: 204, ok: true };
    },
  });

  const account = await client.googleLogin({ legalVersion: '2026-11-06.1' });
  assert.equal(account.id, USER.id);
  assert.equal(account.phone, PROFILE.phone);
  assert.equal(account.jobTitle, PROFILE.job_title);
  assert.equal(supabase.calls.some(([name]) => name === 'signUp' || name === 'update'), false);
  assert.equal(supabase.calls.some(([name, table]) => name === 'from' && table !== 'profiles'), false);
  assert.equal(backendRequests.length, 1);
  assert.equal(backendRequests[0].url, 'https://api.example.test/api/auth/google/consent');
  assert.deepEqual(JSON.parse(backendRequests[0].options.body), {
    idToken: 'verified-google-id-token',
    legalVersion: '2026-11-06.1',
  });
});

test('Google sign-in cancellation does not call Supabase or become an error', async () => {
  const supabase = makeSupabaseClient();
  const client = createApiClient({
    secureStore: makeSecureStore(),
    supabaseClient: supabase,
    googleIdTokenProvider: async () => null,
  });

  assert.deepEqual(await client.googleLogin({ legalVersion: '2026-11-06.1' }), { cancelled: true });
  assert.equal(supabase.calls.some(([name]) => name === 'signInWithIdToken'), false);
});

test('Google sign-in requires current legal consent before opening the provider flow', async () => {
  let tokenRequests = 0;
  const client = makeClient({
    googleIdTokenProvider: async () => {
      tokenRequests += 1;
      return 'verified-google-id-token';
    },
  });

  await assert.rejects(client.googleLogin({ legalVersion: 'outdated' }), { code: 'LEGAL_CONSENT_REQUIRED' });
  await assert.rejects(client.googleLogin(), { code: 'LEGAL_CONSENT_REQUIRED' });
  assert.equal(tokenRequests, 0);
});

test('authentication screen exposes Google sign-in only after its consent gate', () => {
  assert.match(authScreen, /accessibilityLabel="Continue with Google"/);
  assert.match(authScreen, /Continue with Google/);
  assert.match(authScreen, /if \(!legalAccepted\)/);
  assert.match(authScreen, /authApi\.googleLogin\(\{ legalVersion: LEGAL_VERSION \}\)/);
});

test('Google sign-in reports provider network failures and invalid ID tokens', async () => {
  for (const [error, expectedCode] of [
    [{ name: 'AuthRetryableFetchError', message: 'fetch failed' }, 'NETWORK_ERROR'],
    [{ code: 'invalid_id_token', message: 'Invalid ID token' }, 'GOOGLE_TOKEN_INVALID'],
    [{ code: 'provider_disabled', message: 'Provider disabled' }, 'GOOGLE_AUTH_NOT_CONFIGURED'],
  ]) {
    const client = makeClient({
      googleIdTokenProvider: async () => 'google-id-token',
      supabaseClient: makeSupabaseClient({
        auth: {
          async signInWithIdToken() {
            return { data: { user: null, session: null }, error };
          },
        },
      }),
    });
    await assert.rejects(client.googleLogin({ legalVersion: '2026-11-06.1' }), { code: expectedCode });
  }
});

test('authenticated backend requests carry the current Supabase access token', async () => {
  const supabase = makeSupabaseClient();
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'legacy-token');
  const backendRequests = [];
  const client = createApiClient({
    apiBaseUrl: 'https://api.example.test',
    secureStore,
    supabaseClient: supabase,
    fetchImpl: async (url, options) => {
      backendRequests.push({ url, options });
      return {
        status: 200,
        ok: true,
        async json() { return { entitlements: { plan: 'free' } }; },
      };
    },
  });

  const user = await client.login({ email: USER.email, password: 'password-value' });
  assert.equal(user.id, USER.id);
  assert.equal(user.email, USER.email);
  assert.equal(user.authProvider, 'supabase');
  assert.deepEqual(supabase.calls.find(([name]) => name === 'eq'), ['eq', 'id', USER.id]);
  assert.equal(secureStore.values.has('cas.auth.accessToken.v1'), false);
  assert.equal(await client.hasAccessToken(), true);
  assert.equal(await client.hasLegacyAccessToken(), false);
  await client.refreshSubscription();
  assert.deepEqual(await client.getSubscriptionEntitlements(), { plan: 'free' });
  assert.deepEqual(backendRequests.map(({ url, options }) => [options.method || 'GET', new URL(url).pathname]), [
    ['POST', '/functions/v1/stripe-billing/refresh'],
    ['GET', '/functions/v1/stripe-billing/me'],
  ]);
  assert.equal(backendRequests.every(({ options }) => options.headers.Authorization.startsWith('Bearer ')), true);
});

test('logout clears the local Supabase session and old legacy credentials', async () => {
  const secureStore = makeSecureStore();
  await secureStore.setItemAsync('cas.auth.accessToken.v1', 'legacy-token');
  await secureStore.setItemAsync('cas.auth.provider.v1', 'legacy');
  const supabase = makeSupabaseClient();
  const client = createApiClient({ secureStore, supabaseClient: supabase });

  const result = await client.logout();
  assert.deepEqual(result, { serverError: null });
  assert.deepEqual(supabase.calls.find(([name]) => name === 'signOut'), [
    'signOut',
    { scope: 'local' },
  ]);
  assert.equal(secureStore.values.size, 0);
});

test('login reports unverified email, invalid credentials, and network failures', async () => {
  for (const [error, expectedCode] of [
    [{ code: 'email_not_confirmed', message: 'Email not confirmed' }, 'EMAIL_NOT_CONFIRMED'],
    [{ code: 'invalid_credentials', message: 'Invalid login credentials' }, 'INVALID_CREDENTIALS'],
    [{ name: 'AuthRetryableFetchError', message: 'fetch failed' }, 'NETWORK_ERROR'],
  ]) {
    const client = createApiClient({
      secureStore: makeSecureStore(),
      supabaseClient: makeSupabaseClient({
        auth: {
          async signInWithPassword() { return { data: { user: null, session: null }, error }; },
        },
      }),
    });
    await assert.rejects(client.login({ email: USER.email, password: 'wrong-password' }), { code: expectedCode });
  }
});

test('expired Supabase sessions require the user to sign in again', async () => {
  const client = createApiClient({
    secureStore: makeSecureStore(),
    supabaseClient: makeSupabaseClient({
      auth: {
        async getUser() {
          return {
            data: { user: null },
            error: { name: 'AuthSessionMissingError', message: 'Auth session missing!' },
          };
        },
      },
    }),
  });
  await assert.rejects(client.getCurrentUser(), { code: 'AUTH_REQUIRED', status: 401 });
});

test('profile updates are scoped to auth.uid and cannot change the auth email', async () => {
  const supabase = makeSupabaseClient();
  const client = createApiClient({ secureStore: makeSecureStore(), supabaseClient: supabase });
  await client.updateCurrentUser({
    name: 'Updated Name',
    email: USER.email,
    phone: '555-0100',
    jobTitle: 'Designer',
  });
  assert.deepEqual(supabase.calls.find(([name]) => name === 'update')[1], {
    name: 'Updated Name',
    phone: '555-0100',
    job_title: 'Designer',
  });
  assert.deepEqual(supabase.calls.find(([name]) => name === 'updateEq'), ['updateEq', 'id', USER.id]);

  await assert.rejects(
    client.updateCurrentUser({ name: PROFILE.name, email: 'other@example.com', phone: '', jobTitle: '' }),
    { code: 'EMAIL_CHANGE_REQUIRES_VERIFICATION' },
  );
});

test('password recovery, code verification, reset, and password change use Supabase Auth', async () => {
  const supabase = makeSupabaseClient();
  const client = createApiClient({ secureStore: makeSecureStore(), supabaseClient: supabase });

  await client.requestPasswordReset(USER.email);
  const recovery = supabase.calls.find(([name]) => name === 'resetPasswordForEmail');
  assert.equal(recovery[1], USER.email);
  assert.equal(new URL(recovery[2].redirectTo).searchParams.get('flow'), 'recovery');

  await client.verifyPasswordResetCode({ email: USER.email, code: '123456' });
  assert.deepEqual(supabase.calls.find(([name]) => name === 'verifyOtp')[1], {
    email: USER.email,
    token: '123456',
    type: 'recovery',
  });
  await client.resetPassword({ newPassword: 'a-new-strong-password' });
  assert.deepEqual(supabase.calls.find(([name]) => name === 'updateUser')[1], {
    password: 'a-new-strong-password',
  });
  assert.deepEqual(supabase.calls.find(([name]) => name === 'signOut')[1], { scope: 'local' });

  await client.changePassword({
    currentPassword: 'current-password',
    newPassword: 'another-strong-password',
    confirmPassword: 'another-strong-password',
  });
  assert.equal(supabase.calls.filter(([name]) => name === 'signInWithPassword').length, 1);
  assert.deepEqual(supabase.calls.at(-1), ['updateUser', { password: 'another-strong-password' }]);
});

test('callback link exchanges a Supabase code for a session and identifies recovery flow', async () => {
  const supabase = makeSupabaseClient();
  const client = createApiClient({ secureStore: makeSecureStore(), supabaseClient: supabase });
  const result = await client.handleAuthCallback('customstudio://auth/callback?flow=recovery&code=pkce-code');
  assert.deepEqual(result, { flow: 'recovery' });
  assert.deepEqual(supabase.calls.find(([name]) => name === 'exchangeCodeForSession'), [
    'exchangeCodeForSession',
    'pkce-code',
  ]);
});

test('invalid authentication callbacks are rejected without creating a session', async () => {
  const supabase = makeSupabaseClient();
  const client = createApiClient({ secureStore: makeSecureStore(), supabaseClient: supabase });

  await assert.rejects(
    client.handleAuthCallback('https://untrusted.example/auth/callback?code=not-a-code'),
    { code: 'AUTH_CALLBACK_INVALID' },
  );
  assert.equal(supabase.calls.some(([name]) => name === 'exchangeCodeForSession'), false);
});

test('Google profile migration requires a short-lived server consent receipt and leaves existing profiles untouched', () => {
  const projectRoot = path.resolve(__dirname, '../..');
  const migration = readFileSync(path.join(projectRoot, 'supabase/migrations/20261110020000_require_verified_google_consent.sql'), 'utf8');

  assert.match(migration, /auth_provider = 'google'/);
  assert.match(migration, /new\.raw_user_meta_data ->> 'full_name'/);
  assert.match(migration, /profile_name := coalesce\(profile_name, 'Google User'\)/);
  assert.match(migration, /grant execute on function public\.record_google_signup_consent\(text, text\) to service_role/);
  assert.match(migration, /auth\.role\(\) is distinct from 'service_role'/);
  assert.match(migration, /consent\.google_subject = new\.raw_user_meta_data ->> 'sub'/);
  assert.match(migration, /consent\.expires_at > pg_catalog\.now\(\)/);
  assert.match(migration, /delete from public\.google_signup_consents/);
  assert.match(migration, /if not found then\s+raise exception 'Current legal consent is required\.'/);
  assert.doesNotMatch(migration, /consent_version := '2026-11-06\.1'/);
  assert.match(migration, /auth_provider <> 'google'/);
  assert.match(migration, /if consent_version is distinct from '2026-11-06\.1' then/);
  assert.match(migration, /insert into public\.profiles/);
  assert.doesNotMatch(migration, /update public\.profiles/i);
});

test('Google profile migration atomically consumes a verified subject receipt so it cannot be reused', () => {
  const projectRoot = path.resolve(__dirname, '../..');
  const migration = readFileSync(path.join(projectRoot, 'supabase/migrations/20261110030000_enforce_verified_google_subject.sql'), 'utf8');

  assert.match(migration, /verified_google_subject := nullif\(\s*btrim\(coalesce\(new\.raw_user_meta_data ->> 'sub', ''\)\),\s*''\s*\)/s);
  assert.match(migration, /if verified_google_subject is null or char_length\(verified_google_subject\) > 255 then/);
  assert.match(migration, /delete from public\.google_signup_consents as consent\s+where consent\.google_subject = verified_google_subject\s+and consent\.legal_consent_version = '2026-11-06\.1'\s+and consent\.expires_at > pg_catalog\.now\(\)\s+returning consent\.legal_consent_version, consent\.accepted_at\s+into consent_version, consent_accepted_at;/s);
  assert.match(migration, /if not found then\s+raise exception 'Current legal consent is required\.'/s);
  assert.match(migration, /raise exception 'Current legal consent is required\.';/);
  assert.doesNotMatch(migration, /select[\s\S]*?from public\.google_signup_consents/i);
});

test('Supabase account deletion remains explicitly unavailable', async () => {
  let legacyRequests = 0;
  const client = createApiClient({
    secureStore: makeSecureStore(),
    supabaseClient: makeSupabaseClient(),
    fetchImpl: async () => { legacyRequests += 1; throw new Error('Unexpected legacy request.'); },
  });
  await assert.rejects(client.linkGoogleAccount({}), { code: 'GOOGLE_AUTH_NOT_CONFIGURED' });
  await assert.rejects(client.deleteAccount(), { code: 'SUPABASE_ACCOUNT_DELETION_NOT_CONFIGURED' });
  assert.equal(legacyRequests, 0);
});

test('missing Supabase configuration fails clearly instead of using the Node API', async () => {
  const previousUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const previousAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  try {
    await assert.rejects(
      makeClient({ supabaseClient: undefined }).login({ email: USER.email, password: 'password-value' }),
      { code: 'SUPABASE_NOT_CONFIGURED' },
    );
  } finally {
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
    if (previousAnonKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = previousAnonKey;
  }
});
