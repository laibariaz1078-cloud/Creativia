const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  completeCheckoutSession,
  createCheckoutSession,
  createCustomerPortalSession,
  finishDownload,
  getAccountEntitlements,
  handleStripeWebhook,
  processStripeEvent,
  refreshCheckoutSubscription,
  reserveDownload,
  syncStripeSubscription,
} = require('../src/services/supabaseBillingService');

const USER_ID = 'e3a8b7b2-7f6d-4c36-9db6-8a4c442ddab1';
const CUSTOMER_ID = 'cus_test_customstudio';
const TEST_CONFIG = {
  enabled: true,
  reason: null,
  webhookSecret: 'test-webhook-secret',
  prices: {
    monthly: 'price_test_monthly',
    yearly: 'price_test_yearly',
  },
};

function makeStore({ mapping = null, subscriptions = [], rpcResult = { applied: true } } = {}) {
  const calls = [];
  let customerMapping = mapping;
  return {
    calls,
    async select(path) {
      calls.push(['select', path]);
      if (path.startsWith('subscriptions?')) return subscriptions;
      if (path.includes(`user_id=eq.${USER_ID}`)) return customerMapping ? [customerMapping] : [];
      if (path.includes(`stripe_customer_id=eq.${CUSTOMER_ID}`)) return customerMapping ? [customerMapping] : [];
      return [];
    },
    async insert(path, body, prefer) {
      calls.push(['insert', path, body, prefer]);
      customerMapping = body;
      return [body];
    },
    async rpc(name, args) {
      calls.push(['rpc', name, args]);
      return rpcResult;
    },
  };
}

function makeStripe(overrides = {}) {
  const calls = [];
  return {
    calls,
    customers: {
      async retrieve(customerId) {
        calls.push(['customer.retrieve', customerId]);
        return {
          id: customerId,
          livemode: false,
          metadata: { appUserId: USER_ID },
        };
      },
      async search(input) {
        calls.push(['customer.search', input]);
        return { data: [] };
      },
      async create(input, options) {
        calls.push(['customer.create', input, options]);
        return { id: CUSTOMER_ID, livemode: false, metadata: input.metadata };
      },
    },
    prices: {
      async retrieve(priceId) {
        calls.push(['price.retrieve', priceId]);
        const monthly = priceId === TEST_CONFIG.prices.monthly;
        return {
          id: priceId,
          active: true,
          livemode: false,
          unit_amount: monthly ? 1000 : 9900,
          currency: 'usd',
          recurring: { interval: monthly ? 'month' : 'year', interval_count: 1 },
        };
      },
    },
    checkout: {
      sessions: {
        async create(input) {
          calls.push(['checkout.create', input]);
          return {
            id: 'cs_test_customstudio123',
            url: 'https://checkout.stripe.test/session',
            livemode: false,
          };
        },
        async retrieve(sessionId) {
          calls.push(['checkout.retrieve', sessionId]);
          return {
            id: sessionId,
            livemode: false,
            mode: 'subscription',
            metadata: { appUserId: USER_ID, planType: 'monthly' },
            client_reference_id: USER_ID,
            status: 'complete',
            payment_status: 'paid',
            customer: CUSTOMER_ID,
            subscription: 'sub_test_customstudio',
          };
        },
        async list() {
          return { data: [], has_more: false };
        },
      },
    },
    subscriptions: {
      async retrieve(subscriptionId) {
        calls.push(['subscription.retrieve', subscriptionId]);
        return {
          id: subscriptionId,
          livemode: false,
          customer: CUSTOMER_ID,
          metadata: { appUserId: USER_ID, planType: 'monthly' },
          status: 'active',
          start_date: 1794182400,
          current_period_start: 1794182400,
          current_period_end: 1796774400,
          cancel_at_period_end: false,
          items: {
            data: [{
              quantity: 1,
              price: {
                id: TEST_CONFIG.prices.monthly,
                active: true,
                livemode: false,
                unit_amount: 1000,
                currency: 'usd',
                recurring: { interval: 'month', interval_count: 1 },
              },
            }],
          },
        };
      },
    },
    billingPortal: {
      sessions: {
        async create(input) {
          calls.push(['portal.create', input]);
          return { url: 'https://billing.stripe.test/portal' };
        },
      },
    },
    webhooks: {
      constructEvent(body, signature, secret) {
        calls.push(['webhook.constructEvent', body, signature, secret]);
        if (signature !== 'test-signature') throw new Error('invalid signature');
        return overrides.event;
      },
    },
    ...overrides.stripe,
  };
}

