const ApiError = require('../errors/ApiError');
const {
  getStripe,
  getStripeConfiguration,
  getStripePlanCatalog,
  getSubscriptionPeriod,
  getSubscriptionPrice,
  validatePrice,
} = require('./stripeBillingService');
const { callSupabaseRpc, requestSupabase } = require('./supabaseBackend');
const { planDefinitions } = require('../config/subscriptionPlans');

const RETURN_URL = 'customstudio://subscription-return';
const PLAN_TYPES = new Set(planDefinitions.map((plan) => plan.planType));
const SUPPORTED_STATUSES = new Set([
  'active',
  'past_due',
  'canceled',
  'incomplete',
  'incomplete_expired',
  'trialing',
  'unpaid',
  'paused',
]);
const SUBSCRIPTION_EVENT_TYPES = new Set([
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
]);

function logStripeFailure(stage, error) {
  const context = { stage };
  if (typeof error?.type === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(error.type)) {
    context.errorType = error.type;
  }
  if (typeof error?.code === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(error.code)) {
    context.errorCode = error.code;
  }
  if (Number.isInteger(error?.statusCode)) context.status = error.statusCode;
  console.warn('[stripe] API request failed', context);
}

function createSupabaseStore({ env = process.env, fetchImpl = global.fetch } = {}) {
  return {
    async select(path) {
      const { data } = await requestSupabase(path, { env, fetchImpl });
      return Array.isArray(data) ? data : [];
    },
    async insert(path, body, prefer = 'return=representation') {
      const { data } = await requestSupabase(path, {
        method: 'POST',
        body,
        prefer,
        env,
        fetchImpl,
      });
      return data;
    },
    async rpc(name, args) {
      const { data } = await callSupabaseRpc(name, args, { env, fetchImpl });
      return data;
    },
  };
}

function getStore(options = {}) {
  return options.store || createSupabaseStore({
    env: options.env || process.env,
    fetchImpl: options.fetchImpl,
  });
}

function getDependencies(options = {}) {
  const env = options.env || process.env;
  const config = options.config || getStripeConfiguration(env);
  if (!config.enabled) {
    throw new ApiError(503, 'STRIPE_NOT_CONFIGURED', config.reason);
  }
  return {
    env,
    config,
    stripe: options.stripe || getStripe(),
    store: options.store || createSupabaseStore({ env, fetchImpl: options.fetchImpl }),
    now: options.now || (() => new Date()),
  };
}

function getPlanType(subscription, config) {
  const price = getSubscriptionPrice(subscription);
  const planType = Object.keys(config.prices).find((key) => config.prices[key] === price.id);
  if (!planType) {
    throw new ApiError(400, 'STRIPE_PRICE_UNRECOGNIZED', 'The Stripe subscription price is not configured for this application.');
  }
  return { price, planType };
}

async function findCustomerByUser(userId, store) {
  const query = new URLSearchParams({
    select: 'user_id,stripe_customer_id',
    user_id: `eq.${userId}`,
    limit: '1',
  });
  return (await store.select(`stripe_customers?${query}`))[0] || null;
}

async function findCustomerByStripeId(customerId, store) {
  const query = new URLSearchParams({
    select: 'user_id,stripe_customer_id',
    stripe_customer_id: `eq.${customerId}`,
    limit: '1',
  });
  return (await store.select(`stripe_customers?${query}`))[0] || null;
}

async function saveStripeCustomerMapping(userId, customerId, store, { replace = false } = {}) {
  const query = new URLSearchParams({ on_conflict: 'user_id' });
  await store.insert(`stripe_customers?${query}`, {
    user_id: userId,
    stripe_customer_id: customerId,
  }, `${replace ? 'resolution=merge-duplicates' : 'resolution=ignore-duplicates'},return=representation`);
  const saved = await findCustomerByUser(userId, store);
  if (!saved || saved.stripe_customer_id !== customerId) {
    throw new ApiError(409, 'STRIPE_CUSTOMER_MAPPING_CONFLICT', 'The Stripe customer mapping could not be verified.');
  }
  return saved.stripe_customer_id;
}

