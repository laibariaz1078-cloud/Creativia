const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createDatabaseConnection } = require('../src/config/database');

function createMongooseMock({ readyState = 0, connect } = {}) {
  return {
    connection: {
      readyState,
      asPromise: async () => {},
    },
    connect,
  };
}

test('database connection is shared by concurrent requests and uses a small pool', async () => {
  let resolveConnection;
  let connectCount = 0;
  let receivedOptions;
  const mongoose = createMongooseMock({
    connect(_uri, options) {
      connectCount += 1;
      receivedOptions = options;
      return new Promise((resolve) => {
        resolveConnection = () => {
          mongoose.connection.readyState = 1;
          resolve();
        };
      });
    },
  });
  const database = createDatabaseConnection({
    mongooseClient: mongoose,
    env: { MONGODB_URI: 'mongodb://private.example.test/database' },
    logger: { warn() {}, error() {} },
  });

  const first = database.connectToDatabase();
  const second = database.connectToDatabase();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(connectCount, 1);
  resolveConnection();

  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.deepEqual(receivedOptions, {
    maxPoolSize: 5,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 5000,
  });
  assert.deepEqual(database.getDatabaseStatus(), { status: 'connected', connected: true });
  assert.equal(await database.connectToDatabase(), true);
  assert.equal(connectCount, 1);
});

test('failed connection attempts are cleared so a later request can retry', async () => {
  let connectCount = 0;
  const errors = [];
  const mongoose = createMongooseMock({
    connect() {
      connectCount += 1;
      if (connectCount === 1) {
        const error = new Error('connection string must not appear in logs');
        error.name = 'MongoNetworkError';
        return Promise.reject(error);
      }
      mongoose.connection.readyState = 1;
      return Promise.resolve();
    },
  });
  const database = createDatabaseConnection({
    mongooseClient: mongoose,
    env: { MONGODB_URI: 'mongodb://private.example.test/database' },
    logger: { warn() {}, error(message) { errors.push(message); } },
  });

  await assert.rejects(database.connectToDatabase(), { name: 'MongoNetworkError' });
  assert.equal(await database.connectToDatabase(), true);
  assert.equal(connectCount, 2);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].includes('private.example.test'), false);
  assert.equal(errors[0].includes('connection string'), false);
});

test('database stays disconnected without a URI and does not retry duplicate warnings', async () => {
  let connectCount = 0;
  let warningCount = 0;
  const mongoose = createMongooseMock({
    connect() {
      connectCount += 1;
      return Promise.resolve();
    },
  });
  const database = createDatabaseConnection({
    mongooseClient: mongoose,
    env: {},
    logger: { warn() { warningCount += 1; }, error() {} },
  });

  assert.equal(await database.connectToDatabase(), false);
  assert.equal(await database.connectToDatabase(), false);
  assert.equal(connectCount, 0);
  assert.equal(warningCount, 1);
  assert.deepEqual(database.getDatabaseStatus(), { status: 'disconnected', connected: false });
});