function options(store, stripe, overrides = {}) {
  return {
    store,
    stripe,
    config: TEST_CONFIG,
    now: () => new Date('2026-11-09T00:00:00.000Z'),
    ...overrides,
  };
}

function checkoutCompletedEvent(session = {}) {
  return {
    id: 'evt_test_checkout_completed',
    type: 'checkout.session.completed',
    created: 1794182400,
    livemode: false,
    data: {
      object: {
        id: 'cs_test_customstudio123',
        livemode: false,
        mode: 'subscription',
        status: 'complete',
        payment_status: 'paid',
        subscription: 'sub_test_customstudio',
        customer: CUSTOMER_ID,
        client_reference_id: USER_ID,
        metadata: { appUserId: USER_ID, planType: 'monthly' },
        ...session,
      },
    },
  };
}

test('checkout creates one mapped Stripe Test customer and uses only configured plan prices', async () => {
  const store = makeStore();
  const stripe = makeStripe();
  const result = await createCheckoutSession({
    id: USER_ID,
    email: 'person@example.test',
    email_confirmed_at: '2026-11-09T00:00:00.000Z',
    user_metadata: { name: 'Test User' },
  }, 'monthly', options(store, stripe));

  assert.equal(result.url, 'https://checkout.stripe.test/session');
  const customerCreate = stripe.calls.find(([name]) => name === 'customer.create');
  assert.equal(customerCreate[1].metadata.appUserId, USER_ID);
  assert.equal(customerCreate[2].idempotencyKey, `customstudio-supabase-customer-${USER_ID}`);
  assert.deepEqual(store.calls.find(([name]) => name === 'insert')[2], {
    user_id: USER_ID,
    stripe_customer_id: CUSTOMER_ID,
  });
  const checkout = stripe.calls.find(([name]) => name === 'checkout.create')[1];
  assert.equal(checkout.customer, CUSTOMER_ID);
  assert.deepEqual(checkout.line_items, [{ price: TEST_CONFIG.prices.monthly, quantity: 1 }]);
  assert.equal(checkout.metadata.appUserId, USER_ID);
  assert.equal(checkout.client_reference_id, USER_ID);
});

test('checkout reuses a saved Stripe customer and rejects unsupported plan values', async () => {
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe();
  await assert.rejects(
    createCheckoutSession({ id: USER_ID, email: 'person@example.test', email_confirmed_at: '2026-11-09T00:00:00.000Z' }, 'arbitrary-price-id', options(store, stripe)),
    { code: 'VALIDATION_ERROR' },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'customer.create'), false);

  await createCheckoutSession({ id: USER_ID, email: 'person@example.test', email_confirmed_at: '2026-11-09T00:00:00.000Z' }, 'yearly', options(store, stripe));
  assert.equal(stripe.calls.some(([name]) => name === 'customer.create'), false);
  const checkout = stripe.calls.find(([name]) => name === 'checkout.create')[1];
  assert.equal(checkout.line_items[0].price, TEST_CONFIG.prices.yearly);
});

test('checkout repairs a missing saved Test customer mapping before creating the session', async () => {
  const store = makeStore({
    mapping: { user_id: USER_ID, stripe_customer_id: 'cus_stale_test_customer' },
  });
  const stripe = makeStripe();
  stripe.customers.retrieve = async (customerId) => {
    stripe.calls.push(['customer.retrieve', customerId]);
    const error = new Error('No such customer');
    error.code = 'resource_missing';
    throw error;
  };

  const result = await createCheckoutSession({
    id: USER_ID,
    email: 'person@example.test',
    email_confirmed_at: '2026-11-09T00:00:00.000Z',
    user_metadata: { name: 'Test User' },
  }, 'monthly', options(store, stripe));

  assert.equal(result.url, 'https://checkout.stripe.test/session');
  const replacementMapping = store.calls.find(([name]) => name === 'insert');
  assert.deepEqual(replacementMapping[2], {
    user_id: USER_ID,
    stripe_customer_id: CUSTOMER_ID,
  });
  assert.match(replacementMapping[3], /resolution=merge-duplicates/);
  assert.equal(stripe.calls.some(([name, customerId]) => name === 'customer.retrieve'
    && customerId === 'cus_stale_test_customer'), true);
  assert.equal(stripe.calls.some(([name, input, createOptions]) => name === 'customer.create'
    && input.metadata.appUserId === USER_ID
    && createOptions.idempotencyKey === `customstudio-supabase-customer-${USER_ID}`), true);
  assert.equal(stripe.calls.find(([name]) => name === 'checkout.create')[1].customer, CUSTOMER_ID);
});