async function getOrCreateStripeCustomer(user, { stripe, store }) {
  const existing = await findCustomerByUser(user.id, store);
  let replaceMapping = false;
  if (existing) {
    let customer;
    try {
      customer = await stripe.customers.retrieve(existing.stripe_customer_id);
    } catch (error) {
      if (error?.code !== 'resource_missing') {
        logStripeFailure('customer_lookup', error);
        throw new ApiError(503, 'STRIPE_CUSTOMER_LOOKUP_FAILED', 'Stripe could not verify the account customer mapping. Try again later.');
      }
      replaceMapping = true;
    }
    if (customer && !customer.deleted) {
      if (customer.livemode !== false
        || (customer.metadata?.appUserId && customer.metadata.appUserId !== user.id)) {
        throw new ApiError(409, 'STRIPE_CUSTOMER_MAPPING_CONFLICT', 'The Stripe customer mapping could not be verified.');
      }
      return existing.stripe_customer_id;
    }
    replaceMapping = true;
  }
  if (!user.email) {
    throw new ApiError(400, 'ACCOUNT_EMAIL_REQUIRED', 'A verified email address is required for Stripe checkout.');
  }

  let matches;
  try {
    matches = await stripe.customers.search({
      query: `metadata['appUserId']:'${user.id}'`,
      limit: 2,
    });
  } catch (error) {
    logStripeFailure('customer_search', error);
    throw new ApiError(503, 'STRIPE_CUSTOMER_LOOKUP_FAILED', 'Stripe could not verify the account customer mapping. Try again later.');
  }
  const matchingCustomers = (matches?.data || []).filter((customer) => customer.metadata?.appUserId === user.id);
  if (matchingCustomers.length > 1) {
    throw new ApiError(409, 'STRIPE_CUSTOMER_MAPPING_AMBIGUOUS', 'More than one Stripe customer is associated with this account. Contact support before checkout.');
  }
  if (matchingCustomers.length === 1) {
    const [existingCustomer] = matchingCustomers;
    if (existingCustomer.livemode !== false || existingCustomer.deleted) {
      throw new ApiError(409, 'STRIPE_CUSTOMER_MAPPING_CONFLICT', 'The Stripe customer mapping could not be verified.');
    }
    return saveStripeCustomerMapping(user.id, existingCustomer.id, store, { replace: replaceMapping });
  }

  let customer;
  try {
    customer = await stripe.customers.create({
      email: user.email,
      name: user.user_metadata?.name || undefined,
      metadata: { appUserId: user.id },
    }, {
      idempotencyKey: `customstudio-supabase-customer-${user.id}`,
    });
  } catch (error) {
    logStripeFailure('customer_create', error);
    throw new ApiError(502, 'STRIPE_CUSTOMER_CREATE_FAILED', 'Stripe could not prepare the account for checkout. Try again later.');
  }
  if (!customer?.id || customer.deleted || customer.livemode === true) {
    throw new ApiError(502, 'STRIPE_CUSTOMER_CREATE_FAILED', 'Stripe did not return a valid Test-mode customer.');
  }

  if (customer.metadata?.appUserId !== user.id) {
    throw new ApiError(502, 'STRIPE_CUSTOMER_CREATE_FAILED', 'Stripe did not confirm the customer account metadata.');
  }
  return saveStripeCustomerMapping(user.id, customer.id, store, { replace: replaceMapping });
}

async function getAccountEntitlements(userId, options = {}) {
  const store = getStore(options);
  return store.rpc('get_server_entitlements', { p_user_id: userId });
}

async function getStripePlanCatalogForClient(options = {}) {
  return getStripePlanCatalog({
    config: options.config || getStripeConfiguration(options.env || process.env),
    stripe: options.stripe,
  });
}

