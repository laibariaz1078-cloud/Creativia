const Subscription = require('../models/Subscription');
const { FREE_DOWNLOAD_LIMIT, getAccountDownloadUsage } = require('./downloadUsageService');
const { planDefinitions } = require('../config/subscriptionPlans');
const { getStripeConfiguration } = require('./stripeBillingService');

const FREE_DESIGN_LIMIT = 5;
const EDITOR_ACCESS = Object.freeze({
  premiumTemplates: true,
  premiumFonts: true,
  advancedEffects: true,
  advancedLayers: true,
  advancedEditor: true,
});

function isActiveSubscription(subscription, now = new Date()) {
  return Boolean(subscription
    && (subscription.status === 'active'
      || (subscription.provider === 'stripe' && subscription.status === 'canceled'))
    && ['monthly', 'yearly'].includes(subscription.planType)
    && ['safepay', 'google_play', 'stripe'].includes(subscription.provider)
    && subscription.currency === 'USD'
    && subscription.currentPeriodStart instanceof Date
    && subscription.currentPeriodStart <= now
    && subscription.currentPeriodEnd instanceof Date
    && subscription.currentPeriodEnd > now);
}

async function getAccountEntitlements(userId, now = new Date(), session = null) {
  let subscriptionQuery = Subscription.findOne({
    userId,
    provider: { $in: ['safepay', 'google_play', 'stripe'] },
    currency: 'USD',
    currentPeriodStart: { $lte: now },
    currentPeriodEnd: { $gt: now },
    $or: [
      { status: 'active' },
      { provider: 'stripe', status: 'canceled' },
    ],
  }).sort({ currentPeriodEnd: -1 });
  let latestSubscriptionQuery = Subscription.findOne({ userId })
    .sort({ currentPeriodEnd: -1, updatedAt: -1 });
  if (session) {
    subscriptionQuery = subscriptionQuery.session(session);
    latestSubscriptionQuery = latestSubscriptionQuery.session(session);
  }
  let eligibleSubscription;
  let latestSubscription;
  let downloadUsage;
  if (session) {
    [eligibleSubscription, latestSubscription] = await Promise.all([
      subscriptionQuery.lean(),
      latestSubscriptionQuery.lean(),
    ]);
    downloadUsage = await getAccountDownloadUsage(userId, now, session);
  } else {
    [eligibleSubscription, latestSubscription, downloadUsage] = await Promise.all([
      subscriptionQuery.lean(),
      latestSubscriptionQuery.lean(),
      getAccountDownloadUsage(userId, now),
    ]);
  }
  const isPro = isActiveSubscription(eligibleSubscription, now);
  const subscription = isPro ? eligibleSubscription : latestSubscription;
  const definition = subscription && planDefinitions.find((plan) => plan.planType === subscription.planType);
  const subscriptionStatus = subscription
    && subscription.status === 'active'
    && subscription.currentPeriodEnd instanceof Date
    && subscription.currentPeriodEnd <= now
    ? 'expired'
    : subscription?.status || null;
  const currentPlan = isPro && definition ? {
    ...definition,
    amountMinor: Math.round(subscription.amount * 100),
    currency: subscription.currency,
  } : null;
  const stripeConfig = getStripeConfiguration();
  return {
    plan: isPro ? 'pro' : 'free',
    subscription: subscription ? {
      planType: subscription.planType,
      billingInterval: subscription.billingInterval
        || (subscription.planType === 'yearly' ? 'year' : 'month'),
      status: subscriptionStatus,
      amount: subscription.amount,
      currency: subscription.currency,
      startedAt: subscription.startedAt || subscription.currentPeriodStart,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      provider: subscription.provider,
    } : null,
    limits: {
      templatesPerCategory: null,
      savedDesigns: isPro ? null : FREE_DESIGN_LIMIT,
      downloadsPerUtcMonth: isPro ? null : FREE_DOWNLOAD_LIMIT,
    },
    usage: {
      downloadsThisUtcMonth: downloadUsage.completed,
      downloadsPending: downloadUsage.reserved,
      downloadsRemainingThisUtcMonth: isPro ? null : downloadUsage.remaining,
      downloadTrackingEnabled: true,
      monthStart: downloadUsage.start.toISOString(),
      monthEnd: downloadUsage.end.toISOString(),
    },
    access: {
      ...EDITOR_ACCESS,
    },
    currentPlan,
    checkoutEnabled: stripeConfig.enabled,
  };
}

module.exports = {
  FREE_DESIGN_LIMIT,
  FREE_DOWNLOAD_LIMIT,
  EDITOR_ACCESS,
  getAccountEntitlements,
  isActiveSubscription,
};