test('checkout refuses to reuse a mapped Stripe customer owned by another user', async () => {
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe();
  stripe.customers.retrieve = async (customerId) => ({
    id: customerId,
    livemode: false,
    metadata: { appUserId: 'another-user' },
  });

  await assert.rejects(
    createCheckoutSession({
      id: USER_ID,
      email: 'person@example.test',
      email_confirmed_at: '2026-11-09T00:00:00.000Z',
    }, 'monthly', options(store, stripe)),
    { code: 'STRIPE_CUSTOMER_MAPPING_CONFLICT' },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'checkout.create'), false);
});

test('checkout refuses to create another subscription when one is still current', async () => {
  const store = makeStore({ subscriptions: [{ provider_subscription_id: 'sub_existing' }] });
  await assert.rejects(
    createCheckoutSession({ id: USER_ID, email: 'person@example.test', email_confirmed_at: '2026-11-09T00:00:00.000Z' }, 'monthly', options(store, makeStripe())),
    { code: 'SUBSCRIPTION_EXISTS' },
  );
});

test('Checkout return verifies ownership and Test-mode payment but never writes subscription state', async () => {
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe();
  const result = await completeCheckoutSession(
    { id: USER_ID },
    'cs_test_customstudio123',
    options(store, stripe),
  );
  assert.deepEqual(result, { synced: false, paymentVerified: true });
  assert.equal(store.calls.some(([name, procedure]) => name === 'rpc'
    && procedure === 'apply_stripe_subscription_event'), false);

  const forged = makeStripe({
    stripe: {
      checkout: {
        sessions: {
          async retrieve(id) {
            return {
              id,
              livemode: false,
              mode: 'subscription',
              metadata: { appUserId: '4a8f4eb5-60db-4fc7-8cb4-0b51cb6a92dd' },
              client_reference_id: USER_ID,
            };
          },
        },
      },
    },
  });
  await assert.rejects(
    completeCheckoutSession({ id: USER_ID }, 'cs_test_forged123', options(store, forged)),
    { code: 'STRIPE_CHECKOUT_SESSION_MISMATCH' },
  );
});

test('unpaid Checkout returns never sync or grant subscription state', async () => {
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe({
    stripe: {
      checkout: {
        sessions: {
          async retrieve(id) {
            return {
              id,
              livemode: false,
              mode: 'subscription',
              metadata: { appUserId: USER_ID },
              client_reference_id: USER_ID,
              status: 'expired',
              payment_status: 'unpaid',
              customer: CUSTOMER_ID,
              subscription: null,
            };
          },
        },
      },
    },
  });
  assert.deepEqual(
    await completeCheckoutSession({ id: USER_ID }, 'cs_test_expired123', options(store, stripe)),
    { synced: false, paymentVerified: false },
  );
  assert.equal(store.calls.some(([name, procedure]) => name === 'rpc'
    && procedure === 'apply_stripe_subscription_event'), false);
});

test('subscription synchronization maps identity from stored Stripe customer ownership', async () => {
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe();
  const subscription = await stripe.subscriptions.retrieve('sub_test_customstudio');
  delete subscription.metadata.appUserId;
  const result = await syncStripeSubscription(subscription, {
    ...options(store, stripe),
    eventId: 'evt_test_123',
    eventType: 'customer.subscription.updated',
  });
  assert.deepEqual(result, { applied: true });
  const rpc = store.calls.find(([name]) => name === 'rpc');
  assert.equal(rpc[2].p_user_id, USER_ID);
  assert.equal(rpc[2].p_event_id, 'evt_test_123');
  assert.equal(rpc[2].p_status, 'active');
});

