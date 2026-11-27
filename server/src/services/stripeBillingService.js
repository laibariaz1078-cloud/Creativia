const Stripe = require('stripe');
const mongoose = require('mongoose');
const ApiError = require('../errors/ApiError');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const StripeWebhookEvent = require('../models/StripeWebhookEvent');
const { planDefinitions, getPublicSubscriptionPlans } = require('../config/subscriptionPlans');

const TEST_MODE_ERROR = 'Stripe test-mode configuration is required. Set STRIPE_SECRET_KEY to a test key.';
const RETURN_URL = 'customstudio://subscription-return';
const PLAN_BY_TYPE = Object.fromEntries(planDefinitions.map((plan) => [plan.planType, plan]));
let stripeClient;
let stripeClientKey;

function getStripeConfiguration(env = process.env) {
  const missing = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_MONTHLY_PRICE_ID', 'STRIPE_YEARLY_PRICE_ID']
    .filter((name) => !env[name]);
  if (env.STRIPE_SECRET_KEY && !env.STRIPE_SECRET_KEY.startsWith('sk_test_')) {
    return { enabled: false, reason: TEST_MODE_ERROR, missing: [] };
  }
  if (missing.length) {
    return {
      enabled: false,
      reason: `Stripe test-mode configuration is incomplete. Set: ${missing.join(', ')}.`,
      missing,
    };
  }
  return {
    enabled: true,
    reason: null,
    missing: [],
    secretKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    prices: {
      monthly: env.STRIPE_MONTHLY_PRICE_ID,
      yearly: env.STRIPE_YEARLY_PRICE_ID,
    },
  };
}

function getStripe(env = process.env) {
  const config = getStripeConfiguration(env);
  if (!config.enabled) {
    throw new ApiError(503, 'STRIPE_NOT_CONFIGURED', config.reason);
  }
  if (!stripeClient || stripeClientKey !== config.secretKey) {
    stripeClient = new Stripe(config.secretKey);
    stripeClientKey = config.secretKey;
  }
  return stripeClient;
}

