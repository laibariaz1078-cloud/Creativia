const ApiError = require('../errors/ApiError');
const User = require('../models/User');

async function requireActiveUser(req, _res, next) {
  try {
    const user = await User.exists({ _id: req.auth.userId });
    if (!user) {
      next(new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.'));
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = requireActiveUser;
