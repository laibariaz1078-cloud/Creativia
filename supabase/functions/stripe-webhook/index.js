import Stripe from "stripe";
import {
  FunctionError,
  jsonResponse,
  errorResponse,
  callSupabaseRpc,
  requestSupabase,
} from "../_shared/supabase.js";

const PLAN_TYPES = new Set(["monthly", "yearly"]);

const PLAN_DEFINITIONS = {
  monthly: {
    amountMinor: 1000,
    currency: "usd",
    interval: "month",
  },
  yearly: {
    amountMinor: 9900,
    currency: "usd",
    interval: "year",
  },
};

const SUPPORTED_STATUSES = new Set([
  "active",
  "past_due",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "trialing",
  "unpaid",
  "paused",
]);

const SUPPORTED_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
]);

function getConfiguration() {
  const secretKey = Deno.env.get("STRIPE_SECRET_KEY") || "";
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
  const monthlyPriceId = Deno.env.get("STRIPE_MONTHLY_PRICE_ID") || "";
  const yearlyPriceId = Deno.env.get("STRIPE_YEARLY_PRICE_ID") || "";

  if (secretKey && !secretKey.startsWith("sk_test_")) {
    throw new FunctionError(
      503,
      "STRIPE_TEST_MODE_REQUIRED",
      "Stripe test-mode configuration is required."
    );
  }

  if (
    !secretKey ||
    !webhookSecret.startsWith("whsec_") ||
    !monthlyPriceId ||
    !yearlyPriceId
  ) {
    throw new FunctionError(
      503,
      "STRIPE_NOT_CONFIGURED",
      "Stripe test-mode webhook configuration is incomplete."
    );
  }

  return {
    secretKey,
    webhookSecret,
    prices: {
      monthly: monthlyPriceId,
      yearly: yearlyPriceId,
    },
  };
}

function getResourceId(resource) {
  return typeof resource === "string" ? resource : resource?.id;
}

function createStripe(configuration) {
  return new Stripe(configuration.secretKey);
}

async function findCustomerByStripeId(customerId) {
  const result = await requestSupabase(
    `stripe_customers?select=user_id,stripe_customer_id&stripe_customer_id=eq.${encodeURIComponent(customerId)}&limit=1`
  );

  return Array.isArray(result.data) ? result.data[0] || null : null;
}

async function recordIgnoredEvent(event) {
  return callSupabaseRpc("apply_stripe_subscription_event", {
    p_event_id: event.id,
    p_event_type: event.type,
  });
}

async function validateSubscriptionPrice(subscription, stripe, configuration) {
  const items = subscription.items?.data || [];

  if (items.length !== 1 || items[0].quantity !== 1) {
    throw new FunctionError(
      400,
      "STRIPE_SUBSCRIPTION_UNSUPPORTED",
      "The Stripe subscription does not match a configured plan."
    );
  }

  let price = items[0].price;

  if (typeof price === "string") {
    try {
      price = await stripe.prices.retrieve(price);
    } catch {
      throw new FunctionError(
        503,
        "STRIPE_PRICE_LOOKUP_FAILED",
        "Stripe could not verify the subscription Price."
      );
    }
  }

  if (
    price &&
    typeof price.id === "string" &&
    (price.unit_amount === undefined || !price.recurring)
  ) {
    try {
      price = await stripe.prices.retrieve(price.id);
    } catch {
      throw new FunctionError(
        503,
        "STRIPE_PRICE_LOOKUP_FAILED",
        "Stripe could not verify the subscription Price."
      );
    }
  }

  if (!price || typeof price.id !== "string") {
    throw new FunctionError(
      400,
      "STRIPE_PRICE_UNRECOGNIZED",
      "The subscription Price could not be identified."
    );
  }

  const planType = Object.keys(configuration.prices).find(
    (key) => configuration.prices[key] === price.id
  );

  if (!planType) {
    throw new FunctionError(
      400,
      "STRIPE_PRICE_UNRECOGNIZED",
      "The subscription Price is not configured for this application."
    );
  }

  const definition = PLAN_DEFINITIONS[planType];

  if (
    price.livemode !== false ||
    price.active !== true ||
    price.unit_amount !== definition.amountMinor ||
    price.currency !== definition.currency ||
    price.recurring?.interval !== definition.interval ||
    price.recurring?.interval_count !== 1
  ) {
    throw new FunctionError(
      503,
      "STRIPE_PRICE_INVALID",
      "The subscription Price does not match the configured test-mode plan."
    );
  }

  return {
    price,
    planType,
  };
}

function getSubscriptionPeriod(subscription) {
  const item = subscription.items?.data?.[0];

  const start =
    subscription.current_period_start ??
    item?.current_period_start;

  const end =
    subscription.current_period_end ??
    item?.current_period_end;

  return {
    start: Number.isFinite(start) ? new Date(start * 1000) : null,
    end: Number.isFinite(end) ? new Date(end * 1000) : null,
  };
}

