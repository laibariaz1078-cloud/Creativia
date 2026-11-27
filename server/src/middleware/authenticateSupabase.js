const ApiError = require('../errors/ApiError');
const { verifySupabaseAccessToken } = require('../services/supabaseBackend');

async function authenticateSupabase(req, _res, next) {
  const authorization = req.get('authorization') || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  if (!match) {
    next(new ApiError(401, 'AUTHENTICATION_REQUIRED', 'A valid Supabase access token is required.'));
    return;
  }

  try {
    const user = await verifySupabaseAccessToken(match[1]);
    req.auth = {
      userId: user.id,
      email: user.email || null,
      emailConfirmedAt: user.email_confirmed_at || user.confirmed_at || null,
      user,
    };
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = authenticateSupabase;
