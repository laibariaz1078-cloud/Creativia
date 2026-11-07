const mongoose = require('mongoose');

const DATABASE_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const CONNECTION_OPTIONS = {
  maxPoolSize: 5,
  minPoolSize: 0,
  serverSelectionTimeoutMS: 5000,
};

function createDatabaseConnection({
  mongooseClient = mongoose,
  env = process.env,
  logger = console,
} = {}) {
  let connectionPromise = null;
  let missingUriWarningLogged = false;

  function getDatabaseStatus() {
    const state = mongooseClient.connection.readyState;
    return {
      status: DATABASE_STATES[state] || 'unknown',
      connected: state === 1,
    };
  }

  async function connectToDatabase() {
    if (mongooseClient.connection.readyState === 1) return true;
    if (connectionPromise) return connectionPromise;

    const uri = env.MONGODB_URI;
    if (!uri) {
      if (!missingUriWarningLogged) {
        logger.warn('MONGODB_URI is not configured; database health will remain disconnected.');
        missingUriWarningLogged = true;
      }
      return false;
    }

    const connect = () => mongooseClient.connection.readyState === 2
      ? mongooseClient.connection.asPromise()
      : mongooseClient.connect(uri, CONNECTION_OPTIONS);

    connectionPromise = Promise.resolve()
      .then(connect)
      .then(() => true)
      .catch((error) => {
        logger.error(`MongoDB connection failed (${error.name || 'Error'}); connection details suppressed.`);
        throw error;
      });

    const pendingConnection = connectionPromise;
    try {
      return await pendingConnection;
    } finally {
      if (connectionPromise === pendingConnection) connectionPromise = null;
    }
  }

  return { connectToDatabase, getDatabaseStatus };
}

const databaseConnection = createDatabaseConnection();
module.exports = {
  ...databaseConnection,
  createDatabaseConnection,
};