async function syncStripeSubscription(
  subscription,
  event,
  stripe,
  configuration,
  eventObservedAt
) {
  if (!subscription || subscription.livemode !== false) {
    throw new FunctionError(
      400,
      "STRIPE_LIVE_EVENT_REJECTED",
      "Live-mode Stripe subscriptions are not accepted."
    );
  }

  if (!SUPPORTED_STATUSES.has(subscription.status)) {
    throw new FunctionError(
      400,
      "STRIPE_STATUS_UNSUPPORTED",
      "The Stripe subscription status is not supported."
    );
  }

  if (
    typeof event.id !== "string" ||
    !/^evt_[A-Za-z0-9_]+$/.test(event.id) ||
    !SUPPORTED_EVENTS.has(event.type)
  ) {
    throw new FunctionError(
      400,
      "STRIPE_EVENT_REQUIRED",
      "Subscription state can only be updated from a verified Stripe event."
    );
  }

  const { price, planType } = await validateSubscriptionPrice(
    subscription,
    stripe,
    configuration
  );

  const customerId = getResourceId(subscription.customer);

  if (!customerId) {
    throw new FunctionError(
      400,
      "STRIPE_CUSTOMER_MISMATCH",
      "The Stripe subscription has no customer."
    );
  }

  const mapping = await findCustomerByStripeId(customerId);

  if (!mapping) {
    throw new FunctionError(
      404,
      "STRIPE_CUSTOMER_NOT_MAPPED",
      "The Stripe customer is not linked to an account."
    );
  }

  const userId = mapping.user_id;
  const metadataUserId = subscription.metadata?.appUserId;

  if (metadataUserId && metadataUserId !== userId) {
    throw new FunctionError(
      409,
      "STRIPE_OWNERSHIP_MISMATCH",
      "The Stripe subscription customer ownership could not be verified."
    );
  }

  const { start, end } = getSubscriptionPeriod(subscription);

  if (
    !start ||
    !end ||
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end <= start
  ) {
    throw new FunctionError(
      400,
      "STRIPE_PERIOD_INVALID",
      "The Stripe subscription billing period is invalid."
    );
  }

  const startedAt = Number.isFinite(subscription.start_date)
    ? new Date(subscription.start_date * 1000)
    : Number.isFinite(subscription.created)
      ? new Date(subscription.created * 1000)
      : start;

  return callSupabaseRpc("apply_stripe_subscription_event", {
    p_event_id: event.id,
    p_event_type: event.type,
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
    p_observed_at: eventObservedAt.toISOString(),
  });
}

async function retrieveAndSyncEvent(
  subscriptionId,
  event,
  stripe,
  configuration,
  expected = null
) {
  if (!subscriptionId) {
    return recordIgnoredEvent(event);
  }

  if (!Number.isSafeInteger(event.created) || event.created < 0) {
    throw new FunctionError(
      400,
      "STRIPE_EVENT_INVALID",
      "The Stripe event timestamp is invalid."
    );
  }

  const eventObservedAt = new Date(event.created * 1000);

  if (!Number.isFinite(eventObservedAt.getTime())) {
    throw new FunctionError(
      400,
      "STRIPE_EVENT_INVALID",
      "The Stripe event timestamp is invalid."
    );
  }

  let subscription;

  try {
    subscription = await stripe.subscriptions.retrieve(subscriptionId);
  } catch {
    throw new FunctionError(
      503,
      "STRIPE_SUBSCRIPTION_UNAVAILABLE",
      "Stripe could not verify the subscription. The webhook can be retried."
    );
  }

  if (expected) {
    if (subscription?.id !== subscriptionId) {
      throw new FunctionError(
        400,
        "STRIPE_SUBSCRIPTION_MISMATCH",
        "The Stripe subscription could not be verified."
      );
    }

    if (getResourceId(subscription.customer) !== expected.customerId) {
      throw new FunctionError(
        409,
        "STRIPE_CUSTOMER_MISMATCH",
        "The subscription customer does not match the Checkout session."
      );
    }

    if (
      subscription.metadata?.appUserId !== expected.userId ||
      subscription.metadata?.planType !== expected.planType
    ) {
      throw new FunctionError(
        409,
        "STRIPE_OWNERSHIP_MISMATCH",
        "The subscription metadata does not match the Checkout session."
      );
    }
  }

  try {
    return await syncStripeSubscription(
      subscription,
      event,
      stripe,
      configuration,
      eventObservedAt
    );
  } catch (error) {
    if (error.code !== "STRIPE_CUSTOMER_NOT_MAPPED") {
      throw error;
    }

    return recordIgnoredEvent(event);
  }
}

