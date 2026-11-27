import Stripe from "stripe";
import {
  FunctionError,
  jsonResponse,
  errorResponse,
  verifySupabaseAccessToken,
  requestSupabase,
  callSupabaseRpc,
} from "../_shared/supabase.js";

const RETURN_URL = "customstudio://subscription-return";
const DOWNLOAD_REQUEST_PATTERN = /^[A-Za-z0-9_-]{16,120}$/;

const PLANS = [
  {
    planType: "monthly",
    name: "Monthly Pro",
    interval: "MONTH",
    intervalCount: 1,
    amountMinor: 1000,
    currency: "USD",
  },
  {
    planType: "yearly",
    name: "Yearly Pro",
    interval: "YEAR",
    intervalCount: 1,
    amountMinor: 9900,
    currency: "USD",
  },
];

function getStripeConfiguration() {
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
      "Stripe test-mode configuration is incomplete."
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

function createStripe(configuration) {
  return new Stripe(configuration.secretKey);
}

function getPublicPlans(priceByPlan = {}, enabled = false, reason = null) {
  const plans = PLANS.map((definition) => {
    const price = priceByPlan[definition.planType];

    return {
      ...definition,
      amountMinor: Number.isInteger(price?.unit_amount)
        ? price.unit_amount
        : definition.amountMinor,
      currency: typeof price?.currency === "string"
        ? price.currency.toUpperCase()
        : definition.currency,
    };
  });

  const monthly = plans.find((plan) => plan.planType === "monthly");
  const yearly = plans.find((plan) => plan.planType === "yearly");

  if (monthly.currency === yearly.currency) {
    yearly.savingsMinor = monthly.amountMinor * 12 - yearly.amountMinor;
  }

  return {
    plans,
    recurringCheckoutEnabled: enabled,
    checkoutDisabledReason: enabled ? null : reason,
  };
}

async function getValidatedPrice(stripe, priceId, plan) {
  const price = await stripe.prices.retrieve(priceId);

  if (
    price.livemode !== false ||
    price.active !== true ||
    price.type !== "recurring" ||
    price.unit_amount !== plan.amountMinor ||
    price.currency !== "usd" ||
    price.recurring?.interval !== plan.interval.toLowerCase() ||
    price.recurring?.interval_count !== 1
  ) {
    throw new FunctionError(
      503,
      "STRIPE_PRICE_INVALID",
      "The configured Stripe price does not match the subscription plan."
    );
  }

  return price;
}

async function getStripePlanCatalog() {
  let configuration;

  try {
    configuration = getStripeConfiguration();
  } catch (error) {
    return getPublicPlans(
      {},
      false,
      error.message
    );
  }

  try {
    const stripe = createStripe(configuration);
    const priceByPlan = {};

    for (const plan of PLANS) {
      priceByPlan[plan.planType] = await getValidatedPrice(
        stripe,
        configuration.prices[plan.planType],
        plan
      );
    }

    return getPublicPlans(priceByPlan, true);
  } catch {
    return getPublicPlans(
      {},
      false,
      "Stripe test-mode prices could not be verified. Checkout is unavailable."
    );
  }
}

async function getAccountEntitlements(userId) {
  const result = await callSupabaseRpc("get_server_entitlements", {
    p_user_id: userId,
  });

  return result.data;
}

async function findCustomerByUser(userId) {
  const result = await requestSupabase(
    `stripe_customers?select=user_id,stripe_customer_id&user_id=eq.${encodeURIComponent(userId)}&limit=1`
  );

  return Array.isArray(result.data) ? result.data[0] || null : null;
}

async function findCustomerByStripeId(customerId) {
  const result = await requestSupabase(
    `stripe_customers?select=user_id,stripe_customer_id&stripe_customer_id=eq.${encodeURIComponent(customerId)}&limit=1`
  );

  return Array.isArray(result.data) ? result.data[0] || null : null;
}

async function saveStripeCustomerMapping(userId, customerId, replace = false) {
  await requestSupabase(
    "stripe_customers?on_conflict=user_id",
    {
      method: "POST",
      body: {
        user_id: userId,
        stripe_customer_id: customerId,
      },
      prefer: replace
        ? "resolution=merge-duplicates,return=minimal"
        : "resolution=ignore-duplicates,return=minimal",
    }
  );

  const mapping = await findCustomerByUser(userId);

  if (mapping?.stripe_customer_id !== customerId) {
    throw new FunctionError(
      409,
      "STRIPE_OWNERSHIP_MISMATCH",
      "Stripe customer ownership could not be verified."
    );
  }

  return mapping;
}

async function getOrCreateStripeCustomer(user, stripe) {
  let mapping = await findCustomerByUser(user.id);
  let replaceMapping = false;

  if (mapping) {
    const existing = await stripe.customers.retrieve(
      mapping.stripe_customer_id
    );

    if (!existing.deleted) {
      if (
        existing.livemode !== false ||
        (
          existing.metadata?.appUserId &&
          existing.metadata.appUserId !== user.id
        )
      ) {
        throw new FunctionError(
          409,
          "STRIPE_OWNERSHIP_MISMATCH",
          "Stripe customer ownership could not be verified."
        );
      }

      return existing.id;
    }

    replaceMapping = true;
  }

  if (!user.email) {
    throw new FunctionError(
      400,
      "EMAIL_REQUIRED",
      "A verified email address is required for checkout."
    );
  }

  const matches = await stripe.customers.search({
    query: `metadata['appUserId']:'${user.id}'`,
    limit: 2,
  });

  const exactMatches = matches.data.filter(
    (customer) => customer.metadata?.appUserId === user.id
  );

  if (exactMatches.length > 1) {
    throw new FunctionError(
      409,
      "STRIPE_CUSTOMER_AMBIGUOUS",
      "Multiple Stripe customer records were found for this account."
    );
  }

  if (exactMatches.length === 1) {
    const customer = exactMatches[0];

    if (customer.deleted || customer.livemode !== false) {
      throw new FunctionError(
        409,
        "STRIPE_OWNERSHIP_MISMATCH",
        "Stripe customer ownership could not be verified."
      );
    }

    await saveStripeCustomerMapping(
      user.id,
      customer.id,
      replaceMapping
    );

    return customer.id;
  }

  const customer = await stripe.customers.create(
    {
      email: user.email,
      name: user.user_metadata?.name || undefined,
      metadata: {
        appUserId: user.id,
      },
    },
    {
      idempotencyKey: `customstudio-supabase-customer-${user.id}`,
    }
  );

  if (
    customer.deleted ||
    customer.livemode !== false ||
    customer.metadata?.appUserId !== user.id
  ) {
    throw new FunctionError(
      409,
      "STRIPE_OWNERSHIP_MISMATCH",
      "Stripe customer ownership could not be verified."
    );
  }

  await saveStripeCustomerMapping(
    user.id,
    customer.id,
    replaceMapping
  );

  return customer.id;
}

async function createCheckoutSession(user, planType, stripe, configuration) {
  if (!user.email || !(user.email_confirmed_at || user.confirmed_at)) {
    throw new FunctionError(
      403,
      "EMAIL_NOT_CONFIRMED",
      "Please verify your email address before starting a subscription."
    );
  }

  const plan = PLANS.find((item) => item.planType === planType);

  if (!plan) {
    throw new FunctionError(
      400,
      "INVALID_PLAN",
      "Choose a valid monthly or yearly subscription plan."
    );
  }

  const now = new Date().toISOString();
  const activeStatuses = [
    "active",
    "past_due",
    "canceled",
    "trialing",
    "unpaid",
    "paused",
  ];

  const statusFilter = `(${activeStatuses.join(",")})`;
  const periodFilter = `(current_period_end.gt.${now},current_period_end.is.null)`;

  const existing = await requestSupabase(
    `subscriptions?select=id,status,current_period_end&user_id=eq.${encodeURIComponent(user.id)}&status=in.${encodeURIComponent(statusFilter)}&or=${encodeURIComponent(periodFilter)}`
  );

  if (Array.isArray(existing.data) && existing.data.length > 0) {
    throw new FunctionError(
      409,
      "SUBSCRIPTION_EXISTS",
      "An existing subscription is already associated with this account."
    );
  }

  await getValidatedPrice(
    stripe,
    configuration.prices[planType],
    plan
  );

  const customerId = await getOrCreateStripeCustomer(user, stripe);

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [
      {
        price: configuration.prices[planType],
        quantity: 1,
      },
    ],
    client_reference_id: user.id,
    metadata: {
      appUserId: user.id,
      planType,
    },
    subscription_data: {
      metadata: {
        appUserId: user.id,
        planType,
      },
    },
    success_url: `${RETURN_URL}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${RETURN_URL}?cancelled=1`,
  });

  return {
    sessionId: session.id,
    url: session.url,
  };
}

