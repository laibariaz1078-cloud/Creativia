const { getDatabaseStatus } = require('../config/database');

function getHealth(_req, res) {
  const database = getDatabaseStatus();
  const healthy = database.connected;

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'customapp-studio-api',
    database,
    timestamp: new Date().toISOString(),
  });
}

module.exports = { getHealth };