async function createCheckoutSession(user, planType, options = {}) {
  const dependencies = getDependencies(options);
  const { stripe, config, store } = dependencies;
  if (!user.email || !(user.email_confirmed_at || user.confirmed_at)) {
    throw new ApiError(403, 'EMAIL_NOT_CONFIRMED', 'Confirm your account email before starting a subscription.');
  }
  if (!PLAN_TYPES.has(planType)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Select a valid subscription plan.');
  }

  const query = new URLSearchParams({
    select: 'provider_subscription_id,status,current_period_end',
    user_id: `eq.${user.id}`,
    status: 'in.(active,past_due,canceled,trialing,unpaid,paused)',
    or: `(current_period_end.gt.${dependencies.now().toISOString()},current_period_end.is.null)`,
    limit: '1',
  });
  if ((await store.select(`subscriptions?${query}`)).length) {
    throw new ApiError(409, 'SUBSCRIPTION_EXISTS', 'Manage your existing Stripe subscription instead of starting another checkout.');
  }

  let price;
  try {
    price = validatePrice(await stripe.prices.retrieve(config.prices[planType]), planType, config);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logStripeFailure('price_lookup', error);
    throw new ApiError(503, 'STRIPE_PRICE_LOOKUP_FAILED', 'Stripe could not verify the configured Test-mode Price.');
  }
  const customerId = await getOrCreateStripeCustomer(user, dependencies);

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: price.id, quantity: 1 }],
      client_reference_id: user.id,
      metadata: { appUserId: user.id, planType },
      subscription_data: { metadata: { appUserId: user.id, planType } },
      success_url: `${RETURN_URL}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${RETURN_URL}?cancelled=1`,
    });
  } catch (error) {
    logStripeFailure('checkout_session_create', error);
    throw new ApiError(502, 'STRIPE_CHECKOUT_FAILED', 'Stripe could not start checkout. Try again later.');
  }
  if (!session?.url || session.livemode !== false) {
    throw new ApiError(502, 'STRIPE_CHECKOUT_FAILED', 'Stripe did not return a valid Test-mode Checkout URL.');
  }
  return { url: session.url };
}

async function syncStripeSubscription(subscription, {
  stripe,
  store,
  config,
  now,
  eventId,
  eventType,
  eventObservedAt,
}) {
  if (!subscription || subscription.livemode !== false) {
    throw new ApiError(400, 'STRIPE_LIVE_EVENT_REJECTED', 'Live-mode Stripe subscriptions are not accepted.');
  }
  let { price, planType } = getPlanType(subscription, config);
  if (price.unit_amount === undefined || price.recurring === undefined) {
    try {
      price = await stripe.prices.retrieve(price.id);
    } catch (error) {
      logStripeFailure('subscription_price_lookup', error);
      throw new ApiError(503, 'STRIPE_PRICE_LOOKUP_FAILED', 'Stripe could not verify the subscription Price.');
    }
    ({ planType } = getPlanType({ ...subscription, items: { data: [{ ...subscription.items.data[0], price }] } }, config));
  }
  validatePrice(price, planType, config);
  if (!SUPPORTED_STATUSES.has(subscription.status)) {
    throw new ApiError(400, 'STRIPE_STATUS_UNSUPPORTED', 'The Stripe subscription status is not supported.');
  }

  const customerId = typeof subscription.customer === 'string'
    ? subscription.customer
    : subscription.customer?.id;
  if (!customerId) throw new ApiError(400, 'STRIPE_CUSTOMER_MISMATCH', 'The Stripe subscription has no customer.');
  const mapping = await findCustomerByStripeId(customerId, store);
  if (!mapping) throw new ApiError(404, 'STRIPE_CUSTOMER_NOT_MAPPED', 'The Stripe customer is not linked to a Supabase account.');
  const userId = mapping.user_id;
  const metadataUserId = subscription.metadata?.appUserId;
  if (metadataUserId && metadataUserId !== userId) {
    throw new ApiError(409, 'STRIPE_OWNERSHIP_MISMATCH', 'The Stripe subscription customer ownership could not be verified.');
  }

  const { start, end } = getSubscriptionPeriod(subscription);
  if (!start || !end || end <= start) {
    throw new ApiError(400, 'STRIPE_PERIOD_INVALID', 'The Stripe subscription billing period is invalid.');
  }
  if (typeof eventId !== 'string'
    || !/^evt_[A-Za-z0-9_]+$/.test(eventId)
    || !SUBSCRIPTION_EVENT_TYPES.has(eventType)) {
    throw new ApiError(400, 'STRIPE_EVENT_REQUIRED', 'Subscription state can only be updated from a verified Stripe event.');
  }
  const startedAt = Number.isFinite(subscription.start_date)
    ? new Date(subscription.start_date * 1000)
    : Number.isFinite(subscription.created)
      ? new Date(subscription.created * 1000)
      : start;

  return store.rpc('apply_stripe_subscription_event', {
    p_event_id: eventId,
    p_event_type: eventType,
    p_user_id: userId,
    p_customer_id: customerId,
    p_subscription_id: subscription.id,
    p_plan_type: planType,
    p_amount_minor: price.unit_amount,
    p_status: subscription.status,
    p_started_at: startedAt.toISOString(),
    p_period_start: start.toISOString(),
    p_period_end: end.toISOString(),
    p_cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    p_observed_at: (eventObservedAt || now()).toISOString(),
  });
}