async function completeCheckoutSession(user, sessionId, stripe) {
  if (
    typeof sessionId !== "string" ||
    !/^cs_test_[A-Za-z0-9]+$/.test(sessionId)
  ) {
    throw new FunctionError(
      400,
      "INVALID_CHECKOUT_SESSION",
      "Checkout session ID is invalid."
    );
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (
    session.livemode !== false ||
    session.mode !== "subscription" ||
    session.metadata?.appUserId !== user.id ||
    session.client_reference_id !== user.id
  ) {
    throw new FunctionError(
      403,
      "CHECKOUT_OWNERSHIP_MISMATCH",
      "Checkout session does not belong to this account."
    );
  }

  if (
    session.status !== "complete" ||
    session.payment_status !== "paid"
  ) {
    return {
      synced: false,
      paymentVerified: false,
    };
  }

  const customerId = typeof session.customer === "string"
    ? session.customer
    : session.customer?.id;

  const subscriptionId = typeof session.subscription === "string"
    ? session.subscription
    : session.subscription?.id;

  if (!customerId || !subscriptionId) {
    throw new FunctionError(
      409,
      "CHECKOUT_DETAILS_INCOMPLETE",
      "The completed checkout does not contain a valid subscription."
    );
  }

  const mapping = await findCustomerByUser(user.id);

  if (mapping?.stripe_customer_id !== customerId) {
    throw new FunctionError(
      409,
      "STRIPE_OWNERSHIP_MISMATCH",
      "Stripe customer ownership could not be verified."
    );
  }

  return {
    synced: false,
    paymentVerified: true,
  };
}

async function createCustomerPortalSession(user, stripe) {
  const mapping = await findCustomerByUser(user.id);

  if (!mapping) {
    throw new FunctionError(
      404,
      "STRIPE_CUSTOMER_NOT_FOUND",
      "No billing customer was found for this account."
    );
  }

  const customer = await stripe.customers.retrieve(
    mapping.stripe_customer_id
  );

  if (
    customer.deleted ||
    customer.livemode !== false ||
    (
      customer.metadata?.appUserId &&
      customer.metadata.appUserId !== user.id
    )
  ) {
    throw new FunctionError(
      409,
      "STRIPE_OWNERSHIP_MISMATCH",
      "Stripe customer ownership could not be verified."
    );
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: customer.id,
    return_url: RETURN_URL,
  });

  return {
    url: session.url,
  };
}

