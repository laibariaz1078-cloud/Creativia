const assert = require('node:assert/strict');
const { test } = require('node:test');

test('local server starts without attempting a MongoDB connection', () => {
  const { startServer } = require('../local-server');
  const { getDatabaseStatus } = require('../src/config/database');
  let listenPort;
  let listenHost;
  let started = false;
  let warning = '';
  const server = startServer({
    application: {
      listen(port, host, callback) {
        listenPort = port;
        listenHost = host;
        callback();
        return { listening: true };
      },
    },
    env: {},
    logger: {
      log() { started = true; },
      warn(message) { warning = message; },
    },
  });

  assert.deepEqual(server, { listening: true });
  assert.equal(listenPort, 5000);
  assert.equal(listenHost, '0.0.0.0');
  assert.equal(started, true);
  assert.ok(warning.includes('GEMINI_API_KEY'));
  assert.ok(warning.includes('MONGODB_URI'));
  assert.ok(warning.includes('JWT_ACCESS_SECRET'));
  assert.deepEqual(getDatabaseStatus(), { status: 'disconnected', connected: false });
});
