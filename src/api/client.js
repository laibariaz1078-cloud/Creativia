const ACCESS_TOKEN_KEY = 'cas.auth.accessToken.v1';

class ApiClientError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', details } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function normalizeBaseUrl(value) {
  const url = typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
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
  if (/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(url)) {
    throw new ApiClientError(
      'Do not use localhost for a physical device. Set EXPO_PUBLIC_API_URL to the computer address reachable by the device.',
      { code: 'API_URL_INVALID_FOR_DEVICE' },
    );
  }
  if (process.env.NODE_ENV === 'production' && !/^https:\/\//i.test(url)) {
    throw new ApiClientError('Production API URLs must use HTTPS.', { code: 'API_URL_MUST_USE_HTTPS' });
  }
  return url;
}

function createApiClient({
  fetchImpl = global.fetch,
  secureStore,
  apiBaseUrl = process.env.EXPO_PUBLIC_API_URL,
} = {}) {
  const secure = secureStore || require('expo-secure-store');

  async function send(path, { method = 'GET', body, accessToken } = {}) {
    const baseUrl = normalizeBaseUrl(apiBaseUrl);
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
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
        'Could not reach the account service. Check your connection and API URL.',
        { code: 'NETWORK_ERROR' },
      );
    }

    if (response.status === 204) return null;
    let data;
    try {
      data = await response.json();
    } catch (_error) {
      throw new ApiClientError('The account service returned an unreadable response.', {
        status: response.status,
        code: 'INVALID_SERVER_RESPONSE',
      });
    }

    if (!response.ok) {
      const error = data?.error || {};
      throw new ApiClientError(error.message || 'The account request failed.', {
        status: response.status,
        code: error.code || 'REQUEST_FAILED',
        details: error.details,
      });
    }
    return data;
  }

  async function saveAccessToken(data) {
    if (!data || typeof data.accessToken !== 'string' || !data.accessToken) {
      throw new ApiClientError('The account service did not return an access token.', {
        code: 'INVALID_SERVER_RESPONSE',
      });
    }
    await secure.setItemAsync(ACCESS_TOKEN_KEY, data.accessToken);
  }

  async function refreshAccessToken() {
    let data;
    try {
      data = await send('/api/auth/refresh', { method: 'POST', body: {} });
    } catch (error) {
      if (error.status === 401) {
        await secure.deleteItemAsync(ACCESS_TOKEN_KEY);
        throw new ApiClientError('Your sign-in has expired. Please sign in again.', {
          status: 401,
          code: 'AUTH_REQUIRED',
        });
      }
      throw error;
    }
    await saveAccessToken(data);
    return data.accessToken;
  }

  async function authenticatedRequest(path, options = {}) {
    const token = await secure.getItemAsync(ACCESS_TOKEN_KEY);
    if (!token) {
      throw new ApiClientError('Please sign in to access your account.', {
        status: 401,
        code: 'AUTH_REQUIRED',
      });
    }

    try {
      return await send(path, { ...options, accessToken: token });
    } catch (error) {
      if (error.status !== 401) throw error;
    }

    const refreshedToken = await refreshAccessToken();
    try {
      return await send(path, { ...options, accessToken: refreshedToken });
    } catch (error) {
      if (error.status === 401) {
        await secure.deleteItemAsync(ACCESS_TOKEN_KEY);
        throw new ApiClientError('Your sign-in has expired. Please sign in again.', {
          status: 401,
          code: 'AUTH_REQUIRED',
        });
      }
      throw error;
    }
  }

  return {
    async register({ name, email, password, legalVersion }) {
      const data = await send('/api/auth/register', {
        method: 'POST',
        body: { name, email, password, legalVersion },
      });
      await saveAccessToken(data);
      return data.user;
    },
    async login({ email, password }) {
      const data = await send('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      await saveAccessToken(data);
      return data.user;
    },
    async googleLogin({ idToken, legalVersion }) {
      const data = await send('/api/auth/google', {
        method: 'POST',
        body: { idToken, legalVersion },
      });
      await saveAccessToken(data);
      return data.user;
    },
    async linkGoogleAccount({ idToken, currentPassword }) {
      return authenticatedRequest('/api/auth/google/link', {
        method: 'POST',
        body: { idToken, currentPassword },
      });
    },
    async requestPasswordReset(email) {
      return send('/api/auth/password-reset/request', {
        method: 'POST',
        body: { email },
      });
    },
    async verifyPasswordResetCode({ email, code }) {
      return send('/api/auth/password-reset/verify', {
        method: 'POST',
        body: { email, code },
      });
    },
    async resetPassword({ email, resetAuthorization, newPassword, confirmPassword }) {
      const result = await send('/api/auth/password-reset/reset', {
        method: 'POST',
        body: { email, resetAuthorization, newPassword, confirmPassword },
      });
      await secure.deleteItemAsync(ACCESS_TOKEN_KEY);
      return result;
    },
    async changePassword({ currentPassword, newPassword, confirmPassword }) {
      const result = await authenticatedRequest('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword, confirmPassword },
      });
      await secure.deleteItemAsync(ACCESS_TOKEN_KEY);
      return result;
    },
    async getCurrentUser() {
      const data = await authenticatedRequest('/api/users/me');
      return data.user;
    },
    async updateCurrentUser(profile) {
      const data = await authenticatedRequest('/api/users/me', {
        method: 'PATCH',
        body: profile,
      });
      return data.user;
    },
    async deleteAccount(password) {
      await authenticatedRequest('/api/users/me', { method: 'DELETE', body: { password } });
      await secure.deleteItemAsync(ACCESS_TOKEN_KEY);
    },
    async getSubscriptionPlans() {
      return send('/api/subscriptions/plans');
    },
    async createCheckoutSession(planType) {
      return authenticatedRequest('/api/subscriptions/checkout', {
        method: 'POST',
        body: { planType },
      });
    },
    async completeCheckoutSession(sessionId) {
      return authenticatedRequest('/api/subscriptions/checkout/complete', {
        method: 'POST',
        body: { sessionId },
      });
    },
    async refreshSubscription() {
      return authenticatedRequest('/api/subscriptions/refresh', {
        method: 'POST',
        body: {},
      });
    },
    async createCustomerPortalSession() {
      return authenticatedRequest('/api/subscriptions/portal', {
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
    async getSubscriptionEntitlements() {
      const data = await authenticatedRequest('/api/subscriptions/me');
      return data.entitlements;
    },
    async reserveDownload(requestId) {
      const data = await authenticatedRequest('/api/subscriptions/downloads/reservations', {
        method: 'POST',
        body: { requestId },
      });
      return data.reservation;
    },
    async completeDownload(requestId) {
      const data = await authenticatedRequest(`/api/subscriptions/downloads/reservations/${encodeURIComponent(requestId)}/complete`, {
        method: 'POST',
        body: {},
      });
      return data.reservation;
    },
    async failDownload(requestId) {
      const data = await authenticatedRequest(`/api/subscriptions/downloads/reservations/${encodeURIComponent(requestId)}/fail`, {
        method: 'POST',
        body: {},
      });
      return data.reservation;
    },
    async logout() {
      let serverError = null;
      try {
        await send('/api/auth/logout', { method: 'POST', body: {} });
      } catch (error) {
        serverError = error;
      } finally {
        await secure.deleteItemAsync(ACCESS_TOKEN_KEY);
      }
      return { serverError };
    },
    async hasAccessToken() {
      return !!(await secure.getItemAsync(ACCESS_TOKEN_KEY));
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
  getSubscriptionEntitlements: () => getDefaultClient().getSubscriptionEntitlements(),
  reserveDownload: (requestId) => getDefaultClient().reserveDownload(requestId),
  completeDownload: (requestId) => getDefaultClient().completeDownload(requestId),
  failDownload: (requestId) => getDefaultClient().failDownload(requestId),
  logout: () => getDefaultClient().logout(),
  hasAccessToken: () => getDefaultClient().hasAccessToken(),
};