async function processStripeEvent(event, stripe, configuration) {
  switch (event.type) {
    case "checkout.session.completed": {
      const eventSession = event.data?.object;

      if (eventSession?.livemode !== false) {
        throw new FunctionError(
          400,
          "STRIPE_LIVE_EVENT_REJECTED",
          "Live-mode Stripe events are not accepted."
        );
      }

      const sessionId = eventSession.id;

      if (
        typeof sessionId !== "string" ||
        !/^cs_test_[A-Za-z0-9]+$/.test(sessionId)
      ) {
        return recordIgnoredEvent(event);
      }

      let session;

      try {
        session = await stripe.checkout.sessions.retrieve(sessionId);
      } catch {
        throw new FunctionError(
          503,
          "STRIPE_CHECKOUT_SESSION_UNAVAILABLE",
          "Stripe could not verify the Checkout session. The webhook can be retried."
        );
      }

      if (session?.id !== sessionId || session.livemode !== false) {
        throw new FunctionError(
          400,
          "STRIPE_CHECKOUT_SESSION_MISMATCH",
          "The retrieved Checkout session does not match the signed event."
        );
      }

      if (
        eventSession.mode !== "subscription" ||
        eventSession.status !== "complete" ||
        eventSession.payment_status !== "paid" ||
        session.mode !== "subscription" ||
        session.status !== "complete" ||
        session.payment_status !== "paid"
      ) {
        return recordIgnoredEvent(event);
      }

      const eventUserId = eventSession.metadata?.appUserId;
      const userId = session.metadata?.appUserId;
      const eventPlanType = eventSession.metadata?.planType;
      const planType = session.metadata?.planType;

      if (!eventUserId || !userId || !eventPlanType || !planType) {
        return recordIgnoredEvent(event);
      }

      if (
        eventUserId !== userId ||
        eventPlanType !== planType ||
        eventSession.client_reference_id !== userId ||
        session.client_reference_id !== userId ||
        !PLAN_TYPES.has(planType)
      ) {
        throw new FunctionError(
          400,
          "STRIPE_USER_MISMATCH",
          "The Checkout session could not be matched to its account and plan."
        );
      }

      const eventCustomerId = getResourceId(eventSession.customer);
      const customerId = getResourceId(session.customer);
      const eventSubscriptionId = getResourceId(eventSession.subscription);
      const subscriptionId = getResourceId(session.subscription);

      if (
        !eventCustomerId ||
        !customerId ||
        !eventSubscriptionId ||
        !subscriptionId
      ) {
        return recordIgnoredEvent(event);
      }

      if (
        eventCustomerId !== customerId ||
        eventSubscriptionId !== subscriptionId
      ) {
        throw new FunctionError(
          400,
          "STRIPE_CHECKOUT_SESSION_MISMATCH",
          "The retrieved Checkout session does not match the signed event."
        );
      }

      const mapping = await findCustomerByStripeId(customerId);

      if (!mapping) {
        return recordIgnoredEvent(event);
      }

      if (mapping.user_id !== userId) {
        throw new FunctionError(
          409,
          "STRIPE_OWNERSHIP_MISMATCH",
          "The Stripe Checkout customer ownership could not be verified."
        );
      }

      return retrieveAndSyncEvent(
        subscriptionId,
        event,
        stripe,
        configuration,
        {
          customerId,
          userId,
          planType,
        }
      );
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return retrieveAndSyncEvent(
        event.data?.object?.id,
        event,
        stripe,
        configuration
      );

    case "invoice.paid":
    case "invoice.payment_failed": {
      const invoice = event.data?.object;

      const subscriptionId =
        invoice?.subscription ||
        invoice?.parent?.subscription_details?.subscription;

      return retrieveAndSyncEvent(
        getResourceId(subscriptionId),
        event,
        stripe,
        configuration
      );
    }

    default:
      return { ignored: true };
  }
}

async function handleRequest(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "content-type, stripe-signature",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    });
  }

  if (request.method !== "POST") {
    throw new FunctionError(
      405,
      "METHOD_NOT_ALLOWED",
      "Only POST requests are accepted."
    );
  }

  const configuration = getConfiguration();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    throw new FunctionError(
      400,
      "STRIPE_SIGNATURE_INVALID",
      "Stripe webhook signature is invalid."
    );
  }

  const payload = await request.text();

  if (!payload) {
    throw new FunctionError(
      400,
      "STRIPE_SIGNATURE_INVALID",
      "Stripe webhook payload is missing."
    );
  }

  const stripe = createStripe(configuration);
  let event;

  try {
    event = await stripe.webhooks.constructEventAsync(
      payload,
      signature,
      configuration.webhookSecret,
      undefined,
      Stripe.createSubtleCryptoProvider()
    );
  } catch {
    throw new FunctionError(
      400,
      "STRIPE_SIGNATURE_INVALID",
      "Stripe webhook signature is invalid."
    );
  }

  if (!event || event.livemode !== false) {
    throw new FunctionError(
      400,
      "STRIPE_LIVE_EVENT_REJECTED",
      "Live-mode Stripe events are not accepted."
    );
  }

  const result = await processStripeEvent(
    event,
    stripe,
    configuration
  );

  return jsonResponse({
    received: true,
    duplicate: result?.data?.duplicate === true,
    ignored: result?.data?.ignored === true,
  });
}

Deno.serve(async (request) => {
  try {
    return await handleRequest(request);
  } catch (error) {
    return errorResponse(error);
  }
});

