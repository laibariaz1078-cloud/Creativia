const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../src/app');
const { getSupportEmailConfig } = require('../src/config/supportEmailConfig');
const ApiError = require('../src/errors/ApiError');
const { createSupportEmailService } = require('../src/services/supportEmailService');
const { supportMessageSchema } = require('../src/validation/supportSchemas');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  return { response, body: await response.json() };
}

const validConfig = {
  SMTP_HOST: 'smtp.gmail.com',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
  SMTP_USER: 'configured-support@example.com',
  SMTP_PASS: 'unit-test-only-password',
  SMTP_FROM: 'configured-support@example.com',
  SUPPORT_EMAIL: 'configured-support@example.com',
};

test('support email configuration requires every SMTP field and validates ports, booleans, and addresses', () => {
  assert.deepEqual(getSupportEmailConfig({}), { configured: false });
  assert.equal(getSupportEmailConfig(validConfig).configured, true);
  assert.equal(getSupportEmailConfig({ ...validConfig, SMTP_PORT: '70000' }).configured, false);
  assert.equal(getSupportEmailConfig({ ...validConfig, SMTP_SECURE: 'yes' }).configured, false);
  assert.equal(getSupportEmailConfig({ ...validConfig, SMTP_FROM: 'not-an-email' }).configured, false);
});

test('support messages validate email and message length and normalize email', () => {
  assert.deepEqual(supportMessageSchema.parse({
    email: ' Person@Example.com ',
    message: '  Please help me with this design.  ',
  }), {
    email: 'person@example.com',
    message: 'Please help me with this design.',
  });
  assert.equal(supportMessageSchema.safeParse({ email: 'bad-email', message: 'A sufficiently long message.' }).success, false);
  assert.equal(supportMessageSchema.safeParse({ email: 'person@example.com', message: 'short' }).success, false);
  assert.equal(supportMessageSchema.safeParse({ email: 'person@example.com', message: 'x'.repeat(4001) }).success, false);
  assert.equal(supportMessageSchema.safeParse({
    email: 'person@example.com',
    message: 'A valid message.',
    unexpected: 'field',
  }).success, false);
});

test('missing SMTP configuration disables sending without creating a transport', async () => {
  let transportCreated = false;
  const service = createSupportEmailService({
    env: {},
    createTransport() {
      transportCreated = true;
      throw new Error('Should not be called');
    },
  });

  assert.deepEqual(service.getPublicConfig(), { configured: false, supportEmail: null });
  await assert.rejects(service.sendSupportMessage({
    email: 'person@example.com',
    message: 'Please help me with a saved design.',
  }), (error) => error instanceof ApiError
    && error.status === 503
    && error.code === 'SUPPORT_EMAIL_NOT_CONFIGURED');
  assert.equal(transportCreated, false);
});

test('configured SMTP sends support email with reply-to and encrypted Gmail transport settings', async () => {
  let transportOptions;
  let mailOptions;
  const service = createSupportEmailService({
    env: validConfig,
    createTransport(options) {
      transportOptions = options;
      return {
        async sendMail(mail) {
          mailOptions = mail;
          return { messageId: 'test-message-id', accepted: [validConfig.SUPPORT_EMAIL] };
        },
      };
    },
  });

  await service.sendSupportMessage({
    email: 'person@example.com',
    message: 'Please help me with a saved design.',
  });
  assert.equal(transportOptions.host, 'smtp.gmail.com');
  assert.equal(transportOptions.port, 587);
  assert.equal(transportOptions.secure, false);
  assert.equal(transportOptions.requireTLS, true);
  assert.deepEqual(transportOptions.auth, {
    user: validConfig.SMTP_USER,
    pass: validConfig.SMTP_PASS,
  });
  assert.equal(mailOptions.to, validConfig.SUPPORT_EMAIL);
  assert.equal(mailOptions.replyTo, 'person@example.com');
  assert.equal(mailOptions.text.includes('Please help me with a saved design.'), true);
});

test('SMTP delivery failures return a generic error without leaking transport details', async () => {
  const logged = [];
  const originalError = console.error;
  console.error = (...values) => logged.push(values.join(' '));
  const service = createSupportEmailService({
    env: validConfig,
    createTransport() {
      return {
        async sendMail() {
          const error = new Error('private transport diagnostic');
          error.code = 'ETIMEDOUT';
          throw error;
        },
      };
    },
  });

  try {
    await assert.rejects(service.sendSupportMessage({
      email: 'person@example.com',
      message: 'Please help me with a saved design.',
    }), (error) => error.status === 502
      && error.code === 'SUPPORT_EMAIL_DELIVERY_FAILED'
      && !error.message.includes('private transport diagnostic'));
  } finally {
    console.error = originalError;
  }
  assert.equal(logged.length, 1);
  assert.equal(logged[0].includes('ETIMEDOUT'), true);
  assert.equal(logged[0].includes(validConfig.SMTP_PASS), false);
  assert.equal(logged[0].includes('Please help me'), false);
});