function logStripeApiFailure(stage, error) {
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

function getCheckoutLookupError(error) {
  logStripeApiFailure('checkout_session_list', error);
  if (error?.statusCode === 401 || error?.code === 'invalid_api_key') {
    return new ApiError(
      503,
      'STRIPE_AUTHENTICATION_FAILED',
      'Stripe rejected the configured Test-mode API key. Verify the backend key and restart the API.',
    );
  }
  if (error?.statusCode === 404 || error?.code === 'resource_missing') {
    return new ApiError(
      503,
      'STRIPE_CHECKOUT_SESSION_NOT_FOUND',
      'Stripe could not find this Checkout session in the configured account. Confirm the Test-mode account and try again.',
    );
  }
  return new ApiError(
    503,
    'STRIPE_CHECKOUT_LOOKUP_FAILED',
    'Stripe could not check for a completed Test-mode Checkout. Check the backend connection and try again.',
  );
}

function getPricePlanType(priceId, config = getStripeConfiguration()) {
  if (!config.enabled) return null;
  return Object.keys(config.prices).find((planType) => config.prices[planType] === priceId) || null;
}

function getSubscriptionPeriod(subscription) {
  const item = subscription.items?.data?.[0];
  const start = subscription.current_period_start ?? item?.current_period_start;
  const end = subscription.current_period_end ?? item?.current_period_end;
  return {
    start: Number.isFinite(start) ? new Date(start * 1000) : null,
    end: Number.isFinite(end) ? new Date(end * 1000) : null,
  };
}

function getSubscriptionPrice(subscription) {
  const items = subscription.items?.data || [];
  if (items.length !== 1 || items[0].quantity !== 1) {
    throw new ApiError(400, 'STRIPE_SUBSCRIPTION_UNSUPPORTED', 'The Stripe subscription does not match a configured plan.');
  }
  const price = items[0].price;
  return typeof price === 'string' ? { id: price } : price;
}

async function getStripePlanCatalog({ stripe, config = getStripeConfiguration() } = {}) {
  if (!config.enabled) {
    return getPublicSubscriptionPlans({}, { checkoutDisabledReason: config.reason });
  }

  try {
    stripe = stripe || getStripe();
    const entries = await Promise.all(planDefinitions.map(async (plan) => {
      const price = await retrievePrice(stripe, plan.planType, config);
      return [plan.planType, price];
    }));
    return getPublicSubscriptionPlans(Object.fromEntries(entries), { recurringCheckoutEnabled: true });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return getPublicSubscriptionPlans({}, { checkoutDisabledReason: error.message });
  }
}

async function retrievePrice(stripe, planType, config) {
  try {
    return validatePrice(await stripe.prices.retrieve(config.prices[planType]), planType, config);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logStripeApiFailure('price_lookup', error);
    throw new ApiError(
      503,
      'STRIPE_PRICE_LOOKUP_FAILED',
      'Stripe could not verify a configured Test-mode Price. Confirm the Price ID exists in the account used by STRIPE_SECRET_KEY, then try again.',
    );
  }
}

function validatePrice(price, planType, config = getStripeConfiguration()) {
  const definition = PLAN_BY_TYPE[planType];
  const expectedInterval = definition?.interval.toLowerCase();
  if (!price
    || price.id !== config.prices[planType]
    || price.livemode !== false
    || price.active !== true
    || price.unit_amount !== definition?.amountMinor
    || price.currency !== 'usd'
    || price.recurring?.interval !== expectedInterval
    || price.recurring?.interval_count !== 1) {
    throw new ApiError(503, 'STRIPE_PRICE_INVALID', `The configured ${planType} Stripe Price is not an active USD test-mode ${expectedInterval} recurring price.`);
  }
  return price;
}

async function createCheckoutSession(userId, planType, {
  stripe = getStripe(),
  config = getStripeConfiguration(),
} = {}) {
  if (!config.enabled) throw new ApiError(503, 'STRIPE_NOT_CONFIGURED', config.reason);
  if (!PLAN_BY_TYPE[planType]) throw new ApiError(400, 'VALIDATION_ERROR', 'Select a valid subscription plan.');

  const user = await User.findById(userId).select('name email').lean();
  if (!user) throw new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.');

  const now = new Date();
  const existing = await Subscription.findOne({
    userId,
    provider: 'stripe',
    status: { $in: ['active', 'past_due', 'canceled', 'trialing', 'unpaid', 'paused'] },
    $or: [
      { currentPeriodEnd: { $gt: now } },
      { currentPeriodEnd: null },
    ],
  }).lean();
  if (existing) {
    throw new ApiError(409, 'SUBSCRIPTION_EXISTS', 'Manage your existing Stripe subscription instead of starting another checkout.');
  }

  const price = await retrievePrice(stripe, planType, config);
  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: price.id, quantity: 1 }],
      customer_email: user.email,
      client_reference_id: String(userId),
      metadata: { appUserId: String(userId), planType },
      subscription_data: { metadata: { appUserId: String(userId), planType } },
      success_url: `${RETURN_URL}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${RETURN_URL}?cancelled=1`,
    });
  } catch (error) {
    logStripeApiFailure('checkout_session_create', error);
    throw new ApiError(502, 'STRIPE_CHECKOUT_FAILED', 'Stripe could not start checkout. Try again later.');
  }
  if (!session.url || session.livemode !== false) {
    throw new ApiError(502, 'STRIPE_CHECKOUT_FAILED', 'Stripe did not return a valid test-mode checkout URL.');
  }
  return { url: session.url };
}

async function completeCheckoutSession(userId, sessionId, {
  stripe = getStripe(),
  config = getStripeConfiguration(),
} = {}) {
  if (!config.enabled) throw new ApiError(503, 'STRIPE_NOT_CONFIGURED', config.reason);
  if (typeof sessionId !== 'string' || !/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) {
    throw new ApiError(400, 'STRIPE_CHECKOUT_SESSION_INVALID', 'The Stripe Checkout session is invalid.');
  }

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (error) {
    logStripeApiFailure('checkout_session_retrieve', error);
    throw new ApiError(503, 'STRIPE_CHECKOUT_SESSION_UNAVAILABLE', 'Stripe could not verify this Checkout session. Check the backend connection and try again.');
  }
  if (!session || session.id !== sessionId) {
    throw new ApiError(400, 'STRIPE_CHECKOUT_SESSION_INVALID', 'Stripe returned a different Checkout session than requested.');
  }
  if (session.livemode !== false) {
    throw new ApiError(400, 'STRIPE_LIVE_EVENT_REJECTED', 'Live-mode Stripe Checkout sessions are not accepted.');
  }
  if (session.mode !== 'subscription'
    || session.metadata?.appUserId !== String(userId)
    || session.client_reference_id !== String(userId)) {
    throw new ApiError(403, 'STRIPE_CHECKOUT_SESSION_MISMATCH', 'This Checkout session does not belong to the signed-in account.');
  }
  if (session.status !== 'complete' || session.payment_status !== 'paid') {
    console.info('[stripe] checkout session is not paid and complete', {
      complete: session.status === 'complete',
      paid: session.payment_status === 'paid',
    });
    return { synced: false };
  }

  const subscriptionId = typeof session.subscription === 'string'
    ? session.subscription
    : session.subscription?.id;
  const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
  if (!subscriptionId || !customerId) {
    throw new ApiError(400, 'STRIPE_SUBSCRIPTION_NOT_FOUND', 'Stripe did not attach a subscription to this Checkout session.');
  }
  let subscription;
  try {
    subscription = await stripe.subscriptions.retrieve(subscriptionId);
  } catch (error) {
    logStripeApiFailure('subscription_retrieve', error);
    throw new ApiError(503, 'STRIPE_SUBSCRIPTION_UNAVAILABLE', 'Stripe could not verify the Checkout subscription. Check the backend connection and try again.');
  }
  await syncStripeSubscription(subscription, {
    stripe,
    config,
    fallbackUserId: String(userId),
    expectedCustomerId: customerId,
  });
  console.info('[stripe] checkout subscription synchronized', { verified: true });
  return { synced: true };
}

