const { getDatabaseStatus } = require('../config/database');
const ApiError = require('../errors/ApiError');

function requireDatabase(_req, _res, next) {
  if (!getDatabaseStatus().connected) {
    next(new ApiError(503, 'DATABASE_UNAVAILABLE', 'Database is currently unavailable.'));
    return;
  }

  next();
}

module.exports = requireDatabase;
