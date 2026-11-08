const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const User = require('../src/models/User');
const Subscription = require('../src/models/Subscription');
const StripeWebhookEvent = require('../src/models/StripeWebhookEvent');
const {
  completeCheckoutSession,
  createCheckoutSession,
  getStripeConfiguration,
  handleStripeWebhook,
  processStripeEvent,
  refreshCheckoutSubscription,
  syncStripeSubscription,
  validatePrice,
} = require('../src/services/stripeBillingService');

const userId = '0123456789abcdef01234567';
const config = {
  enabled: true,
  secretKey: 'sk_test_unit_test',
  webhookSecret: 'whsec_unit_test',
  prices: {
    monthly: 'price_monthly_test',
    yearly: 'price_yearly_test',
  },
};

function price(planType) {
  return {
    id: config.prices[planType],
    livemode: false,
    active: true,
    unit_amount: planType === 'monthly' ? 1000 : 9900,
    currency: 'usd',
    recurring: {
      interval: planType === 'monthly' ? 'month' : 'year',
      interval_count: 1,
    },
  };
}

test('Stripe configuration rejects missing credentials and live-mode secret keys', () => {
  assert.equal(getStripeConfiguration({}).enabled, false);
  assert.match(getStripeConfiguration({}).reason, /STRIPE_SECRET_KEY/);
  assert.equal(getStripeConfiguration({
    STRIPE_SECRET_KEY: 'sk_live_do_not_use',
    STRIPE_WEBHOOK_SECRET: 'whsec_test',
    STRIPE_MONTHLY_PRICE_ID: 'price_1UZY35Jw8xtfdOGx7F9NBoa7',
    STRIPE_YEARLY_PRICE_ID: 'price_1UZY46Jw8xtfdOGxxGEApHml',
  }).enabled, false);
});

test('configured plans require active USD test-mode recurring prices', () => {
  assert.equal(validatePrice(price('monthly'), 'monthly', config).id, 'price_monthly_test');
  assert.throws(() => validatePrice({ ...price('monthly'), unit_amount: 999 }, 'monthly', config), /active USD test-mode month recurring price/);
  assert.throws(() => validatePrice({ ...price('yearly'), livemode: true }, 'yearly', config), /test-mode/);
  assert.throws(() => validatePrice({ ...price('monthly'), recurring: null }, 'monthly', config), /test-mode/);
});

test('plan catalog displays configured amounts but keeps checkout disabled when Stripe cannot verify Price IDs', async () => {
  const { getStripePlanCatalog } = require('../src/services/stripeBillingService');
  const catalog = await getStripePlanCatalog({
    config,
    stripe: { prices: { retrieve: async () => { throw new Error('Stripe resource missing'); } } },
  });
  assert.deepEqual(catalog.plans.map(({ planType, amountMinor, currency }) => ({ planType, amountMinor, currency })), [
    { planType: 'monthly', amountMinor: 1000, currency: 'USD' },
    { planType: 'yearly', amountMinor: 9900, currency: 'USD' },
  ]);
  assert.equal(catalog.recurringCheckoutEnabled, false);
  assert.match(catalog.checkoutDisabledReason, /could not verify/i);
});

test('monthly and yearly Checkout sessions use only their configured server Price IDs', async (t) => {
  t.mock.method(User, 'findById', () => ({
    select() {
      return { lean: async () => ({ name: 'Test User', email: 'user@example.test' }) };
    },
  }));
  t.mock.method(Subscription, 'findOne', () => ({ lean: async () => null }));
  const checkoutRequests = [];
  const stripe = {
    prices: { retrieve: async (id) => price(id === config.prices.monthly ? 'monthly' : 'yearly') },
    checkout: {
      sessions: {
        create: async (request) => {
          checkoutRequests.push(request);
          return { url: 'https://checkout.stripe.test/session', livemode: false };
        },
      },
    },
  };

  for (const planType of ['monthly', 'yearly']) {
    const result = await createCheckoutSession(userId, planType, { stripe, config });
    assert.equal(result.url, 'https://checkout.stripe.test/session');
  }
  assert.deepEqual(checkoutRequests.map((request) => request.line_items[0].price), [
    config.prices.monthly,
    config.prices.yearly,
  ]);
  assert.ok(checkoutRequests.every((request) => request.mode === 'subscription'));
  assert.ok(checkoutRequests.every((request) => request.line_items[0].quantity === 1));
  assert.ok(checkoutRequests.every((request) => request.metadata.appUserId === userId));
});