async function refreshCheckoutSubscription(userId, {
  stripe = getStripe(),
  config = getStripeConfiguration(),
} = {}) {
  if (!config.enabled) {
    throw new ApiError(503, 'STRIPE_NOT_CONFIGURED', config.reason);
  }

  const pageSize = 100;
  const maxPages = 10;
  const request = {
    status: 'complete',
    limit: pageSize,
    created: { gte: Math.floor(Date.now() / 1000) - (30 * 24 * 60 * 60) },
  };
  let startingAfter;
  try {
    for (let pageNumber = 0; pageNumber < maxPages; pageNumber += 1) {
      const sessions = await stripe.checkout.sessions.list({
        ...request,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      const session = (sessions.data || []).find((candidate) => candidate.mode === 'subscription'
        && candidate.livemode === false
        && candidate.status === 'complete'
        && candidate.payment_status === 'paid'
        && candidate.client_reference_id === String(userId)
        && candidate.metadata?.appUserId === String(userId));
      if (session) return completeCheckoutSession(userId, session.id, { stripe, config });
      if (!sessions.has_more) {
        console.info('[stripe] checkout refresh completed', { matchedSession: false });
        return { synced: false };
      }
      startingAfter = sessions.data?.at(-1)?.id;
      if (!startingAfter) break;
    }
  } catch (error) {
    throw getCheckoutLookupError(error);
  }

  console.warn('[stripe] checkout session search limit reached', { pageLimit: maxPages });
  throw new ApiError(503, 'STRIPE_CHECKOUT_LOOKUP_INCOMPLETE', 'Stripe has more completed Checkout sessions than can be checked right now. Try refreshing your plan again.');
}

async function createCustomerPortalSession(userId, { stripe = getStripe() } = {}) {
  const subscription = await Subscription.findOne({
    userId,
    provider: 'stripe',
    providerCustomerId: { $type: 'string' },
  }).sort({ updatedAt: -1 }).lean();
  if (!subscription?.providerCustomerId) {
    throw new ApiError(404, 'STRIPE_CUSTOMER_NOT_FOUND', 'No Stripe subscription is available to manage.');
  }
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: subscription.providerCustomerId,
      return_url: RETURN_URL,
    });
    return { url: session.url };
  } catch (error) {
    logStripeApiFailure('customer_portal_create', error);
    throw new ApiError(503, 'STRIPE_PORTAL_UNAVAILABLE', 'Stripe Customer Portal is not configured. Configure it in the Stripe Dashboard and try again.');
  }
}

function getInvoiceSubscriptionId(invoice) {
  const value = invoice.subscription
    || invoice.parent?.subscription_details?.subscription;
  return typeof value === 'string' ? value : value?.id || null;
}

