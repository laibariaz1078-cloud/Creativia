const { OAuth2Client } = require('google-auth-library');
const ApiError = require('../errors/ApiError');

const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

function createGoogleTokenVerifier({
  env = process.env,
  OAuth2ClientClass = OAuth2Client,
  now = () => Date.now(),
} = {}) {
  const client = new OAuth2ClientClass();

  function getAudiences() {
    const webClientId = env.GOOGLE_WEB_CLIENT_ID?.trim();
    const androidClientId = env.GOOGLE_ANDROID_CLIENT_ID?.trim();
    if (!webClientId) {
      throw new ApiError(503, 'GOOGLE_AUTH_NOT_CONFIGURED', 'Google sign-in is not configured on the server.');
    }
    return [...new Set([webClientId, androidClientId].filter(Boolean))];
  }

  async function verifyGoogleIdToken(idToken) {
    const audiences = getAudiences();
    let payload;
    try {
      const ticket = await client.verifyIdToken({ idToken, audience: audiences });
      payload = ticket.getPayload();
    } catch (error) {
      if (['ECONNABORTED', 'ECONNREFUSED', 'ECONNRESET', 'EAI_AGAIN', 'ENOTFOUND', 'ETIMEDOUT'].includes(error.code)) {
        throw new ApiError(503, 'GOOGLE_VERIFICATION_UNAVAILABLE', 'Google verification is temporarily unavailable. Please try again.');
      }
      throw new ApiError(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not verify your account. Please try again.');
    }

    const tokenAudiences = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
    if (!payload
      || !GOOGLE_ISSUERS.has(payload.iss)
      || !Number.isFinite(payload.exp)
      || payload.exp * 1000 <= now()
      || !tokenAudiences.some((audience) => audiences.includes(audience))
      || payload.email_verified !== true
      || typeof payload.sub !== 'string'
      || !payload.sub
      || typeof payload.email !== 'string'
      || !payload.email.trim()) {
      throw new ApiError(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not verify your account. Please try again.');
    }

    return {
      subject: payload.sub,
      email: payload.email.trim().toLowerCase(),
      name: typeof payload.name === 'string' ? payload.name.trim() : '',
    };
  }

  return { getAudiences, verifyGoogleIdToken };
}

const verifier = createGoogleTokenVerifier();
module.exports = {
  ...verifier,
  createGoogleTokenVerifier,
};