test('completed paid Checkout sessions sync only to their authenticated owner', async (t) => {
  const updates = [];
  t.mock.method(Subscription, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(Subscription, 'findOneAndUpdate', async (_query, update) => {
    updates.push(update.$set);
    return update.$set;
  });
  t.mock.method(User, 'exists', async () => ({ _id: userId }));
  const stripe = {
    checkout: {
      sessions: {
        retrieve: async (id) => ({
          id,
          livemode: false,
          mode: 'subscription',
          status: 'complete',
          payment_status: 'paid',
          client_reference_id: userId,
          metadata: { appUserId: userId },
          customer: 'cus_test_123',
          subscription: 'sub_test_123',
        }),
      },
    },
    subscriptions: {
      retrieve: async () => ({
        id: 'sub_test_123',
        livemode: false,
        status: 'active',
        customer: 'cus_test_123',
        metadata: { appUserId: userId },
        start_date: 1793900000,
        current_period_start: 1794000000,
        current_period_end: 1796592000,
        items: { data: [{ quantity: 1, price: price('monthly') }] },
      }),
    },
  };

  assert.deepEqual(await completeCheckoutSession(userId, 'cs_test_session123', { stripe, config }), { synced: true });
  assert.equal(updates.length, 1);
  assert.equal(updates[0].planType, 'monthly');
  assert.equal(updates[0].status, 'active');
  await assert.rejects(completeCheckoutSession('1123456789abcdef01234567', 'cs_test_session123', { stripe, config }), {
    code: 'STRIPE_CHECKOUT_SESSION_MISMATCH',
  });
});

test('unpaid, live-mode, and malformed Checkout sessions never sync Pro', async () => {
  const baseSession = {
    id: 'cs_test_session123',
    livemode: false,
    mode: 'subscription',
    status: 'complete',
    payment_status: 'unpaid',
    client_reference_id: userId,
    metadata: { appUserId: userId },
    customer: 'cus_test_123',
    subscription: 'sub_test_123',
  };
  const stripe = {
    checkout: { sessions: { retrieve: async () => baseSession } },
    subscriptions: { retrieve: async () => { throw new Error('Must not retrieve an unpaid subscription'); } },
  };

  assert.deepEqual(await completeCheckoutSession(userId, 'cs_test_session123', { stripe, config }), { synced: false });
  await assert.rejects(completeCheckoutSession(userId, 'not-a-test-session', { stripe, config }), {
    code: 'STRIPE_CHECKOUT_SESSION_INVALID',
  });
  await assert.rejects(completeCheckoutSession(userId, 'cs_test_session123', {
    stripe: { checkout: { sessions: { retrieve: async () => ({ ...baseSession, livemode: true }) } } },
    config,
  }), { code: 'STRIPE_LIVE_EVENT_REJECTED' });
});

test('expired or unavailable Checkout sessions never create a subscription', async (t) => {
  let upserts = 0;
  t.mock.method(Subscription, 'findOneAndUpdate', async () => { upserts += 1; });
  const expiredSession = {
    id: 'cs_test_session123',
    livemode: false,
    mode: 'subscription',
    status: 'expired',
    payment_status: 'unpaid',
    client_reference_id: userId,
    metadata: { appUserId: userId },
  };
  await assert.deepEqual(
    await completeCheckoutSession(userId, expiredSession.id, {
      stripe: { checkout: { sessions: { retrieve: async () => expiredSession } } },
      config,
    }),
    { synced: false },
  );
  await assert.rejects(completeCheckoutSession(userId, 'cs_test_missing123', {
    stripe: { checkout: { sessions: { retrieve: async () => { throw new Error('Stripe unavailable'); } } } },
    config,
  }), { code: 'STRIPE_CHECKOUT_SESSION_UNAVAILABLE' });
  assert.equal(upserts, 0);
});

test('Checkout verification rejects an unconfigured Price and a Test/Live mismatch', async (t) => {
  let upserts = 0;
  t.mock.method(Subscription, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(Subscription, 'findOneAndUpdate', async () => { upserts += 1; });
  t.mock.method(User, 'exists', async () => ({ _id: userId }));
  const session = {
    id: 'cs_test_session123',
    livemode: false,
    mode: 'subscription',
    status: 'complete',
    payment_status: 'paid',
    client_reference_id: userId,
    metadata: { appUserId: userId },
    customer: 'cus_test_123',
    subscription: 'sub_test_123',
  };
  const stripe = {
    checkout: { sessions: { retrieve: async () => session } },
    subscriptions: {
      retrieve: async () => ({
        id: 'sub_test_123',
        livemode: false,
        status: 'active',
        customer: 'cus_test_123',
        metadata: { appUserId: userId },
        current_period_start: 1794000000,
        current_period_end: 1796592000,
        items: { data: [{ quantity: 1, price: { ...price('monthly'), id: 'price_unconfigured' } }] },
      }),
    },
  };

  await assert.rejects(completeCheckoutSession(userId, session.id, { stripe, config }), {
    code: 'STRIPE_PRICE_UNRECOGNIZED',
  });
  await assert.rejects(completeCheckoutSession(userId, session.id, {
    stripe: { checkout: { sessions: { retrieve: async () => ({ ...session, livemode: undefined }) } } },
    config,
  }), { code: 'STRIPE_LIVE_EVENT_REJECTED' });
  assert.equal(upserts, 0);
});

test('refresh finds and syncs the latest completed paid Checkout for only its account', async (t) => {
  const updates = [];
  t.mock.method(Subscription, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(Subscription, 'findOneAndUpdate', async (_query, update) => {
    updates.push(update.$set);
    return update.$set;
  });
  t.mock.method(User, 'exists', async () => ({ _id: userId }));
  let listRequest;
  const stripe = {
    checkout: {
      sessions: {
        list: async (request) => {
          listRequest = request;
          return { has_more: false, data: [
            {
              id: 'cs_test_wrongowner',
              mode: 'subscription',
              livemode: false,
              status: 'complete',
              payment_status: 'paid',
              client_reference_id: '1123456789abcdef01234567',
              metadata: { appUserId: '1123456789abcdef01234567' },
              created: 200,
            },
            {
              id: 'cs_test_paid123',
              mode: 'subscription',
              livemode: false,
              status: 'complete',
              payment_status: 'paid',
              client_reference_id: userId,
              metadata: { appUserId: userId },
              created: 100,
            },
          ] };
        },
        retrieve: async () => ({
          id: 'cs_test_paid123',
          livemode: false,
          mode: 'subscription',
          status: 'complete',
          payment_status: 'paid',
          client_reference_id: userId,
          metadata: { appUserId: userId },
          customer: 'cus_test_123',
          subscription: 'sub_test_123',
        }),
      },
    },
    subscriptions: {
      retrieve: async () => ({
        id: 'sub_test_123',
        livemode: false,
        status: 'active',
        customer: 'cus_test_123',
        metadata: { appUserId: userId },
        current_period_start: 1794000000,
        current_period_end: 1796592000,
        items: { data: [{ quantity: 1, price: price('monthly') }] },
      }),
    },
  };

  assert.deepEqual(await refreshCheckoutSubscription(userId, { stripe, config }), { synced: true });
  assert.equal(listRequest.status, 'complete');
  assert.equal(listRequest.limit, 100);
  assert.equal(Number.isInteger(listRequest.created.gte), true);
  assert.equal('client_reference_id' in listRequest, false);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].planType, 'monthly');
});

test('refresh reports configuration and safe Stripe API failures', async () => {
  await assert.rejects(refreshCheckoutSubscription(userId, {
    stripe: {},
    config: { enabled: false, reason: 'Stripe configuration is incomplete.' },
  }), {
    code: 'STRIPE_NOT_CONFIGURED',
    message: 'Stripe configuration is incomplete.',
  });
  await assert.rejects(refreshCheckoutSubscription(userId, {
    stripe: { checkout: { sessions: { list: async () => {
      throw Object.assign(new Error('private Stripe response'), {
        type: 'StripeAuthenticationError',
        code: 'invalid_api_key',
        statusCode: 401,
      });
    } } } },
    config,
  }), {
    code: 'STRIPE_AUTHENTICATION_FAILED',
    message: 'Stripe rejected the configured Test-mode API key. Verify the backend key and restart the API.',
  });
});

test('subscription webhooks synchronize the latest Stripe state to the matching account', async (t) => {
  const updated = [];
  const canonicalSubscription = {
    id: 'sub_test_123',
    livemode: false,
    status: 'active',
    customer: 'cus_test_123',
    metadata: { appUserId: userId },
    start_date: 1793900000,
    current_period_start: 1794000000,
    current_period_end: 1796592000,
    cancel_at_period_end: false,
    items: { data: [{ quantity: 1, price: price('monthly') }] },
  };
  t.mock.method(Subscription, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(Subscription, 'findOneAndUpdate', async (_query, update) => {
    updated.push(update.$set);
    return update.$set;
  });
  t.mock.method(User, 'exists', async () => ({ _id: userId }));
  let retrievedId;
  const stripe = {
    subscriptions: {
      retrieve: async (id) => {
        retrievedId = id;
        return canonicalSubscription;
      },
    },
  };
  await processStripeEvent({
    type: 'customer.subscription.updated',
    data: { object: { id: canonicalSubscription.id, status: 'past_due' } },
  }, stripe, config);

  assert.equal(retrievedId, canonicalSubscription.id);
  assert.equal(updated.length, 1);
  assert.equal(updated[0].status, 'active');
  assert.equal(updated[0].planType, 'monthly');
  assert.equal(updated[0].billingInterval, 'month');
  assert.equal(updated[0].providerCustomerId, 'cus_test_123');
  assert.equal(updated[0].startedAt.toISOString(), new Date(1793900000 * 1000).toISOString());
  assert.equal(updated[0].currentPeriodStart.toISOString(), new Date(1794000000 * 1000).toISOString());
  assert.equal(updated[0].currentPeriodEnd.toISOString(), new Date(1796592000 * 1000).toISOString());
});

test('subscription cancellation and payment-failure events sync current Stripe status idempotently', async (t) => {
  const updates = [];
  t.mock.method(Subscription, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(Subscription, 'findOneAndUpdate', async (filter, update, options) => {
    updates.push({ filter, update: update.$set, options });
    return update.$set;
  });
  t.mock.method(User, 'exists', async () => ({ _id: userId }));
  const states = {
    'sub_canceled': 'canceled',
    'sub_past_due': 'past_due',
  };
  const stripe = {
    subscriptions: {
      retrieve: async (id) => ({
        id,
        livemode: false,
        status: states[id],
        customer: 'cus_test_123',
        metadata: { appUserId: userId },
        current_period_start: 1794000000,
        current_period_end: 1796592000,
        items: { data: [{ quantity: 1, price: price('monthly') }] },
      }),
    },
  };
  await processStripeEvent({
    type: 'customer.subscription.deleted',
    data: { object: { id: 'sub_canceled' } },
  }, stripe, config);
  await processStripeEvent({
    type: 'invoice.payment_failed',
    data: { object: { subscription: 'sub_past_due' } },
  }, stripe, config);

  assert.deepEqual(updates.map(({ update }) => update.status), ['canceled', 'past_due']);
  assert.ok(updates.every(({ options }) => options.upsert === true));
  assert.deepEqual(updates.map(({ filter }) => filter), [
    { provider: 'stripe', providerSubscriptionId: 'sub_canceled' },
    { provider: 'stripe', providerSubscriptionId: 'sub_past_due' },
  ]);
});

test('subscription synchronization uses a stable upsert key for repeated verification', async (t) => {
  const updates = [];
  t.mock.method(Subscription, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(Subscription, 'findOneAndUpdate', async (filter, update, options) => {
    updates.push({ filter, update: update.$set, options });
    return update.$set;
  });
  t.mock.method(User, 'exists', async () => ({ _id: userId }));
  const subscription = {
    id: 'sub_test_idempotent',
    livemode: false,
    status: 'active',
    customer: 'cus_test_123',
    metadata: { appUserId: userId },
    current_period_start: 1794000000,
    current_period_end: 1796592000,
    items: { data: [{ quantity: 1, price: price('monthly') }] },
  };
  await syncStripeSubscription(subscription, { stripe: {}, config });
  await syncStripeSubscription(subscription, { stripe: {}, config });

  assert.equal(updates.length, 2);
  assert.deepEqual(updates[0].filter, updates[1].filter);
  assert.deepEqual(updates[0].filter, {
    provider: 'stripe',
    providerSubscriptionId: subscription.id,
  });
  assert.ok(updates.every(({ options }) => options.upsert === true));
});

test('checkout completion rejects a Stripe customer that does not match the stored account', async (t) => {
  t.mock.method(Subscription, 'findOne', () => ({
    lean: async () => ({
      userId: { toString: () => userId },
      providerCustomerId: 'cus_stored_for_user',
    }),
  }));
  t.mock.method(User, 'exists', async () => ({ _id: userId }));
  const stripe = {
    subscriptions: {
      retrieve: async () => ({
        id: 'sub_test_123',
        livemode: false,
        status: 'active',
        customer: 'cus_different',
        metadata: { appUserId: userId },
        current_period_start: 1794000000,
        current_period_end: 1796592000,
        items: { data: [{ quantity: 1, price: price('monthly') }] },
      }),
    },
  };
  await assert.rejects(processStripeEvent({
    type: 'checkout.session.completed',
    data: {
      object: {
        livemode: false,
        mode: 'subscription',
        status: 'complete',
        payment_status: 'paid',
        subscription: 'sub_test_123',
        customer: 'cus_stored_for_user',
        client_reference_id: userId,
        metadata: { appUserId: userId },
      },
    },
  }, stripe, config), { code: 'STRIPE_CUSTOMER_MISMATCH' });
});

test('webhook signatures are verified and completed event IDs are idempotent', async (t) => {
  const environment = {
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_MONTHLY_PRICE_ID: process.env.STRIPE_MONTHLY_PRICE_ID,
    STRIPE_YEARLY_PRICE_ID: process.env.STRIPE_YEARLY_PRICE_ID,
  };
  t.after(() => {
    for (const [name, value] of Object.entries(environment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  Object.assign(process.env, {
    STRIPE_SECRET_KEY: config.secretKey,
    STRIPE_WEBHOOK_SECRET: config.webhookSecret,
    STRIPE_MONTHLY_PRICE_ID: config.prices.monthly,
    STRIPE_YEARLY_PRICE_ID: config.prices.yearly,
  });

  let receipt = null;
  let creates = 0;
  t.mock.method(StripeWebhookEvent, 'findOne', async () => receipt);
  t.mock.method(StripeWebhookEvent, 'create', async (value) => {
    creates += 1;
    receipt = { ...value, processedAt: null };
    return receipt;
  });
  t.mock.method(StripeWebhookEvent, 'updateOne', async (_query, update) => {
    receipt = { ...receipt, ...update.$set };
  });
  t.mock.method(StripeWebhookEvent, 'deleteOne', async () => {
    receipt = null;
  });

  const rawBody = Buffer.from(JSON.stringify({
    id: 'evt_test_duplicate',
    object: 'event',
    api_version: '2023-10-16',
    created: Math.floor(Date.now() / 1000),
    data: { object: { id: 'cus_test_123', object: 'customer' } },
    livemode: false,
    pending_webhooks: 1,
    request: null,
    type: 'customer.created',
  }));
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = crypto.createHmac('sha256', config.webhookSecret)
    .update(`${timestamp}.${rawBody.toString()}`)
    .digest('hex');
  const signature = `t=${timestamp},v1=${digest}`;

  await assert.rejects(
    handleStripeWebhook(rawBody, 't=0,v1=invalid'),
    { status: 400, code: 'STRIPE_SIGNATURE_INVALID' },
  );
  await assert.rejects(
    handleStripeWebhook(rawBody, undefined),
    { status: 400, code: 'STRIPE_SIGNATURE_INVALID' },
  );
  assert.deepEqual(await handleStripeWebhook(rawBody, signature), { received: true, duplicate: false });
  assert.deepEqual(await handleStripeWebhook(rawBody, signature), { received: true, duplicate: true });
  assert.equal(creates, 1);
});

test('verified checkout webhook persists its receipt and subscription exactly once', async (t) => {
  const environment = {
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_MONTHLY_PRICE_ID: process.env.STRIPE_MONTHLY_PRICE_ID,
    STRIPE_YEARLY_PRICE_ID: process.env.STRIPE_YEARLY_PRICE_ID,
  };
  t.after(() => {
    for (const [name, value] of Object.entries(environment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  Object.assign(process.env, {
    STRIPE_SECRET_KEY: config.secretKey,
    STRIPE_WEBHOOK_SECRET: config.webhookSecret,
    STRIPE_MONTHLY_PRICE_ID: config.prices.monthly,
    STRIPE_YEARLY_PRICE_ID: config.prices.yearly,
  });

  const event = {
    id: 'evt_test_checkout_processed',
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        livemode: false,
        mode: 'subscription',
        status: 'complete',
        payment_status: 'paid',
        subscription: 'sub_test_checkout_processed',
        customer: 'cus_test_checkout_processed',
        client_reference_id: userId,
        metadata: { appUserId: userId },
      },
    },
  };
  const canonicalSubscription = {
    id: 'sub_test_checkout_processed',
    livemode: false,
    status: 'active',
    customer: 'cus_test_checkout_processed',
    metadata: { appUserId: userId },
    current_period_start: 1794000000,
    current_period_end: 1796592000,
    items: { data: [{ quantity: 1, price: price('monthly') }] },
  };
  let receipt = null;
  let receiptCreates = 0;
  const receiptUpdates = [];
  const subscriptionUpdates = [];
  t.mock.method(StripeWebhookEvent, 'findOne', async () => receipt);
  t.mock.method(StripeWebhookEvent, 'create', async (value) => {
    receiptCreates += 1;
    receipt = { ...value, processedAt: null };
    return receipt;
  });
  t.mock.method(StripeWebhookEvent, 'updateOne', async (_query, update) => {
    receipt = { ...receipt, ...update.$set };
    receiptUpdates.push(update.$set);
  });
  t.mock.method(StripeWebhookEvent, 'deleteOne', async () => { receipt = null; });
  t.mock.method(Subscription, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(Subscription, 'findOneAndUpdate', async (_query, update, options) => {
    subscriptionUpdates.push({ update: update.$set, options });
    return update.$set;
  });
  t.mock.method(User, 'exists', async () => ({ _id: userId }));

  const stripe = {
    webhooks: {
      constructEvent: (_body, signature, webhookSecret) => {
        assert.equal(signature, 'signature-test');
        assert.equal(webhookSecret, config.webhookSecret);
        return event;
      },
    },
    subscriptions: { retrieve: async () => canonicalSubscription },
  };
  const body = Buffer.from('signed-event-body');

  assert.deepEqual(await handleStripeWebhook(body, 'signature-test', { stripe, config }), {
    received: true,
    duplicate: false,
  });
  assert.deepEqual(await handleStripeWebhook(body, 'signature-test', { stripe, config }), {
    received: true,
    duplicate: true,
  });
  assert.equal(receiptCreates, 1);
  assert.equal(receiptUpdates.length, 1);
  assert.equal(receipt.eventType, 'checkout.session.completed');
  assert.ok(receipt.processedAt instanceof Date);
  assert.equal(subscriptionUpdates.length, 1);
  assert.equal(subscriptionUpdates[0].update.planType, 'monthly');
  assert.equal(subscriptionUpdates[0].update.status, 'active');
  assert.equal(subscriptionUpdates[0].options.upsert, true);
});
