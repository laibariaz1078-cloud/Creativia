const { checkSupabaseDatabase } = require('../services/supabaseBackend');

function createHealthController(checkDatabase = checkSupabaseDatabase) {
  return async function getHealth(_req, res) {
    let database;
    try {
      database = { provider: 'supabase', ...await checkDatabase() };
    } catch (_error) {
      database = { provider: 'supabase', status: 'disconnected', connected: false };
    }

    const healthy = database.connected;
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      service: 'customstudio-app-api',
      database,
      timestamp: new Date().toISOString(),
    });
  };
}

module.exports = {
  createHealthController,
  getHealth: createHealthController(),
};
