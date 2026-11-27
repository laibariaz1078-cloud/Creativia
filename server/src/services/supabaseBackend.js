const ApiError = require('../errors/ApiError');

const EXPECTED_SUPABASE_URL = 'https://bnvpnjrddrfzcekkwenz.supabase.co';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSupabaseConfiguration(env = process.env) {
  const url = typeof env.SUPABASE_URL === 'string' ? env.SUPABASE_URL.trim().replace(/\/+$/, '') : '';
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) {
    throw new ApiError(
      503,
      'SUPABASE_BACKEND_NOT_CONFIGURED',
      'Supabase backend configuration is incomplete. Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY), and SUPABASE_SERVICE_ROLE_KEY.',
    );
  }
  if (!/^https:\/\/[^/\s]+$/i.test(url)) {
    throw new ApiError(503, 'SUPABASE_URL_INVALID', 'SUPABASE_URL must be a valid HTTPS project URL.');
  }
  if (url !== EXPECTED_SUPABASE_URL) {
    throw new ApiError(503, 'SUPABASE_PROJECT_MISMATCH', 'The backend Supabase project URL does not match the confirmed project. Correct SUPABASE_URL before enabling account operations.');
  }
  return { url, publishableKey, serviceRoleKey };
}

async function readJsonResponse(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (_error) {
    return null;
  }
}

async function verifySupabaseAccessToken(token, {
  env = process.env,
  fetchImpl = global.fetch,
} = {}) {
  const configuration = getSupabaseConfiguration(env);
  if (typeof token !== 'string' || token.length < 20 || /\s/.test(token)) {
    throw new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.');
  }

  let response;
  try {
    response = await fetchImpl(`${configuration.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: configuration.publishableKey,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch (_error) {
    throw new ApiError(503, 'SUPABASE_AUTH_UNAVAILABLE', 'Supabase could not verify the sign-in. Try again when online.');
  }

  const user = await readJsonResponse(response);
  if (response.status === 401 || response.status === 403 || !response.ok) {
    if (response.status >= 500) {
      throw new ApiError(503, 'SUPABASE_AUTH_UNAVAILABLE', 'Supabase could not verify the sign-in. Try again when online.');
    }
    throw new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.');
  }
  if (!user || !UUID_PATTERN.test(user.id || '')) {
    throw new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.');
  }
  return user;
}

function mapSupabaseDataError(error) {
  const message = typeof error?.message === 'string' ? error.message : '';
  if (message.includes('DOWNLOAD_LIMIT_REACHED')) {
    return new ApiError(403, 'DOWNLOAD_LIMIT_REACHED', 'The Free plan allows 10 successful downloads per UTC calendar month.');
  }
  if (message.includes('DOWNLOAD_RESERVATION_NOT_FOUND')) {
    return new ApiError(404, 'DOWNLOAD_RESERVATION_NOT_FOUND', 'Download reservation was not found for this account.');
  }
  if (message.includes('DOWNLOAD_RESERVATION_EXPIRED')) {
    return new ApiError(409, 'DOWNLOAD_RESERVATION_EXPIRED', 'This download reservation expired. Start a new export.');
  }
  if (message.includes('DOWNLOAD_RESERVATION_FINISHED')) {
    return new ApiError(409, 'DOWNLOAD_RESERVATION_FINISHED', 'This download reservation has already finished. Start a new export.');
  }
  if (message.includes('STRIPE_MAPPING_INVALID') || message.includes('STRIPE_SUBSCRIPTION_OWNERSHIP_MISMATCH')) {
    return new ApiError(409, 'STRIPE_OWNERSHIP_MISMATCH', 'Stripe customer ownership could not be verified.');
  }
  return new ApiError(503, 'SUPABASE_DATABASE_UNAVAILABLE', 'The account service could not complete this request. Try again later.');
}

async function requestSupabase(path, {
  method = 'GET',
  body,
  prefer,
  env = process.env,
  fetchImpl = global.fetch,
} = {}) {
  const configuration = getSupabaseConfiguration(env);
  let response;
  try {
    response = await fetchImpl(`${configuration.url}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: configuration.serviceRoleKey,
        Authorization: `Bearer ${configuration.serviceRoleKey}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(prefer ? { Prefer: prefer } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (_error) {
    throw new ApiError(503, 'SUPABASE_DATABASE_UNAVAILABLE', 'The account service could not reach Supabase. Try again later.');
  }

  const data = await readJsonResponse(response);
  if (!response.ok) throw mapSupabaseDataError(data);
  return { data, headers: response.headers };
}

async function checkSupabaseDatabase(options = {}) {
  await requestSupabase('profiles?select=id&limit=0', options);
  return { status: 'connected', connected: true };
}

async function callSupabaseRpc(name, args, options = {}) {
  return requestSupabase(`rpc/${encodeURIComponent(name)}`, {
    ...options,
    method: 'POST',
    body: args,
  });
}

module.exports = {
  EXPECTED_SUPABASE_URL,
  UUID_PATTERN,
  callSupabaseRpc,
  checkSupabaseDatabase,
  getSupabaseConfiguration,
  mapSupabaseDataError,
  requestSupabase,
  verifySupabaseAccessToken,
};
