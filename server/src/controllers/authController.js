const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const ApiError = require('../errors/ApiError');
const {
  assertTokenConfiguration,
  hashRefreshToken,
  issueTokenPair,
  responseUser,
} = require('../services/tokenService');
const { findUserForTokenIssue } = require('../services/sessionTokenService');

const REFRESH_COOKIE = 'cas_refresh';
const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/api/auth',
  maxAge: 30 * 24 * 60 * 60 * 1000,
};

function sendTokenPair(res, user, tokens, status = 200) {
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, REFRESH_COOKIE_OPTIONS);
  res.status(status).json({
    user: responseUser(user),
    accessToken: tokens.accessToken,
    tokenType: tokens.tokenType,
    expiresIn: tokens.expiresIn,
  });
}

async function register(req, res) {
  const { name, email, password, legalVersion } = req.validatedBody;
  assertTokenConfiguration();
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    name,
    email,
    passwordHash,
    legalConsent: { version: legalVersion, acceptedAt: new Date() },
  });
  const tokens = await issueTokenPair(user);

  sendTokenPair(res, user, tokens, 201);
}

async function issuePairForExistingUser(userId, session) {
  const user = await findUserForTokenIssue(userId, session);
  if (!user) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }

  return { user, tokens: await issueTokenPair(user, { session }) };
}

async function login(req, res) {
  const { email, password } = req.validatedBody;
  assertTokenConfiguration();
  const user = await User.findOne({ email }).select('+passwordHash +googleSubject');
  const passwordMatches = user && user.passwordLoginEnabled !== false
    ? await bcrypt.compare(password, user.passwordHash)
    : false;
  if (!passwordMatches) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }

  const session = await mongoose.startSession();
  let tokenPair;
  try {
    await session.withTransaction(async () => {
      tokenPair = await issuePairForExistingUser(user.id, session);
    });
  } finally {
    await session.endSession();
  }
  sendTokenPair(res, tokenPair.user, tokenPair.tokens);
}

async function refresh(req, res) {
  const refreshToken = req.cookies[REFRESH_COOKIE];
  if (!refreshToken) {
    throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is missing, expired, or revoked.');
  }
  assertTokenConfiguration();
  const session = await mongoose.startSession();
  let tokenPair;
  try {
    await session.withTransaction(async () => {
      const previous = await RefreshToken.findOneAndUpdate(
        { tokenHash: hashRefreshToken(refreshToken), revokedAt: null, expiresAt: { $gt: new Date() } },
        { $set: { revokedAt: new Date() } },
        { new: false, session },
      );
      if (!previous) {
        throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid, expired, or revoked.');
      }

      try {
        tokenPair = await issuePairForExistingUser(previous.user, session);
      } catch (error) {
        if (error.code === 'INVALID_CREDENTIALS') {
          throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid, expired, or revoked.');
        }
        throw error;
      }
    });
  } finally {
    await session.endSession();
  }
  sendTokenPair(res, tokenPair.user, tokenPair.tokens);
}

async function logout(req, res) {
  const refreshToken = req.cookies[REFRESH_COOKIE];
  if (refreshToken) {
    await RefreshToken.updateOne(
      { tokenHash: hashRefreshToken(refreshToken), revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }
  res.clearCookie(REFRESH_COOKIE, REFRESH_COOKIE_OPTIONS);
  res.status(204).end();
}

module.exports = { register, login, refresh, logout, sendTokenPair };
