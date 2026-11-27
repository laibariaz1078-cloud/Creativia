const LEGACY_ACCESS_TOKEN_KEY = 'cas.auth.accessToken.v1';
const LEGACY_AUTH_PROVIDER_KEY = 'cas.auth.provider.v1';
const AUTH_CALLBACK_URL = 'customstudio://auth/callback';
const { LEGAL_VERSION } = require('../config/legalConfig.cjs');
const { getAuthStorage } = require('./authStorage.cjs');

class ApiClientError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', details } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function normalizeBaseUrl(value, platform) {
  let url = typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
  if (!/^https?:\/\/[^/\s]+(?:\/.*)?$/i.test(url)) {
    throw new ApiClientError(
      'API URL is not configured. Set EXPO_PUBLIC_API_URL and restart Expo.',
      { code: 'API_URL_NOT_CONFIGURED' },
    );
  }
  const authority = url.match(/^https?:\/\/([^/?#]+)/i)?.[1] || '';
  if (authority.includes('@')) {
    throw new ApiClientError('API URL must not include credentials.', { code: 'API_URL_INVALID' });
  }
  if (platform !== 'web' && /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(url)) {
    throw new ApiClientError(
      'Do not use localhost for a physical device. Set EXPO_PUBLIC_API_URL to the computer address reachable by the device.',
      { code: 'API_URL_INVALID_FOR_DEVICE' },
    );
  }
  const deploymentEnvironment = process.env.EXPO_PUBLIC_APP_ENV;
  const requiresHttps = process.env.NODE_ENV === 'production'
    || deploymentEnvironment === 'preview'
    || deploymentEnvironment === 'production';
  if (requiresHttps && !/^https:\/\//i.test(url)) {
    throw new ApiClientError('Preview and production API URLs must use HTTPS. Configure EXPO_PUBLIC_API_URL for this EAS environment.', {
      code: 'API_URL_MUST_USE_HTTPS',
    });
  }
  url = url.replace(/(?:\/api)+$/i, '').replace(/\/+$/, '');
  const baseAuthority = url.match(/^https?:\/\/[^/]+/i)?.[0] || '';
  const path = url.slice(baseAuthority.length).replace(/\/{2,}/g, '/');
  return `${baseAuthority}${path}`;
}

function buildRequestUrl(baseUrl, path) {
  const route = String(path)
    .replace(/\/{2,}/g, '/')
    .replace(/^\/+/, '')
    .replace(/^(?:api\/)+/i, '');
  return `${baseUrl}/api/${route}`;
}

function getAuthCallbackUrl(flow) {
  const callback = new URL(AUTH_CALLBACK_URL);
  callback.searchParams.set('flow', flow);
  return callback.toString();
}

function createApiClient({
  fetchImpl = global.fetch,
  secureStore,
  platform,
  webStorage,
  apiBaseUrl = process.env.EXPO_PUBLIC_API_URL,
  supabaseClient: injectedSupabaseClient,
  logger = console,
  googleIdTokenProvider = () => require('../auth/googleSignIn').getGoogleIdToken(),
} = {}) {
  const runtimePlatform = platform || (typeof document !== 'undefined' ? 'web' : 'native');
  const secure = getAuthStorage({ secureStore, platform: runtimePlatform, webStorage });
  let supabaseClient = injectedSupabaseClient;

  function getSupabase() {
    if (supabaseClient !== undefined) return supabaseClient;
    if (!process.env.EXPO_PUBLIC_SUPABASE_URL
        || !(process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY)) {
      throw new ApiClientError('Supabase is not configured in this build. Add the project URL and public client key.', {
        code: 'SUPABASE_NOT_CONFIGURED',
      });
    }
    supabaseClient = require('./supabaseClient').getSupabaseClient();
    if (!supabaseClient) {
      throw new ApiClientError('Supabase is not configured in this build. Add the project URL and public client key.', {
        code: 'SUPABASE_NOT_CONFIGURED',
      });
    }
    return supabaseClient;
  }

  function fromSupabaseError(error) {
    const rawCode = typeof error?.code === 'string' ? error.code : '';
    const message = typeof error?.message === 'string' ? error.message : 'Supabase request failed.';
    if (/already registered|user already exists|email.*already/i.test(message)) {
      return new ApiClientError('An account already exists for this email. Sign in or reset its password.', {
        status: 409,
        code: 'ACCOUNT_ALREADY_EXISTS',
      });
    }
    if (rawCode === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
      return new ApiClientError('Confirm your email before signing in.', {
        status: 401,
        code: 'EMAIL_NOT_CONFIRMED',
      });
    }
    if (rawCode === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
      return new ApiClientError('Email or password is incorrect.', {
        status: 401,
        code: 'INVALID_CREDENTIALS',
      });
    }
    if (rawCode === 'session_not_found' || rawCode === 'refresh_token_not_found'
        || error?.name === 'AuthSessionMissingError' || /auth session missing/i.test(message)) {
      return new ApiClientError('Your sign-in has expired. Please sign in again.', {
        status: 401,
        code: 'AUTH_REQUIRED',
      });
    }
    if (rawCode === 'identity_already_exists' || rawCode === 'email_exists'
        || rawCode === 'user_already_exists') {
      return new ApiClientError(
        'This Google identity is already linked to another account. Sign in with the account it is linked to.',
        { status: 409, code: 'GOOGLE_ACCOUNT_ALREADY_LINKED' },
      );
    }
    if (rawCode === 'provider_disabled' || rawCode === 'unsupported_provider') {
      return new ApiClientError('Google sign-in is not enabled for this Supabase project.', {
        status: 503,
        code: 'GOOGLE_AUTH_NOT_CONFIGURED',
      });
    }
    if (rawCode === 'invalid_id_token' || rawCode === 'bad_jwt') {
      return new ApiClientError('Google could not verify this sign-in. Please try again.', {
        status: 401,
        code: 'GOOGLE_TOKEN_INVALID',
      });
    }
    if (error?.name === 'AuthRetryableFetchError'
        || error instanceof TypeError
        || /network|fetch failed|timed? out|connection/i.test(message)) {
      return new ApiClientError('Could not reach Supabase. Check your connection and try again.', {
        status: 0,
        code: 'NETWORK_ERROR',
      });
    }
    return new ApiClientError(message, {
      status: Number.isInteger(error?.status) ? error.status : 0,
      code: rawCode || 'SUPABASE_REQUEST_FAILED',
    });
  }

  async function clearLegacyAuthState() {
    await secure.deleteItemAsync(LEGACY_ACCESS_TOKEN_KEY);
    await secure.deleteItemAsync(LEGACY_AUTH_PROVIDER_KEY);
  }

  async function getSupabaseProfile(client, user) {
    const { data, error } = await client
      .from('profiles')
      .select('id, name, phone, job_title, role, password_login_enabled')
      .eq('id', user.id)
      .single();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new ApiClientError('Your account profile is missing. Contact support; no profile was created automatically.', {
          status: 503,
          code: 'SUPABASE_PROFILE_MISSING',
        });
      }
      throw fromSupabaseError(error);
    }
    return {
      id: user.id,
      name: data.name,
      email: user.email || '',
      phone: data.phone,
      jobTitle: data.job_title,
      role: data.role,
      passwordLoginEnabled: data.password_login_enabled,
      authProvider: 'supabase',
    };
  }

  async function getSupabaseUser(client) {
    const { data, error } = await client.auth.getUser();
    if (error) throw fromSupabaseError(error);
    if (!data.user) {
      throw new ApiClientError('Please sign in to access your account.', {
        status: 401,
        code: 'AUTH_REQUIRED',
      });
    }
    return data.user;
  }

  async function send(path, { method = 'GET', body, accessToken } = {}) {
    const baseUrl = normalizeBaseUrl(apiBaseUrl, runtimePlatform);
    const requestUrl = buildRequestUrl(baseUrl, path);
    logger.info(`[CustomStudio API] ${method} ${requestUrl}`);
    let response;
    try {
      response = await fetchImpl(requestUrl, {
        method,
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (_error) {
      throw new ApiClientError(
        'Could not reach the CustomApp API server. Check EXPO_PUBLIC_API_URL, the server status, and browser CORS settings.',
        { code: 'API_SERVER_UNREACHABLE' },
      );
    }
    logger.info(`[CustomStudio API] HTTP ${response.status} ${method} ${requestUrl}`);

    if (response.status === 204) return null;
    let data;
    try {
      data = await response.json();
    } catch (_error) {
      const rawContentType = response.headers?.get?.('content-type');
      const contentType = typeof rawContentType === 'string'
        ? rawContentType.split(';', 1)[0].trim().slice(0, 80)
        : 'unknown content type';
      throw new ApiClientError(
        `The account service returned a non-JSON response for ${method} ${path} (HTTP ${response.status}, ${contentType}). Verify EXPO_PUBLIC_API_URL points to the CustomStudio API server, then restart the app.`,
        {
          status: response.status,
          code: 'INVALID_SERVER_RESPONSE',
        },
      );
    }

    if (!response.ok) {
      const error = data?.error || {};
      const code = typeof error.code === 'string' && error.code.trim()
        ? error.code
        : 'REQUEST_FAILED';
      const isAiRequest = String(path).replace(/^\/+/, '').startsWith('ai/');
      const fallbackMessage = isAiRequest
        ? `AI request failed (HTTP ${response.status}; code ${code}).`
        : 'The account request failed.';
      const message = typeof error.message === 'string' && error.message.trim()
        ? error.message
        : fallbackMessage;
      throw new ApiClientError(message, {
        status: response.status,
        code,
        details: error.details,
      });
    }
    return data;
  }

  async function billingFunctionRequest(route, { method = 'GET', body, authenticated = true } = {}) {
    const projectUrl = typeof process.env.EXPO_PUBLIC_SUPABASE_URL === 'string'
      ? process.env.EXPO_PUBLIC_SUPABASE_URL.trim().replace(/\/+$/, '')
      : '';
    const publicKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

    if (!/^https:\/\/[^/\s]+$/i.test(projectUrl) || !publicKey) {
      throw new ApiClientError('Supabase is not configured in this build.', {
        code: 'SUPABASE_NOT_CONFIGURED',
      });
    }

    let accessToken;

    if (authenticated) {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.getSession();

      if (error) throw fromSupabaseError(error);

      accessToken = data.session?.access_token;

      if (!accessToken) {
        throw new ApiClientError('Please log in again to continue.', {
          status: 401,
          code: 'AUTH_REQUIRED',
        });
      }
    }

    const requestUrl = `${projectUrl}/functions/v1/stripe-billing/${String(route).replace(/^\/+/, '')}`;

    logger.info(`[CustomStudio Billing] ${method} ${requestUrl}`);

    let response;

    try {
      response = await fetchImpl(requestUrl, {
        method,
        headers: {
          Accept: 'application/json',
          apikey: publicKey,
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (_error) {
      throw new ApiClientError('Could not reach the subscription service. Check your internet connection.', {
        code: 'NETWORK_ERROR',
      });
    }

    logger.info(`[CustomStudio Billing] HTTP ${response.status} ${method}`);

    if (response.status === 204) return null;

    let data;

    try {
      data = await response.json();
    } catch (_error) {
      throw new ApiClientError('The subscription service returned an invalid response.', {
        status: response.status,
        code: 'INVALID_SERVER_RESPONSE',
      });
    }

    if (!response.ok) {
      const error = data?.error || {};
      throw new ApiClientError(error.message || 'The subscription request failed.', {
        status: response.status,
        code: error.code || 'REQUEST_FAILED',
        details: error.details,
      });
    }

    return data;
  }
  async function authenticatedRequest(path, { method = 'GET', body } = {}) {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw fromSupabaseError(error);
    if (!data.session?.access_token) {
      throw new ApiClientError('Please log in again to continue.', {
        status: 401,
        code: 'AUTH_REQUIRED',
      });
    }
    return send(path, {
      method,
      body,
      accessToken: data.session.access_token,
    });
  }

  async function handleAuthCallback(url) {
    const supabase = getSupabase();
    let callback;
    try {
      callback = new URL(url);
    } catch (_error) {
      throw new ApiClientError('The Supabase link is invalid or expired. Request a new email and try again.', {
        code: 'AUTH_CALLBACK_INVALID',
      });
    }

    if (callback.protocol !== 'customstudio:' || callback.hostname !== 'auth' || callback.pathname !== '/callback') {
      throw new ApiClientError('The Supabase link is not a valid CustomStudio authentication link.', {
        code: 'AUTH_CALLBACK_INVALID',
      });
    }

    const errorDescription = callback.searchParams.get('error_description');
    if (errorDescription) {
      throw new ApiClientError(errorDescription.replace(/\+/g, ' '), {
        code: callback.searchParams.get('error') || 'AUTH_CALLBACK_FAILED',
      });
    }

    const code = callback.searchParams.get('code');
    let result;
    if (code) {
      result = await supabase.auth.exchangeCodeForSession(code);
    } else {
      const tokenHash = callback.searchParams.get('token_hash');
      const type = callback.searchParams.get('type');
      if (tokenHash && (type === 'signup' || type === 'recovery')) {
        result = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      } else {
        const fragment = new URLSearchParams(callback.hash.replace(/^#/, ''));
        const accessToken = fragment.get('access_token');
        const refreshToken = fragment.get('refresh_token');
        if (!accessToken || !refreshToken) {
          throw new ApiClientError('The Supabase link is invalid or expired. Request a new email and try again.', {
            code: 'AUTH_CALLBACK_INVALID',
          });
        }
        result = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
      }
    }

    if (result.error) throw fromSupabaseError(result.error);
    if (!result.data?.session || !result.data?.user) {
      throw new ApiClientError('Supabase did not return a verified session. Request a new email and try again.', {
        code: 'AUTH_CALLBACK_NO_SESSION',
      });
    }
    await clearLegacyAuthState();
    return {
      flow: callback.searchParams.get('flow')
        || (callback.searchParams.get('type') === 'recovery' ? 'recovery' : 'signup'),
    };
  }

  return {
    async register({ name, email, password, legalVersion }) {
      const cleanName = typeof name === 'string' ? name.trim() : '';
      if (cleanName.length < 2 || cleanName.length > 80) {
        throw new ApiClientError('Enter your name using 2 to 80 characters.', { code: 'INVALID_NAME' });
      }
      if (legalVersion !== LEGAL_VERSION) {
        throw new ApiClientError('Review and accept the current Privacy Policy and Terms before creating an account.', {
          code: 'LEGAL_CONSENT_REQUIRED',
        });
      }

      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name: cleanName, legal_version: LEGAL_VERSION },
          emailRedirectTo: getAuthCallbackUrl('signup'),
        },
      });
      if (error) throw fromSupabaseError(error);
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new ApiClientError('An account already exists for this email. Sign in or reset its password.', {
          status: 409,
          code: 'ACCOUNT_ALREADY_EXISTS',
        });
      }
      if (!data.user) {
        throw new ApiClientError('Supabase did not return an account. Please try again.', {
          code: 'INVALID_SERVER_RESPONSE',
        });
      }
      if (!data.session) {
        await clearLegacyAuthState();
        throw new ApiClientError('Check your email and open the verification link to finish creating your account.', {
          status: 202,
          code: 'EMAIL_CONFIRMATION_REQUIRED',
        });
      }
      await clearLegacyAuthState();
      return getSupabaseProfile(supabase, data.user);
    },
    async login({ email, password }) {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw fromSupabaseError(error);
      if (!data.session || !data.user) {
        throw new ApiClientError('Supabase did not create a sign-in session. Confirm your email and try again.', {
          code: 'AUTH_REQUIRED',
        });
      }
      await clearLegacyAuthState();
      return getSupabaseProfile(supabase, data.user);
    },
    async googleLogin({ legalVersion } = {}) {
      if (legalVersion !== LEGAL_VERSION) {
        throw new ApiClientError('Review and accept the current Privacy Policy and Terms before continuing with Google.', {
          code: 'LEGAL_CONSENT_REQUIRED',
        });
      }

      const supabase = getSupabase();
      const idToken = await googleIdTokenProvider();
      if (!idToken) return { cancelled: true };

      await send('/auth/google/consent', {
        method: 'POST',
        body: { idToken, legalVersion },
      });

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      });
      if (error) throw fromSupabaseError(error);
      if (!data.session || !data.user) {
        throw new ApiClientError('Supabase did not create a Google sign-in session. Please try again.', {
          code: 'AUTH_REQUIRED',
        });
      }
      await clearLegacyAuthState();
      return getSupabaseProfile(supabase, data.user);
    },
    async linkGoogleAccount({ idToken, currentPassword }) {
      void idToken;
      void currentPassword;
      throw new ApiClientError('Google account linking is not configured for Supabase yet.', {
        status: 503,
        code: 'GOOGLE_AUTH_NOT_CONFIGURED',
      });
    },
    async requestPasswordReset(email) {
      const supabase = getSupabase();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: getAuthCallbackUrl('recovery'),
      });
      if (error) throw fromSupabaseError(error);
      return { message: 'If an account exists for this email, a password recovery email has been sent.' };
    },
    async verifyPasswordResetCode({ email, code }) {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'recovery' });
      if (error) throw fromSupabaseError(error);
      if (!data.session || !data.user) {
        throw new ApiClientError('The recovery code is invalid or expired. Request a new email.', {
          status: 401,
          code: 'RECOVERY_CODE_INVALID',
        });
      }
      return { user: data.user };
    },
    async resetPassword({ newPassword }) {
      const supabase = getSupabase();
      await getSupabaseUser(supabase);
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw fromSupabaseError(error);
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
      if (signOutError) throw fromSupabaseError(signOutError);
      await clearLegacyAuthState();
    },
    async changePassword({ currentPassword, newPassword, confirmPassword }) {
      if (newPassword !== confirmPassword) {
        throw new ApiClientError('The new passwords do not match.', { code: 'PASSWORDS_DO_NOT_MATCH' });
      }
      const supabase = getSupabase();
      const user = await getSupabaseUser(supabase);
      if (!user.email) {
        throw new ApiClientError('This account has no email/password login to update.', {
          code: 'PASSWORD_LOGIN_UNAVAILABLE',
        });
      }
      const { error: reauthenticationError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (reauthenticationError) {
        const mappedError = fromSupabaseError(reauthenticationError);
        if (mappedError.code === 'INVALID_CREDENTIALS') {
          throw new ApiClientError('The current password is incorrect.', {
            status: 401,
            code: 'CURRENT_PASSWORD_INVALID',
          });
        }
        throw mappedError;
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw fromSupabaseError(error);
    },
    async getCurrentUser() {
      const supabase = getSupabase();
      return getSupabaseProfile(supabase, await getSupabaseUser(supabase));
    },
    async updateCurrentUser(profile) {
      const supabase = getSupabase();
      const user = await getSupabaseUser(supabase);
      if ((profile.email || '').trim().toLowerCase() !== (user.email || '').toLowerCase()) {
        throw new ApiClientError('Changing the account email requires a separate verified email-change flow.', {
          status: 400,
          code: 'EMAIL_CHANGE_REQUIRES_VERIFICATION',
        });
      }
      const { error } = await supabase
        .from('profiles')
        .update({
          name: profile.name,
          phone: profile.phone,
          job_title: profile.jobTitle,
        })
        .eq('id', user.id)
        .select('id')
        .single();
      if (error) throw fromSupabaseError(error);
      return getSupabaseProfile(supabase, user);
    },
    async handleAuthCallback(url) {
      return handleAuthCallback(url);
    },
    async deleteAccount() {
      throw new ApiClientError('Account deletion is not configured for Supabase. Contact support to request account deletion.', {
        status: 503,
        code: 'SUPABASE_ACCOUNT_DELETION_NOT_CONFIGURED',
      });
    },
    async getSubscriptionPlans() {
      return billingFunctionRequest('plans', { authenticated: false });
    },
    async createCheckoutSession(planType) {
      return billingFunctionRequest('checkout', {
        method: 'POST',
        body: { planType },
      });
    },
    async completeCheckoutSession(sessionId) {
      return billingFunctionRequest('checkout/complete', {
        method: 'POST',
        body: { sessionId },
      });
    },
    async refreshSubscription() {
      return billingFunctionRequest('refresh', {
        method: 'POST',
        body: {},
      });
    },
    async createCustomerPortalSession() {
      return billingFunctionRequest('portal', {
        method: 'POST',
        body: {},
      });
    },
    async getSupportConfig() {
      return send('/api/support/config');
    },
    async sendSupportMessage({ email, message }) {
      return send('/api/support/messages', {
        method: 'POST',
        body: { email, message },
      });
    },
    async generateAiDesign(request) {
      return authenticatedRequest('/ai/generate', {
        method: 'POST',
        body: request,
      });
    },
    async getSubscriptionEntitlements() {
      const data = await billingFunctionRequest('me');
      return data.entitlements;
    },
    async reserveDownload(requestId) {
      const data = await billingFunctionRequest('downloads/reservations', {
        method: 'POST',
        body: { requestId },
      });
      return data.reservation;
    },
    async completeDownload(requestId) {
      const data = await billingFunctionRequest(`downloads/reservations/${encodeURIComponent(requestId)}/complete`, {
        method: 'POST',
        body: {},
      });
      return data.reservation;
    },
    async failDownload(requestId) {
      const data = await billingFunctionRequest(`downloads/reservations/${encodeURIComponent(requestId)}/fail`, {
        method: 'POST',
        body: {},
      });
      return data.reservation;
    },
    async logout() {
      const supabase = getSupabase();
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw fromSupabaseError(error);
      await clearLegacyAuthState();
      return { serverError: null };
    },
    async hasAccessToken() {
      const { data, error } = await getSupabase().auth.getSession();
      if (error) throw fromSupabaseError(error);
      return Boolean(data.session);
    },
    async hasLegacyAccessToken() {
      return false;
    },
  };
}