test('SMTP authentication errors are reported distinctly without logging credentials', async () => {
  const logged = [];
  const originalError = console.error;
  console.error = (...values) => logged.push(values.join(' '));
  const service = createSupportEmailService({
    env: validConfig,
    createTransport() {
      return {
        async sendMail() {
          const error = new Error('535 5.7.8 Username and Password not accepted');
          error.code = 'EAUTH';
          error.responseCode = 535;
          throw error;
        },
      };
    },
  });
  try {
    await assert.rejects(service.sendSupportMessage({
      email: 'person@example.com',
      message: 'Please help me with a saved design.',
    }), (error) => error.status === 502
      && error.code === 'SUPPORT_EMAIL_AUTH_FAILED'
      && error.message.includes('authentication failed')
      && !error.message.includes(validConfig.SMTP_PASS));
  } finally {
    console.error = originalError;
  }
  assert.equal(logged.length, 1);
  assert.equal(logged[0].includes('EAUTH'), true);
  assert.equal(logged[0].includes(validConfig.SMTP_PASS), false);
  assert.equal(logged[0].includes(validConfig.SMTP_USER), false);
  assert.equal(logged[0].includes('Please help me'), false);
});

test('SMTP acceptance without accepting configured recipient is treated as failure', async () => {
  const service = createSupportEmailService({
    env: validConfig,
    createTransport() {
      return { async sendMail() { return { accepted: [], rejected: [validConfig.SUPPORT_EMAIL] }; } };
    },
  });
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(service.sendSupportMessage({
      email: 'person@example.com',
      message: 'Please help me with a saved design.',
    }), { code: 'SUPPORT_EMAIL_DELIVERY_FAILED' });
  } finally {
    console.error = originalError;
  }
});

test('password reset email requires provider acceptance and does not expose the code on failure', async () => {
  const logged = [];
  const originalError = console.error;
  console.error = (...values) => logged.push(values.join(' '));
  const service = createSupportEmailService({
    env: validConfig,
    createTransport() {
      return {
        async sendMail(mail) {
          assert.equal(mail.to, 'person@example.com');
          assert.match(mail.text, /1234/);
          const error = new Error('private SMTP diagnostic containing 1234');
          error.code = 'ETIMEDOUT';
          throw error;
        },
      };
    },
  });

  try {
    await assert.rejects(
      service.sendPasswordResetCode({ email: 'person@example.com', code: '1234' }),
      (error) => error.status === 502
        && error.code === 'PASSWORD_RESET_EMAIL_FAILED'
        && !error.message.includes('1234'),
    );
  } finally {
    console.error = originalError;
  }
  assert.equal(logged.length, 1);
  assert.equal(logged[0].includes('1234'), false);
  assert.equal(logged[0].includes(validConfig.SMTP_PASS), false);
});

test('support config endpoint never returns SMTP credentials', async () => {
  const { response, body } = await request('/api/support/config');
  assert.equal(response.status, 200);
  assert.equal(typeof body.configured, 'boolean');
  assert.equal(Object.hasOwn(body, 'SMTP_PASS'), false);
  assert.equal(Object.hasOwn(body, 'SMTP_USER'), false);
});

test('support endpoint validates input and rate-limits repeated submissions', async () => {
  const invalid = await request('/api/support/messages', {
    method: 'POST',
    body: JSON.stringify({ email: 'not-an-email', message: 'Too short' }),
  });
  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');

  const nextInvalid = await request('/api/support/messages', {
    method: 'POST',
    body: JSON.stringify({ email: 'person@example.com', message: 'Too short' }),
  });
  assert.equal(nextInvalid.response.status, 400);

  const rateLimited = await request('/api/support/messages', {
    method: 'POST',
    body: JSON.stringify({ email: 'person@example.com', message: 'Too short' }),
  });
  assert.equal(rateLimited.response.status, 400);

  const blocked = await request('/api/support/messages', {
    method: 'POST',
    body: JSON.stringify({ email: 'person@example.com', message: 'Too short' }),
  });
  assert.equal(blocked.response.status, 429);
  assert.equal(blocked.body.error.code, 'RATE_LIMITED');
});