async function resolveAppUserId(subscription, fallbackUserId, existingSubscription, expectedCustomerId) {
  const metadataUserId = subscription.metadata?.appUserId;
  if (metadataUserId && fallbackUserId && metadataUserId !== fallbackUserId) {
    throw new ApiError(400, 'STRIPE_USER_MISMATCH', 'The Stripe event user metadata did not match its checkout session.');
  }
  const userId = metadataUserId || fallbackUserId || existingSubscription?.userId?.toString();
  if (typeof userId !== 'string' || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new ApiError(400, 'STRIPE_USER_NOT_FOUND', 'The Stripe subscription could not be matched to an application user.');
  }
  if (!await User.exists({ _id: userId })) {
    throw new ApiError(400, 'STRIPE_USER_NOT_FOUND', 'The Stripe subscription could not be matched to an application user.');
  }
  if (existingSubscription && existingSubscription.userId.toString() !== userId) {
    throw new ApiError(400, 'STRIPE_USER_MISMATCH', 'The Stripe subscription is already associated with a different application user.');
  }
  const customerId = typeof subscription.customer === 'string'
    ? subscription.customer
    : subscription.customer?.id || null;
  if (existingSubscription?.providerCustomerId
    && customerId
    && existingSubscription.providerCustomerId !== customerId) {
    throw new ApiError(400, 'STRIPE_CUSTOMER_MISMATCH', 'The Stripe subscription customer does not match its stored application account.');
  }
  if (expectedCustomerId && customerId !== expectedCustomerId) {
    throw new ApiError(400, 'STRIPE_CUSTOMER_MISMATCH', 'The Stripe subscription customer did not match its checkout session.');
  }
  return userId;
}

async function syncStripeSubscription(subscription, {
  stripe = getStripe(),
  config = getStripeConfiguration(),
  fallbackUserId = null,
  expectedCustomerId = null,
} = {}) {
  if (!subscription || subscription.livemode !== false) {
    throw new ApiError(400, 'STRIPE_LIVE_EVENT_REJECTED', 'Live-mode Stripe subscriptions are not accepted.');
  }
  const price = getSubscriptionPrice(subscription);
  const planType = getPricePlanType(price.id, config);
  if (!planType) {
    throw new ApiError(400, 'STRIPE_PRICE_UNRECOGNIZED', 'The subscription price is not configured for this application.');
  }
  let canonicalPrice = price;
  if (price.unit_amount === undefined || price.recurring === undefined) {
    try {
      canonicalPrice = await stripe.prices.retrieve(price.id);
    } catch (error) {
      logStripeApiFailure('subscription_price_lookup', error);
      throw new ApiError(503, 'STRIPE_PRICE_LOOKUP_FAILED', 'Stripe could not verify the Subscription price. Check your connection and try again.');
    }
  }
  validatePrice(canonicalPrice, planType, config);
  const existing = await Subscription.findOne({
    provider: 'stripe',
    providerSubscriptionId: subscription.id,
  }).lean();
  const userId = await resolveAppUserId(subscription, fallbackUserId, existing, expectedCustomerId);
  const { start, end } = getSubscriptionPeriod(subscription);
  if (!start || !end || !Number.isFinite(end.getTime())) {
    throw new ApiError(400, 'STRIPE_PERIOD_INVALID', 'The Stripe subscription billing period is invalid.');
  }
  const statuses = new Set([
    'active',
    'past_due',
    'canceled',
    'incomplete',
    'incomplete_expired',
    'trialing',
    'unpaid',
    'paused',
  ]);
  if (!statuses.has(subscription.status)) {
    throw new ApiError(400, 'STRIPE_STATUS_UNSUPPORTED', 'The Stripe subscription status is not supported.');
  }

  return Subscription.findOneAndUpdate(
    { provider: 'stripe', providerSubscriptionId: subscription.id },
    {
      $set: {
        userId,
        planType,
        billingInterval: canonicalPrice.recurring.interval,
        amount: canonicalPrice.unit_amount / 100,
        currency: canonicalPrice.currency.toUpperCase(),
        status: subscription.status,
        provider: 'stripe',
        providerCustomerId: typeof subscription.customer === 'string'
          ? subscription.customer
          : subscription.customer?.id || null,
        startedAt: Number.isFinite(subscription.start_date)
          ? new Date(subscription.start_date * 1000)
          : Number.isFinite(subscription.created)
            ? new Date(subscription.created * 1000)
            : start,
        currentPeriodStart: start,
        currentPeriodEnd: end,
        cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
      },
    },
    { upsert: true, new: true, runValidators: true },
  );
}

