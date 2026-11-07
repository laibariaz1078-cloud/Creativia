const jwt = require('jsonwebtoken');
const ApiError = require('../errors/ApiError');
const { getAccessTokenSecret } = require('../services/tokenService');

function authenticate(req, _res, next) {
  const authorization = req.get('authorization') || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  if (!match) {
    next(new ApiError(401, 'AUTHENTICATION_REQUIRED', 'A valid access token is required.'));
    return;
  }

  try {
    const payload = jwt.verify(match[1], getAccessTokenSecret(), {
      algorithms: ['HS256'],
      audience: 'customapp-studio-mobile',
      issuer: 'customapp-studio-api',
    });
    if (payload.tokenUse !== 'access' || typeof payload.sub !== 'string') {
      throw new Error('Invalid access-token claims.');
    }

    req.auth = { userId: payload.sub };
    next();
  } catch (_error) {
    next(new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.'));
  }
}

module.exports = authenticate;
