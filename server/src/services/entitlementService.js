const Subscription = require('../models/Subscription');
const { FREE_DOWNLOAD_LIMIT, getAccountDownloadUsage } = require('./downloadUsageService');
const { getPublicSubscriptionPlans } = require('../config/subscriptionPlans');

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
    && subscription.status === 'active'
    && ['monthly', 'yearly'].includes(subscription.planType)
    && ['safepay', 'google_play'].includes(subscription.provider)
    && subscription.currency === 'USD'
    && subscription.currentPeriodStart instanceof Date
    && subscription.currentPeriodStart <= now
    && subscription.currentPeriodEnd instanceof Date
    && subscription.currentPeriodEnd > now);
}

async function getAccountEntitlements(userId, now = new Date(), session = null) {
  let subscriptionQuery = Subscription.findOne({
    userId,
    status: 'active',
    provider: { $in: ['safepay', 'google_play'] },
    currency: 'USD',
    currentPeriodStart: { $lte: now },
    currentPeriodEnd: { $gt: now },
  }).sort({ currentPeriodEnd: -1 });
  if (session) {
    subscriptionQuery = subscriptionQuery.session(session);
  }
  let subscription;
  let downloadUsage;
  if (session) {
    subscription = await subscriptionQuery.lean();
    downloadUsage = await getAccountDownloadUsage(userId, now, session);
  } else {
    [subscription, downloadUsage] = await Promise.all([
      subscriptionQuery.lean(),
      getAccountDownloadUsage(userId, now),
    ]);
  }
  const catalog = getPublicSubscriptionPlans();
  const isPro = isActiveSubscription(subscription, now);
  const plans = Object.fromEntries(catalog.plans.map((plan) => [plan.planType, plan]));
  const currentPlan = isPro ? plans[subscription.planType] : null;
  return {
    plan: isPro ? 'pro' : 'free',
    subscription: isPro ? {
      planType: subscription.planType,
      status: subscription.status,
      amount: subscription.amount,
      currency: subscription.currency,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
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
    checkoutEnabled: catalog.recurringCheckoutEnabled,
  };
}

module.exports = {
  FREE_DESIGN_LIMIT,
  FREE_DOWNLOAD_LIMIT,
  EDITOR_ACCESS,
  getAccountEntitlements,
  isActiveSubscription,
};
