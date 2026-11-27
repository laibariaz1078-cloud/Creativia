const { createHash, randomBytes } = require('node:crypto');
const jwt = require('jsonwebtoken');
const RefreshToken = require('../models/RefreshToken');
const ApiError = require('../errors/ApiError');

const ACCESS_TOKEN_SECONDS = 15 * 60;
const REFRESH_TOKEN_MILLISECONDS = 30 * 24 * 60 * 60 * 1000;
const TOKEN_ISSUER = 'customstudio-app-api';
const TOKEN_AUDIENCE = 'customstudio-app-mobile';

function getSecret(name) {
  const secret = process.env[name];
  if (!secret || secret.length < 32) {
    throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Authentication service is not configured.');
  }
  return secret;
}

function getAccessTokenSecret() {
  return getSecret(process.env.JWT_ACCESS_SECRET ? 'JWT_ACCESS_SECRET' : 'JWT_SECRET');
}

function assertTokenConfiguration() {
  getAccessTokenSecret();
}

function hashRefreshToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function createAccessToken(user) {
  return jwt.sign({ tokenUse: 'access' }, getAccessTokenSecret(), {
    algorithm: 'HS256',
    subject: user.id,
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
    expiresIn: ACCESS_TOKEN_SECONDS,
  });
}

async function createRefreshToken(userId, { session } = {}) {
  const rawToken = randomBytes(48).toString('base64url');
  const record = new RefreshToken({
    user: userId,
    tokenHash: hashRefreshToken(rawToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_MILLISECONDS),
  });
  if (session) await record.save({ session });
  else await record.save();
  return rawToken;
}

async function issueTokenPair(user, { session } = {}) {
  const accessToken = createAccessToken(user);
  const refreshToken = await createRefreshToken(user.id, { session });
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: ACCESS_TOKEN_SECONDS,
  };
}

function responseUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    jobTitle: user.jobTitle || '',
    googleLinked: Boolean(user.googleSubject),
    passwordLoginEnabled: user.passwordLoginEnabled !== false,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

module.exports = {
  createAccessToken,
  createRefreshToken,
  assertTokenConfiguration,
  getAccessTokenSecret,
  hashRefreshToken,
  issueTokenPair,
  responseUser,
  REFRESH_TOKEN_MILLISECONDS,
};
