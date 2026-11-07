const { connectToDatabase, getDatabaseStatus } = require('../config/database');
const ApiError = require('../errors/ApiError');

async function requireDatabase(_req, _res, next) {
  let connected;
  try {
    connected = await connectToDatabase();
  } catch (_error) {
    next(new ApiError(503, 'DATABASE_UNAVAILABLE', 'Database is currently unavailable.'));
    return;
  }

  if (!connected || !getDatabaseStatus().connected) {
    next(new ApiError(503, 'DATABASE_UNAVAILABLE', 'Database is currently unavailable.'));
    return;
  }

  next();
}

module.exports = requireDatabase;