test('subscription synchronization refuses to write without a recognized Stripe event ID and type', async () => {
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe();
  const subscription = await stripe.subscriptions.retrieve('sub_test_customstudio');
  await assert.rejects(
    syncStripeSubscription(subscription, options(store, stripe)),
    { code: 'STRIPE_EVENT_REQUIRED' },
  );
  assert.equal(store.calls.some(([name]) => name === 'rpc'), false);
});

test('subscription expiration and cancellation state is synced from the canonical Stripe subscription', async () => {
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe();
  const subscription = await stripe.subscriptions.retrieve('sub_test_customstudio');
  subscription.status = 'canceled';
  subscription.start_date = 1791504000;
  subscription.current_period_start = 1791504000;
  subscription.current_period_end = 1794182399;
  await syncStripeSubscription(subscription, {
    ...options(store, stripe),
    eventId: 'evt_test_canceled',
    eventType: 'customer.subscription.deleted',
  });
  const rpc = store.calls.find(([name]) => name === 'rpc');
  assert.equal(rpc[1], 'apply_stripe_subscription_event');
  assert.equal(rpc[2].p_user_id, USER_ID);
  assert.equal(rpc[2].p_status, 'canceled');
  assert.equal(rpc[2].p_period_end, new Date(1794182399 * 1000).toISOString());
});

test('verified invoice payment-failure webhook syncs the canonical past-due state', async () => {
  const event = {
    id: 'evt_test_payment_failed',
    type: 'invoice.payment_failed',
    created: 1794182400,
    livemode: false,
    data: { object: { subscription: 'sub_test_customstudio' } },
  };
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const subscription = await makeStripe().subscriptions.retrieve('sub_test_customstudio');
  subscription.status = 'past_due';
  const stripe = makeStripe({
    event,
    stripe: { subscriptions: { async retrieve() { return subscription; } } },
  });

  assert.deepEqual(
    await handleStripeWebhook(Buffer.from('{}'), 'test-signature', options(store, stripe)),
    { received: true, duplicate: false, ignored: false },
  );
  const update = store.calls.find(([name]) => name === 'rpc');
  assert.equal(update[1], 'apply_stripe_subscription_event');
  assert.equal(update[2].p_event_id, event.id);
  assert.equal(update[2].p_status, 'past_due');
  assert.equal(update[2].p_user_id, USER_ID);
});

test('completed Checkout webhook retrieves and verifies the canonical session and subscription before syncing', async () => {
  const event = checkoutCompletedEvent();
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe({ event });

  assert.deepEqual(
    await handleStripeWebhook(Buffer.from('signed-event-body'), 'test-signature', options(store, stripe)),
    { received: true, duplicate: false, ignored: false },
  );
  const checkoutCall = stripe.calls.find(([name]) => name === 'checkout.retrieve');
  const subscriptionCall = stripe.calls.find(([name]) => name === 'subscription.retrieve');
  const rpcCall = store.calls.find(([name]) => name === 'rpc');
  assert.equal(checkoutCall[1], event.data.object.id);
  assert.ok(stripe.calls.indexOf(checkoutCall) < stripe.calls.indexOf(subscriptionCall));
  assert.equal(subscriptionCall[1], 'sub_test_customstudio');
  assert.equal(rpcCall[1], 'apply_stripe_subscription_event');
  assert.equal(rpcCall[2].p_user_id, USER_ID);
  assert.equal(rpcCall[2].p_customer_id, CUSTOMER_ID);
  assert.equal(rpcCall[2].p_subscription_id, 'sub_test_customstudio');
  assert.equal(rpcCall[2].p_plan_type, 'monthly');
  assert.equal(rpcCall[2].p_status, 'active');
});

test('completed Checkout webhook rejects a retrieved session with a different ID without syncing', async () => {
  const event = checkoutCompletedEvent();
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe({
    event,
    stripe: {
      checkout: {
        sessions: {
          async retrieve(id) {
            stripe.calls.push(['checkout.retrieve', id]);
            return { ...checkoutCompletedEvent().data.object, id: 'cs_test_another_session' };
          },
        },
      },
    },
  });

  await assert.rejects(
    handleStripeWebhook(Buffer.from('signed-event-body'), 'test-signature', options(store, stripe)),
    { code: 'STRIPE_CHECKOUT_SESSION_MISMATCH' },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'subscription.retrieve'), false);
  assert.equal(store.calls.some(([name]) => name === 'rpc'), false);
});

