const assert = require('node:assert/strict');
const express = require('express');
const { after, before, test } = require('node:test');
const { createApiClient } = require('../../src/api/client');
const ApiError = require('../src/errors/ApiError');
const errorHandler = require('../src/middleware/errorHandler');
const { createSupportRouter } = require('../src/routes/supportRoutes');
const { createSupportEmailService } = require('../src/services/supportEmailService');

const smtpEnv = {
  SMTP_HOST: 'smtp.gmail.com',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
  SMTP_USER: 'configured-support@example.com',
  SMTP_PASS: 'test-only-not-a-real-credential',
  SMTP_FROM: 'configured-support@example.com',
  SUPPORT_EMAIL: 'configured-support@example.com',
};

async function startSupportServer(emailService) {
  const app = express();
  app.use(express.json());
  app.use('/api/support', createSupportRouter(emailService));
  app.use(errorHandler);
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const client = createApiClient({
    apiBaseUrl: `http://10.0.2.2:${server.address().port}`,
    fetchImpl: (url, options) => fetch(
      url.replace('http://10.0.2.2:', 'http://127.0.0.1:'),
      options,
    ),
    secureStore: {
      async getItemAsync() { return null; },
      async setItemAsync() {},
      async deleteItemAsync() {},
    },
  });
  return {
    client,
    async close() {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    },
  };
}

test('mobile API client sends valid support form through HTTP validation and mocked SMTP acceptance', async () => {
  let mail;
  const emailService = createSupportEmailService({
    env: smtpEnv,
    createTransport(options) {
      assert.equal(options.host, 'smtp.gmail.com');
      assert.equal(options.requireTLS, true);
      return {
        async sendMail(message) {
          mail = message;
          return { accepted: [smtpEnv.SUPPORT_EMAIL] };
        },
      };
    },
  });
  const server = await startSupportServer(emailService);
  try {
    assert.deepEqual(await server.client.getSupportConfig(), {
      configured: true,
      supportEmail: smtpEnv.SUPPORT_EMAIL,
    });
    assert.deepEqual(await server.client.sendSupportMessage({
      email: 'person@example.com',
      message: 'Please help me save and reopen my design.',
    }), { message: 'Your support request was accepted by the email service.' });
    assert.equal(mail.to, smtpEnv.SUPPORT_EMAIL);
    assert.equal(mail.replyTo, 'person@example.com');
    assert.match(mail.text, /Please help me save and reopen my design\./);
  } finally {
    await server.close();
  }
});

test('mobile API client receives validation and SMTP authentication failures from the server', async () => {
  const emailService = createSupportEmailService({
    env: smtpEnv,
    createTransport() {
      return {
        async sendMail() {
          const error = new Error('SMTP authentication diagnostic must not reach the client.');
          error.code = 'EAUTH';
          error.responseCode = 535;
          throw error;
        },
      };
    },
  });
  const server = await startSupportServer(emailService);
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(server.client.sendSupportMessage({
      email: 'invalid-address',
      message: 'This request should fail validation.',
    }), { status: 400, code: 'VALIDATION_ERROR' });

    await assert.rejects(server.client.sendSupportMessage({
      email: 'person@example.com',
      message: 'Please help me save and reopen my design.',
    }), (error) => error.status === 502
      && error.code === 'SUPPORT_EMAIL_AUTH_FAILED'
      && error.message.includes('authentication failed')
      && !error.message.includes('diagnostic'));
  } finally {
    console.error = originalError;
    await server.close();
  }
});