async function reserveDownload(userId, requestId) {
  if (
    typeof requestId !== "string" ||
    !DOWNLOAD_REQUEST_PATTERN.test(requestId)
  ) {
    throw new FunctionError(
      400,
      "INVALID_DOWNLOAD_REQUEST",
      "Download request ID is invalid."
    );
  }

  const result = await callSupabaseRpc("reserve_server_download", {
    p_user_id: userId,
    p_request_id: requestId,
  });

  const reservation = result.data;

  return {
    status: reservation?.idempotent ? 200 : 201,
    body: {
      reservation,
    },
  };
}

async function finishDownload(userId, requestId, succeeded) {
  if (
    typeof requestId !== "string" ||
    !DOWNLOAD_REQUEST_PATTERN.test(requestId)
  ) {
    throw new FunctionError(
      400,
      "INVALID_DOWNLOAD_REQUEST",
      "Download request ID is invalid."
    );
  }

  const result = await callSupabaseRpc("finish_server_download", {
    p_user_id: userId,
    p_request_id: requestId,
    p_succeeded: succeeded,
  });

  return {
    reservation: result.data,
  };
}

async function readRequestBody(request) {
  try {
    return await request.json();
  } catch {
    throw new FunctionError(
      400,
      "INVALID_REQUEST_BODY",
      "Request body must contain valid JSON."
    );
  }
}