test('completed Checkout webhook rejects signed-event metadata that differs from the canonical session', async () => {
  const event = checkoutCompletedEvent({
    metadata: { appUserId: '4a8f4eb5-60db-4fc7-8cb4-0b51cb6a92dd', planType: 'monthly' },
  });
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe({ event });

  await assert.rejects(
    handleStripeWebhook(Buffer.from('signed-event-body'), 'test-signature', options(store, stripe)),
    { code: 'STRIPE_USER_MISMATCH' },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'subscription.retrieve'), false);
  assert.equal(store.calls.some(([name]) => name === 'rpc'), false);
});

test('unpaid canonical Checkout sessions are recorded as ignored and never sync a subscription', async () => {
  const event = checkoutCompletedEvent();
  const store = makeStore({
    mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID },
    rpcResult: { duplicate: false, applied: false, ignored: true },
  });
  const stripe = makeStripe({
    event,
    stripe: {
      checkout: {
        sessions: {
          async retrieve(id) {
            stripe.calls.push(['checkout.retrieve', id]);
            return { ...checkoutCompletedEvent().data.object, payment_status: 'unpaid' };
          },
        },
      },
    },
  });

  assert.deepEqual(
    await handleStripeWebhook(Buffer.from('signed-event-body'), 'test-signature', options(store, stripe)),
    { received: true, duplicate: false, ignored: true },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'subscription.retrieve'), false);
  const rpcCall = store.calls.find(([name]) => name === 'rpc');
  assert.equal(rpcCall[2].p_subscription_id, undefined);
  assert.equal(rpcCall[2].p_user_id, undefined);
});

test('completed Checkout events without a mapped user are ignored without syncing a subscription', async () => {
  const event = checkoutCompletedEvent();
  const store = makeStore({
    rpcResult: { duplicate: false, applied: false, ignored: true },
  });
  const stripe = makeStripe({ event });

  assert.deepEqual(
    await handleStripeWebhook(Buffer.from('signed-event-body'), 'test-signature', options(store, stripe)),
    { received: true, duplicate: false, ignored: true },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'subscription.retrieve'), false);
  const rpcCall = store.calls.find(([name]) => name === 'rpc');
  assert.equal(rpcCall[2].p_subscription_id, undefined);
});

test('completed Checkout events without user metadata are ignored without syncing a subscription', async () => {
  const event = checkoutCompletedEvent({ metadata: { planType: 'monthly' } });
  const store = makeStore({
    rpcResult: { duplicate: false, applied: false, ignored: true },
  });
  const stripe = makeStripe({ event });

  assert.deepEqual(
    await handleStripeWebhook(Buffer.from('signed-event-body'), 'test-signature', options(store, stripe)),
    { received: true, duplicate: false, ignored: true },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'subscription.retrieve'), false);
  const rpcCall = store.calls.find(([name]) => name === 'rpc');
  assert.equal(rpcCall[2].p_subscription_id, undefined);
  assert.equal(rpcCall[2].p_user_id, undefined);
});

test('duplicate completed Checkout events remain idempotent after canonical verification', async () => {
  const event = checkoutCompletedEvent();
  const store = makeStore({
    mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID },
    rpcResult: { duplicate: true, applied: false },
  });
  const stripe = makeStripe({ event });

  assert.deepEqual(
    await handleStripeWebhook(Buffer.from('signed-event-body'), 'test-signature', options(store, stripe)),
    { received: true, duplicate: true, ignored: false },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'checkout.retrieve'), true);
  assert.equal(stripe.calls.some(([name]) => name === 'subscription.retrieve'), true);
  assert.equal(store.calls.filter(([name, procedure]) => name === 'rpc'
    && procedure === 'apply_stripe_subscription_event').length, 1);
});

