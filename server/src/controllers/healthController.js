const { connectToDatabase, getDatabaseStatus } = require('../config/database');

async function getHealth(_req, res) {
  try {
    await connectToDatabase();
  } catch (_error) {
    // Report the database failure as degraded health instead of an API error.
  }

  const database = getDatabaseStatus();
  const healthy = database.connected;

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'customstudio-app-api',
    database,
    timestamp: new Date().toISOString(),
  });
}

module.exports = { getHealth };