async function completeCheckoutSession(user, sessionId, options = {}) {
  const dependencies = getDependencies(options);
  if (typeof sessionId !== 'string' || !/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) {
    throw new ApiError(400, 'STRIPE_CHECKOUT_SESSION_INVALID', 'The Stripe Checkout session is invalid.');
  }
  let session;
  try {
    session = await dependencies.stripe.checkout.sessions.retrieve(sessionId);
  } catch (error) {
    logStripeFailure('checkout_session_retrieve', error);
    throw new ApiError(503, 'STRIPE_CHECKOUT_SESSION_UNAVAILABLE', 'Stripe could not verify this Checkout session. Try again later.');
  }
  if (session?.livemode !== false) {
    throw new ApiError(400, 'STRIPE_LIVE_EVENT_REJECTED', 'Live-mode Stripe Checkout sessions are not accepted.');
  }
  if (session.mode !== 'subscription'
    || session.metadata?.appUserId !== user.id
    || session.client_reference_id !== user.id) {
    throw new ApiError(403, 'STRIPE_CHECKOUT_SESSION_MISMATCH', 'This Checkout session does not belong to the signed-in account.');
  }
  if (session.status !== 'complete' || session.payment_status !== 'paid') {
    return { synced: false, paymentVerified: false };
  }

  const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
  const mapping = await findCustomerByUser(user.id, dependencies.store);
  if (!customerId || mapping?.stripe_customer_id !== customerId) {
    throw new ApiError(403, 'STRIPE_CHECKOUT_SESSION_MISMATCH', 'This Checkout customer does not belong to the signed-in account.');
  }
  const subscriptionId = typeof session.subscription === 'string'
    ? session.subscription
    : session.subscription?.id;
  if (!subscriptionId) {
    throw new ApiError(400, 'STRIPE_SUBSCRIPTION_NOT_FOUND', 'Stripe did not attach a subscription to this Checkout session.');
  }
  return { synced: false, paymentVerified: true };
}

async function refreshCheckoutSubscription(user, options = {}) {
  return {
    synced: false,
    entitlements: await getAccountEntitlements(user.id, options),
  };
}

async function createCustomerPortalSession(userId, options = {}) {
  const dependencies = getDependencies(options);
  const mapping = await findCustomerByUser(userId, dependencies.store);
  if (!mapping?.stripe_customer_id) {
    throw new ApiError(404, 'STRIPE_CUSTOMER_NOT_FOUND', 'No Stripe subscription is available to manage.');
  }
  try {
    const session = await dependencies.stripe.billingPortal.sessions.create({
      customer: mapping.stripe_customer_id,
      return_url: RETURN_URL,
    });
    return { url: session.url };
  } catch (error) {
    logStripeFailure('customer_portal_create', error);
    throw new ApiError(503, 'STRIPE_PORTAL_UNAVAILABLE', 'Stripe Customer Portal is not configured. Configure it in the Stripe Dashboard and try again.');
  }
}

async function recordIgnoredEvent(event, store) {
  return store.rpc('apply_stripe_subscription_event', {
    p_event_id: event.id,
    p_event_type: event.type,
  });
}