test('webhook subscription sync rejects events without a valid creation timestamp', async () => {
  const event = {
    id: 'evt_test_missing_created',
    type: 'customer.subscription.updated',
    livemode: false,
    data: { object: { id: 'sub_test_customstudio' } },
  };
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe({ event });

  await assert.rejects(
    handleStripeWebhook(Buffer.from('signed-event-body'), 'test-signature', options(store, stripe)),
    { code: 'STRIPE_EVENT_INVALID' },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'subscription.retrieve'), false);
  assert.equal(store.calls.some(([name]) => name === 'rpc'), false);
});

test('invalid signatures prevent Checkout retrieval and any persistence', async () => {
  const event = checkoutCompletedEvent();
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe({ event });

  await assert.rejects(
    handleStripeWebhook(Buffer.from('signed-event-body'), 'invalid-signature', options(store, stripe)),
    { code: 'STRIPE_SIGNATURE_INVALID' },
  );
  assert.equal(stripe.calls.some(([name]) => name === 'checkout.retrieve'), false);
  assert.equal(store.calls.some(([name]) => name === 'rpc'), false);
});

test('out-of-order webhook payloads sync the current Stripe subscription, not stale event values', async () => {
  const defaultSubscription = await makeStripe().subscriptions.retrieve('sub_test_customstudio');
  const canonicalSubscriptions = [
    { ...defaultSubscription, status: 'canceled' },
    { ...defaultSubscription, status: 'active' },
  ];
  const stripe = makeStripe({
    stripe: {
      subscriptions: {
        async retrieve() {
          return canonicalSubscriptions.shift();
        },
      },
    },
  });
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const dependencies = { ...options(store, stripe), stripe };

  for (const [eventId, created, status] of [
    ['evt_newer', 1794182402, 'active'],
    ['evt_older', 1794182401, 'canceled'],
  ]) {
    await processStripeEvent({
      id: eventId,
      type: 'customer.subscription.updated',
      created,
      livemode: false,
      data: { object: { id: 'sub_test_customstudio', status } },
    }, dependencies);
  }

  const updates = store.calls.filter(([name, procedure]) => name === 'rpc'
    && procedure === 'apply_stripe_subscription_event');
  assert.deepEqual(updates.map(([, , args]) => args.p_event_id), ['evt_newer', 'evt_older']);
  assert.deepEqual(updates.map(([, , args]) => args.p_status), ['canceled', 'active']);
  assert.deepEqual(updates.map(([, , args]) => args.p_observed_at), [
    new Date(1794182402 * 1000).toISOString(),
    new Date(1794182401 * 1000).toISOString(),
  ]);
});

test('subscription synchronization rejects unmapped and mismatched customers', async () => {
  const stripe = makeStripe();
  const subscription = await stripe.subscriptions.retrieve('sub_test_customstudio');
  await assert.rejects(
    syncStripeSubscription(subscription, options(makeStore(), stripe)),
    { code: 'STRIPE_CUSTOMER_NOT_MAPPED' },
  );

  const mismatch = makeStore({ mapping: { user_id: '4a8f4eb5-60db-4fc7-8cb4-0b51cb6a92dd', stripe_customer_id: CUSTOMER_ID } });
  subscription.metadata.appUserId = USER_ID;
  await assert.rejects(
    syncStripeSubscription(subscription, options(mismatch, stripe)),
    { code: 'STRIPE_OWNERSHIP_MISMATCH' },
  );
});

test('webhook signature must verify and duplicate webhook events remain idempotent', async () => {
  const event = {
    id: 'evt_test_duplicate',
    type: 'customer.subscription.updated',
    created: 1794182400,
    livemode: false,
    data: { object: { id: 'sub_test_customstudio' } },
  };
  const store = makeStore({
    mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID },
    rpcResult: { duplicate: true, applied: false },
  });
  const stripe = makeStripe({ event });
  await assert.rejects(
    handleStripeWebhook(Buffer.from('{}'), 'bad-signature', options(store, stripe)),
    { code: 'STRIPE_SIGNATURE_INVALID' },
  );
  assert.deepEqual(
    await handleStripeWebhook(Buffer.from('{}'), 'test-signature', options(store, stripe)),
    { received: true, duplicate: true, ignored: false },
  );
  const signatureCheck = stripe.calls.find(([
    name,
    _body,
    signature,
  ]) => name === 'webhook.constructEvent' && signature === 'test-signature');
  assert.equal(Buffer.isBuffer(signatureCheck[1]), true);
  assert.equal(signatureCheck[2], 'test-signature');
  assert.equal(signatureCheck[3], TEST_CONFIG.webhookSecret);
});