function getRoute(pathname) {
  const prefixes = [
    "/functions/v1/stripe-billing",
    "/stripe-billing",
  ];

  const prefix = prefixes.find((item) =>
    pathname.startsWith(item) &&
    (pathname.length === item.length || pathname[item.length] === "/")
  );

  if (!prefix) {
    return null;
  }

  return pathname.slice(prefix.length).replace(/\/+$/, "") || "/";
}

async function handleRequest(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, stripe-signature",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      },
    });
  }

  const url = new URL(request.url);
  const route = getRoute(url.pathname);

  if (!route) {
    throw new FunctionError(404, "NOT_FOUND", "Endpoint not found.");
  }

  if (route === "/plans" && request.method === "GET") {
    return jsonResponse(await getStripePlanCatalog());
  }

  const authorization = request.headers.get("Authorization") || "";
  const tokenMatch = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!tokenMatch) {
    throw new FunctionError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Please sign in to continue."
    );
  }

  const user = await verifySupabaseAccessToken(tokenMatch[1]);

  if (route === "/me" && request.method === "GET") {
    return jsonResponse({
      entitlements: await getAccountEntitlements(user.id),
    });
  }

  if (route === "/checkout" && request.method === "POST") {
    const body = await readRequestBody(request);
    const configuration = getStripeConfiguration();
    const stripe = createStripe(configuration);

    const checkout = await createCheckoutSession(
      user,
      body?.planType,
      stripe,
      configuration
    );

    return jsonResponse(checkout, 201);
  }

  if (route === "/checkout/complete" && request.method === "POST") {
    const body = await readRequestBody(request);
    const configuration = getStripeConfiguration();
    const stripe = createStripe(configuration);

    const result = await completeCheckoutSession(
      user,
      body?.sessionId,
      stripe
    );

    return jsonResponse({
      ...result,
      entitlements: await getAccountEntitlements(user.id),
    });
  }

  if (route === "/refresh" && request.method === "POST") {
    return jsonResponse({
      synced: false,
      entitlements: await getAccountEntitlements(user.id),
    });
  }

  if (route === "/portal" && request.method === "POST") {
    const configuration = getStripeConfiguration();
    const stripe = createStripe(configuration);

    return jsonResponse(
      await createCustomerPortalSession(user, stripe)
    );
  }

  if (
    route === "/downloads/reservations" &&
    request.method === "POST"
  ) {
    const body = await readRequestBody(request);
    const result = await reserveDownload(user.id, body?.requestId);

    return jsonResponse(result.body, result.status);
  }

  const finishMatch = route.match(
    /^\/downloads\/reservations\/([^/]+)\/(complete|fail)$/
  );

  if (finishMatch && request.method === "POST") {
    const requestId = decodeURIComponent(finishMatch[1]);
    const succeeded = finishMatch[2] === "complete";

    return jsonResponse(
      await finishDownload(user.id, requestId, succeeded)
    );
  }

  throw new FunctionError(404, "NOT_FOUND", "Endpoint not found.");
}

Deno.serve(async (request) => {
  try {
    return await handleRequest(request);
  } catch (error) {
    return errorResponse(error);
  }
});
