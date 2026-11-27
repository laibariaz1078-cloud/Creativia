const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const { test } = require('node:test');
const { aiLimiter } = require('../src/routes/aiRoutes');

test('AI endpoint limiter allows 40 requests per user per 24-hour window', async () => {
  const app = express();
  app.use((req, _res, next) => {
    req.auth = { userId: req.get('x-test-user') };
    next();
  });
  app.use(aiLimiter);
  app.get('/ai', (_req, res) => res.sendStatus(204));
  const server = app.listen(0, '127.0.0.1');
  const userId = 'ai-rate-test-user';
  const otherUserId = 'ai-rate-test-other';

  try {
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}/ai`;
    for (let count = 0; count < 40; count += 1) {
      const response = await fetch(url, { headers: { 'x-test-user': userId } });
      assert.equal(response.status, 204, `request ${count + 1} is allowed`);
    }

    const limited = await fetch(url, { headers: { 'x-test-user': userId } });
    assert.equal(limited.status, 429);
    assert.deepEqual(await limited.json(), {
      error: {
        code: 'AI_RATE_LIMITED',
        message: 'You have reached the limit of 40 AI requests in the current 24-hour period.',
      },
    });

    const otherUser = await fetch(url, { headers: { 'x-test-user': otherUserId } });
    assert.equal(otherUser.status, 204, 'the limit is isolated per authenticated user');
  } finally {
    aiLimiter.resetKey(userId);
    aiLimiter.resetKey(otherUserId);
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
