const { getSupabaseConfiguration } = require('../services/supabaseBackend');

function requireSupabaseBackend(_req, _res, next) {
  try {
    getSupabaseConfiguration();
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = requireSupabaseBackend;