test('unmapped legacy Stripe webhook events are acknowledged without importing MongoDB records', async () => {
  const event = {
    id: 'evt_legacy_unmapped',
    type: 'customer.subscription.updated',
    created: 1794182400,
    livemode: false,
    data: { object: { id: 'sub_legacy_mongo' } },
  };
  const store = makeStore({ rpcResult: { duplicate: false, applied: false, ignored: true } });
  const stripe = makeStripe({ event });
  const result = await processStripeEvent(event, {
    ...options(store, stripe),
    stripe,
  });
  assert.deepEqual(result, { duplicate: false, applied: false, ignored: true });
  assert.ok(store.calls.some(([name, procedure, args]) => name === 'rpc'
    && procedure === 'apply_stripe_subscription_event'
    && args.p_event_id === event.id
    && args.p_subscription_id === undefined));
});

test('portal and entitlements use the authenticated Supabase user mapping', async () => {
  const store = makeStore({ mapping: { user_id: USER_ID, stripe_customer_id: CUSTOMER_ID } });
  const stripe = makeStripe();
  assert.deepEqual(
    await createCustomerPortalSession(USER_ID, options(store, stripe)),
    { url: 'https://billing.stripe.test/portal' },
  );
  assert.deepEqual(stripe.calls.find(([name]) => name === 'portal.create')[1], {
    customer: CUSTOMER_ID,
    return_url: 'customstudio://subscription-return',
  });

  const entitlements = { plan: 'pro', usage: { downloadsRemainingThisUtcMonth: null } };
  const entitlementStore = makeStore({ rpcResult: entitlements });
  assert.deepEqual(await getAccountEntitlements(USER_ID, { store: entitlementStore }), entitlements);
  assert.equal(entitlementStore.calls[0][2].p_user_id, USER_ID);

  const freeEntitlements = {
    plan: 'free',
    limits: { savedDesigns: 5, downloadsPerUtcMonth: 10 },
  };
  const freeStore = makeStore({ rpcResult: freeEntitlements });
  assert.deepEqual(await getAccountEntitlements(USER_ID, { store: freeStore }), freeEntitlements);
  assert.equal(freeStore.calls[0][2].p_user_id, USER_ID);
});

test('download reservation and completion pass only the verified account ID to atomic RPCs', async () => {
  const store = makeStore({
    rpcResult: { requestId: 'dl-request-identifier-123', status: 'reserved', idempotent: false },
  });
  await reserveDownload(USER_ID, 'dl-request-identifier-123', { store });
  assert.deepEqual(store.calls[0], [
    'rpc',
    'reserve_server_download',
    { p_user_id: USER_ID, p_request_id: 'dl-request-identifier-123' },
  ]);
  await finishDownload(USER_ID, 'dl-request-identifier-123', true, { store });
  assert.deepEqual(store.calls[1], [
    'rpc',
    'finish_server_download',
    { p_user_id: USER_ID, p_request_id: 'dl-request-identifier-123', p_succeeded: true },
  ]);
});

test('subscription refresh reads database entitlements without retrieving Checkout sessions', async () => {
  const stripe = makeStripe();
  const entitlements = { plan: 'free', usage: { downloadsRemainingThisUtcMonth: 10 } };
  const store = makeStore({ rpcResult: entitlements });
  assert.deepEqual(
    await refreshCheckoutSubscription({ id: USER_ID }, options(store, stripe)),
    { synced: false, entitlements },
  );
  assert.deepEqual(store.calls, [['rpc', 'get_server_entitlements', { p_user_id: USER_ID }]]);
  assert.equal(stripe.calls.length, 0);
});

test('Stripe live-mode events are rejected before database updates', async () => {
  const event = {
    id: 'evt_live_rejected',
    type: 'customer.subscription.updated',
    livemode: true,
    data: { object: { id: 'sub_live' } },
  };
  const store = makeStore();
  await assert.rejects(
    handleStripeWebhook(Buffer.from('{}'), 'test-signature', options(store, makeStripe({ event }))),
    { code: 'STRIPE_LIVE_EVENT_REJECTED' },
  );
  assert.equal(store.calls.length, 0);
});