let defaultClient;
function getDefaultClient() {
  if (!defaultClient) defaultClient = createApiClient();
  return defaultClient;
}

module.exports = {
  ApiClientError,
  createApiClient,
  handleAuthCallback: (url) => getDefaultClient().handleAuthCallback(url),
  register: (credentials) => getDefaultClient().register(credentials),
  login: (credentials) => getDefaultClient().login(credentials),
  googleLogin: (credentials) => getDefaultClient().googleLogin(credentials),
  linkGoogleAccount: (credentials) => getDefaultClient().linkGoogleAccount(credentials),
  requestPasswordReset: (email) => getDefaultClient().requestPasswordReset(email),
  verifyPasswordResetCode: (credentials) => getDefaultClient().verifyPasswordResetCode(credentials),
  resetPassword: (credentials) => getDefaultClient().resetPassword(credentials),
  changePassword: (credentials) => getDefaultClient().changePassword(credentials),
  getCurrentUser: () => getDefaultClient().getCurrentUser(),
  updateCurrentUser: (profile) => getDefaultClient().updateCurrentUser(profile),
  deleteAccount: (password) => getDefaultClient().deleteAccount(password),
  getSubscriptionPlans: () => getDefaultClient().getSubscriptionPlans(),
  createCheckoutSession: (planType) => getDefaultClient().createCheckoutSession(planType),
  completeCheckoutSession: (sessionId) => getDefaultClient().completeCheckoutSession(sessionId),
  refreshSubscription: () => getDefaultClient().refreshSubscription(),
  createCustomerPortalSession: () => getDefaultClient().createCustomerPortalSession(),
  getSupportConfig: () => getDefaultClient().getSupportConfig(),
  sendSupportMessage: (message) => getDefaultClient().sendSupportMessage(message),
  generateAiDesign: (request) => getDefaultClient().generateAiDesign(request),
  getSubscriptionEntitlements: () => getDefaultClient().getSubscriptionEntitlements(),
  reserveDownload: (requestId) => getDefaultClient().reserveDownload(requestId),
  completeDownload: (requestId) => getDefaultClient().completeDownload(requestId),
  failDownload: (requestId) => getDefaultClient().failDownload(requestId),
  logout: () => getDefaultClient().logout(),
  hasAccessToken: () => getDefaultClient().hasAccessToken(),
  hasLegacyAccessToken: () => getDefaultClient().hasLegacyAccessToken(),
};











