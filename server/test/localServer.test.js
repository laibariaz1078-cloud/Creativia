const assert = require('node:assert/strict');
const { test } = require('node:test');

test('local server starts without attempting a MongoDB connection', () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));

  try {
    const { startServer } = require('../local-server');
    const { getDatabaseStatus } = require('../src/config/database');
    let listenPort;
    let started = false;
    const server = startServer({
      application: {
        listen(port, callback) {
          listenPort = port;
          callback();
          return { listening: true };
        },
      },
      port: 4000,
      logger: { log() { started = true; } },
    });

    assert.deepEqual(server, { listening: true });
    assert.equal(listenPort, 4000);
    assert.equal(started, true);
    assert.deepEqual(getDatabaseStatus(), { status: 'disconnected', connected: false });
    assert.equal(warnings.some((warning) => warning.includes('MONGODB_URI')), false);
  } finally {
    console.warn = originalWarn;
  }
});
