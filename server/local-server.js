require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });

const app = require('./src/app');

function startServer({
  application = app,
  port = Number(process.env.PORT || 4000),
  logger = console,
} = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return application.listen(port, () => {
    logger.log(`CustomApp Studio API listening on port ${port}.`);
  });
}

if (require.main === module) {
  try {
    startServer();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { startServer };