async function processStripeEvent(event, dependencies) {
  const getResourceId = (resource) => (typeof resource === 'string' ? resource : resource?.id);
  const retrieveAndSyncEvent = async (subscriptionId, expected = null) => {
    if (!subscriptionId) return recordIgnoredEvent(event, dependencies.store);
    if (!Number.isSafeInteger(event.created) || event.created < 0) {
      throw new ApiError(400, 'STRIPE_EVENT_INVALID', 'The Stripe event timestamp is invalid.');
    }
    const eventObservedAt = new Date(event.created * 1000);
    if (!Number.isFinite(eventObservedAt.getTime())) {
      throw new ApiError(400, 'STRIPE_EVENT_INVALID', 'The Stripe event timestamp is invalid.');
    }
    let subscription;
    try {
      subscription = await dependencies.stripe.subscriptions.retrieve(subscriptionId);
    } catch (error) {
      logStripeFailure('webhook_subscription_retrieve', error);
      throw new ApiError(503, 'STRIPE_SUBSCRIPTION_UNAVAILABLE', 'Stripe could not verify the subscription. The webhook can be retried.');
    }
    if (expected) {
      if (subscription?.id !== subscriptionId) {
        throw new ApiError(400, 'STRIPE_SUBSCRIPTION_MISMATCH', 'The Stripe subscription could not be verified.');
      }
      if (getResourceId(subscription.customer) !== expected.customerId) {
        throw new ApiError(409, 'STRIPE_CUSTOMER_MISMATCH', 'The Stripe subscription customer does not match the Checkout session.');
      }
      if (subscription.metadata?.appUserId !== expected.userId
        || subscription.metadata?.planType !== expected.planType) {
        throw new ApiError(409, 'STRIPE_OWNERSHIP_MISMATCH', 'The Stripe subscription metadata does not match the Checkout session.');
      }
    }
    try {
      return await syncStripeSubscription(subscription, {
        ...dependencies,
        eventId: event.id,
        eventType: event.type,
        eventObservedAt,
      });
    } catch (error) {
      if (error.code !== 'STRIPE_CUSTOMER_NOT_MAPPED') throw error;
      return recordIgnoredEvent(event, dependencies.store);
    }
  };

  switch (event.type) {
    case 'checkout.session.completed': {
      const eventSession = event.data.object;
      if (eventSession.livemode !== false) {
        throw new ApiError(400, 'STRIPE_LIVE_EVENT_REJECTED', 'Live-mode Stripe events are not accepted.');
      }
      const sessionId = eventSession.id;
      if (typeof sessionId !== 'string' || !/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) {
        return recordIgnoredEvent(event, dependencies.store);
      }
      let session;
      try {
        session = await dependencies.stripe.checkout.sessions.retrieve(sessionId);
      } catch (error) {
        logStripeFailure('webhook_checkout_session_retrieve', error);
        throw new ApiError(503, 'STRIPE_CHECKOUT_SESSION_UNAVAILABLE', 'Stripe could not verify the Checkout session. The webhook can be retried.');
      }
      if (session?.id !== sessionId || session.livemode !== false) {
        throw new ApiError(400, 'STRIPE_CHECKOUT_SESSION_MISMATCH', 'The retrieved Checkout session does not match the signed event.');
      }
      if (eventSession.mode !== 'subscription'
        || eventSession.status !== 'complete'
        || eventSession.payment_status !== 'paid'
        || session.mode !== 'subscription'
        || session.status !== 'complete'
        || session.payment_status !== 'paid') {
        return recordIgnoredEvent(event, dependencies.store);
      }

      const eventUserId = eventSession.metadata?.appUserId;
      const userId = session.metadata?.appUserId;
      const eventPlanType = eventSession.metadata?.planType;
      const planType = session.metadata?.planType;
      if (!eventUserId || !userId || !eventPlanType || !planType) {
        return recordIgnoredEvent(event, dependencies.store);
      }
      if (eventUserId !== userId
        || eventPlanType !== planType
        || eventSession.client_reference_id !== userId
        || session.client_reference_id !== userId
        || !PLAN_TYPES.has(planType)) {
        throw new ApiError(400, 'STRIPE_USER_MISMATCH', 'The Stripe Checkout session could not be matched to its account and plan.');
      }

      const eventCustomerId = getResourceId(eventSession.customer);
      const customerId = getResourceId(session.customer);
      const eventSubscriptionId = getResourceId(eventSession.subscription);
      const subscriptionId = getResourceId(session.subscription);
      if (!eventCustomerId || !customerId || !eventSubscriptionId || !subscriptionId) {
        return recordIgnoredEvent(event, dependencies.store);
      }
      if (eventCustomerId !== customerId || eventSubscriptionId !== subscriptionId) {
        throw new ApiError(400, 'STRIPE_CHECKOUT_SESSION_MISMATCH', 'The retrieved Checkout session does not match the signed event.');
      }

      const mapping = await findCustomerByStripeId(customerId, dependencies.store);
      if (!mapping) return recordIgnoredEvent(event, dependencies.store);
      if (mapping.user_id !== userId) {
        throw new ApiError(409, 'STRIPE_OWNERSHIP_MISMATCH', 'The Stripe Checkout customer ownership could not be verified.');
      }
      return retrieveAndSyncEvent(subscriptionId, { customerId, userId, planType });
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      return retrieveAndSyncEvent(event.data.object.id);
    case 'invoice.paid':
    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      const subscriptionId = invoice.subscription
        || invoice.parent?.subscription_details?.subscription;
      return retrieveAndSyncEvent(typeof subscriptionId === 'string' ? subscriptionId : subscriptionId?.id);
    }
    default:
      return { ignored: true };
  }
}