async function processStripeEvent(event, stripe = getStripe(), config = getStripeConfiguration()) {
  const retrieveAndSync = async (subscriptionId, fallbackUserId = null, expectedCustomerId = null) => {
    if (!subscriptionId) return;
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    return syncStripeSubscription(subscription, { stripe, config, fallbackUserId, expectedCustomerId });
  };

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      if (session.livemode !== false) {
        throw new ApiError(400, 'STRIPE_LIVE_EVENT_REJECTED', 'Live-mode Stripe Checkout sessions are not accepted.');
      }
      if (session.mode !== 'subscription'
        || session.status !== 'complete'
        || session.payment_status !== 'paid') return;
      const metadataUserId = session.metadata?.appUserId;
      const referenceUserId = session.client_reference_id;
      if (!metadataUserId || metadataUserId !== referenceUserId) {
        throw new ApiError(400, 'STRIPE_USER_MISMATCH', 'The Stripe Checkout session could not be matched to its application account.');
      }
      const userId = metadataUserId;
      const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id || null;
      if (!customerId) {
        throw new ApiError(400, 'STRIPE_CUSTOMER_MISMATCH', 'The Stripe Checkout session has no customer to verify.');
      }
      await retrieveAndSync(
        typeof session.subscription === 'string' ? session.subscription : session.subscription?.id,
        userId,
        customerId,
      );
      return;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const subscription = event.data.object;
      await retrieveAndSync(subscription.id);
      return;
    }
    case 'invoice.paid':
    case 'invoice.payment_failed':
      await retrieveAndSync(getInvoiceSubscriptionId(event.data.object));
      return;
    default:
      return;
  }
}

async function handleStripeWebhook(rawBody, signature, {
  stripe,
  config = getStripeConfiguration(),
} = {}) {
  if (!config.enabled) throw new ApiError(503, 'STRIPE_NOT_CONFIGURED', config.reason);
  if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string' || !signature) {
    console.warn('[stripe] webhook rejected', {
      reason: 'invalid_request',
      signaturePresent: typeof signature === 'string' && Boolean(signature),
      rawBodyValid: Buffer.isBuffer(rawBody),
    });
    throw new ApiError(400, 'STRIPE_SIGNATURE_INVALID', 'Stripe webhook signature is invalid.');
  }

  stripe = stripe || getStripe();
  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, config.webhookSecret);
  } catch (_error) {
    console.warn('[stripe] webhook rejected', { reason: 'signature_verification_failed' });
    throw new ApiError(400, 'STRIPE_SIGNATURE_INVALID', 'Stripe webhook signature is invalid.');
  }
  if (event.livemode !== false) {
    console.warn('[stripe] webhook rejected', { reason: 'live_mode_event' });
    throw new ApiError(400, 'STRIPE_LIVE_EVENT_REJECTED', 'Live-mode Stripe events are not accepted.');
  }

  console.info('[stripe] webhook signature verified', { eventType: event.type });
  let receipt;
  try {
    receipt = await StripeWebhookEvent.findOne({ eventId: event.id });
  } catch (_error) {
    console.error('[stripe] webhook receipt lookup failed', { eventType: event.type });
    throw _error;
  }
  if (receipt?.processedAt) {
    console.info('[stripe] webhook already processed', { eventType: event.type });
    return { received: true, duplicate: true };
  }
  if (!receipt) {
    try {
      receipt = await StripeWebhookEvent.create({ eventId: event.id, eventType: event.type });
      console.info('[stripe] webhook receipt persisted', { eventType: event.type });
    } catch (error) {
      if (error.code !== 11000) {
        console.error('[stripe] webhook receipt persistence failed', { eventType: event.type });
        throw error;
      }
      receipt = await StripeWebhookEvent.findOne({ eventId: event.id });
      if (receipt?.processedAt) {
        console.info('[stripe] webhook already processed', { eventType: event.type });
        return { received: true, duplicate: true };
      }
    }
  }

  try {
    await processStripeEvent(event, stripe, config);
    await StripeWebhookEvent.updateOne(
      { eventId: event.id },
      { $set: { eventType: event.type, processedAt: new Date() } },
    );
    console.info('[stripe] webhook processed', { eventType: event.type });
    return { received: true, duplicate: false };
  } catch (error) {
    console.error('[stripe] webhook processing failed; removing unprocessed receipt', {
      eventType: event.type,
      errorCode: typeof error.code === 'string' ? error.code : 'PROCESSING_FAILED',
    });
    try {
      await StripeWebhookEvent.deleteOne({ eventId: event.id, processedAt: null });
    } catch (_cleanupError) {
      console.error('[stripe] failed to remove unprocessed webhook receipt', { eventType: event.type });
    }
    throw error;
  }
}

module.exports = {
  completeCheckoutSession,
  createCheckoutSession,
  createCustomerPortalSession,
  getStripe,
  getSubscriptionPeriod,
  getSubscriptionPrice,
  getInvoiceSubscriptionId,
  getPricePlanType,
  getPublicSubscriptionPlans,
  getStripeConfiguration,
  getStripePlanCatalog,
  handleStripeWebhook,
  processStripeEvent,
  refreshCheckoutSubscription,
  syncStripeSubscription,
  validatePrice,
};
