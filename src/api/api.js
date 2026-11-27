class ApiClientError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', details } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function normalizeBaseUrl(value, platform = 'native', allowInsecureHttp = false) {
  const url = typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
  if (!url) {
    throw new ApiClientError(
      'API URL is not configured. Set EXPO_PUBLIC_API_URL and rebuild the app.',
      { code: 'API_URL_NOT_CONFIGURED' },
    );
  }
  if (!/^https?:\/\/[^/\s?#]+(?:\/[^?#]*)?$/i.test(url)) {
    throw new ApiClientError('EXPO_PUBLIC_API_URL must be a valid HTTP or HTTPS URL.', {
      code: 'API_URL_INVALID',
    });
  }
  const authority = url.match(/^https?:\/\/([^/]+)/i)?.[1] || '';
  if (authority.includes('@')) {
    throw new ApiClientError('API URL must not include credentials.', { code: 'API_URL_INVALID' });
  }
  if (!allowInsecureHttp && platform !== 'web'
      && /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(url)) {
    throw new ApiClientError(
      'Do not use localhost for a physical device. Set EXPO_PUBLIC_API_URL to an address reachable by the device.',
      { code: 'API_URL_INVALID_FOR_DEVICE' },
    );
  }
  const deploymentEnvironment = process.env.EXPO_PUBLIC_APP_ENV;
  const requiresHttps = !allowInsecureHttp && (process.env.NODE_ENV === 'production'
    || deploymentEnvironment === 'preview'
    || deploymentEnvironment === 'production');
  if (requiresHttps && !/^https:\/\//i.test(url)) {
    throw new ApiClientError('Preview and production API URLs must use HTTPS. Configure EXPO_PUBLIC_API_URL for this EAS environment.', {
      code: 'API_URL_MUST_USE_HTTPS',
    });
  }
  const baseAuthority = url.match(/^https?:\/\/[^/]+/i)?.[0] || '';
  const path = url.slice(baseAuthority.length).replace(/\/{2,}/g, '/').replace(/(?:\/api)+$/i, '');
  return `${baseAuthority}${path}`.replace(/\/+$/, '');
}

function normalizeRoute(path) {
  return String(path)
    .replace(/\/{2,}/g, '/')
    .replace(/^\/+/, '')
    .replace(/^(?:api\/)+/i, '');
}

function buildApiUrl(baseUrl, path, {
  apiPrefix = true,
  platform = 'native',
  allowInsecureHttp = false,
} = {}) {
  const base = normalizeBaseUrl(baseUrl, platform, allowInsecureHttp);
  const route = normalizeRoute(path);
  const prefix = apiPrefix ? '/api' : '';
  return `${base}${prefix}/${route}`.replace(/([^:]\/)\/+/g, '$1');
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function getNetworkState(isOnline) {
  if (typeof isOnline === 'boolean') return isOnline;
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return null;
}

async function fetchWithRetry({
  url,
  method = 'GET',
  body,
  accessToken,
  headers = {},
  fetchImpl = global.fetch,
  logger = console,
  timeoutMs = 60000,
  retries = 3,
  retryDelayMs = 5000,
  sleep = wait,
  isOnline,
  credentials = 'include',
}) {
  if (typeof fetchImpl !== 'function') {
    throw new ApiClientError('This device does not support network requests.', {
      code: 'API_REQUEST_UNAVAILABLE',
    });
  }

  const log = typeof logger?.log === 'function' ? logger.log.bind(logger)
    : typeof logger?.info === 'function' ? logger.info.bind(logger)
      : console.log;
  log(`[CustomStudio API] ${method} ${url}`);

  let timedOut = false;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    let timeoutId;
    try {
      const request = fetchImpl(url, {
        method,
        credentials,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          controller.abort();
          reject(new ApiClientError('The API request timed out.', {
            code: 'API_REQUEST_TIMEOUT',
          }));
        }, timeoutMs);
      });
      const response = await Promise.race([request, timeout]);
      clearTimeout(timeoutId);
      log(`[CustomStudio API] HTTP ${response.status} ${method} ${url}`);
      return response;
    } catch (error) {
      clearTimeout(timeoutId);
      if (attempt < retries) {
        await sleep(retryDelayMs);
      }
    }
  }

  if (getNetworkState(isOnline) === false) {
    throw new ApiClientError('No internet connection is available. Check your connection and try again.', {
      code: 'API_NO_INTERNET',
    });
  }
  if (timedOut) {
    throw new ApiClientError('The API request timed out after retries. The server may still be starting; please try again.', {
      code: 'API_REQUEST_TIMEOUT',
    });
  }
  throw new ApiClientError(
    'Could not connect to the API server after retries. It may be waking up; verify the server URL and try again.',
    { code: 'API_SERVER_WAKING' },
  );
}

module.exports = {
  ApiClientError,
  buildApiUrl,
  fetchWithRetry,
  normalizeBaseUrl,
};