async function handleStripeWebhook(rawBody, signature, options = {}) {
  const env = options.env || process.env;
  const config = options.config || getStripeConfiguration(env);
  if (!config.enabled) throw new ApiError(503, 'STRIPE_NOT_CONFIGURED', config.reason);
  if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string' || !signature) {
    throw new ApiError(400, 'STRIPE_SIGNATURE_INVALID', 'Stripe webhook signature is invalid.');
  }

  const stripe = options.stripe || getStripe();
  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, config.webhookSecret);
  } catch (_error) {
    throw new ApiError(400, 'STRIPE_SIGNATURE_INVALID', 'Stripe webhook signature is invalid.');
  }
  if (event.livemode !== false) {
    throw new ApiError(400, 'STRIPE_LIVE_EVENT_REJECTED', 'Live-mode Stripe events are not accepted.');
  }

  const dependencies = getDependencies({ ...options, env, config, stripe });
  const result = await processStripeEvent(event, dependencies);
  return { received: true, duplicate: result?.duplicate === true, ignored: result?.ignored === true };
}

async function reserveDownload(userId, requestId, options = {}) {
  const store = getStore(options);
  const result = await store.rpc('reserve_server_download', {
    p_user_id: userId,
    p_request_id: requestId,
  });
  if (result?.error === 'DOWNLOAD_RESERVATION_EXPIRED') {
    throw new ApiError(409, 'DOWNLOAD_RESERVATION_EXPIRED', 'This download reservation expired. Start a new export.');
  }
  return result;
}

async function finishDownload(userId, requestId, succeeded, options = {}) {
  const store = getStore(options);
  const result = await store.rpc('finish_server_download', {
    p_user_id: userId,
    p_request_id: requestId,
    p_succeeded: succeeded,
  });
  if (result?.error === 'DOWNLOAD_RESERVATION_EXPIRED') {
    throw new ApiError(409, 'DOWNLOAD_RESERVATION_EXPIRED', 'This download reservation expired. Start a new export.');
  }
  return result;
}

module.exports = {
  completeCheckoutSession,
  createCheckoutSession,
  createCustomerPortalSession,
  finishDownload,
  getAccountEntitlements,
  getStripePlanCatalogForClient,
  handleStripeWebhook,
  processStripeEvent,
  refreshCheckoutSubscription,
  reserveDownload,
  syncStripeSubscription,
};
