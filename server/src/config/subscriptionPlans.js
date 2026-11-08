const planDefinitions = Object.freeze([
  {
    planType: 'monthly',
    name: 'Monthly Pro',
    interval: 'MONTH',
    intervalCount: 1,
    amountMinor: 1000,
    currency: 'usd',
  },
  {
    planType: 'yearly',
    name: 'Yearly Pro',
    interval: 'YEAR',
    intervalCount: 1,
    amountMinor: 9900,
    currency: 'usd',
  },
]);

function getPublicSubscriptionPlans(priceByPlan = {}, {
  recurringCheckoutEnabled = false,
  checkoutDisabledReason = 'Stripe test-mode configuration is incomplete. Checkout is unavailable.',
} = {}) {
  const plans = planDefinitions.map((definition) => {
    const price = priceByPlan[definition.planType];
    return {
      ...definition,
      amountMinor: Number.isInteger(price?.unit_amount) ? price.unit_amount : definition.amountMinor,
      currency: typeof price?.currency === 'string' ? price.currency.toUpperCase() : definition.currency.toUpperCase(),
      ...(Number.isInteger(price?.savingsMinor) ? { savingsMinor: price.savingsMinor } : {}),
    };
  });
  const monthly = plans.find((plan) => plan.planType === 'monthly');
  const yearly = plans.find((plan) => plan.planType === 'yearly');
  if (monthly.currency === yearly.currency) {
    yearly.savingsMinor = (monthly.amountMinor * 12) - yearly.amountMinor;
  }
  return {
    plans,
    recurringCheckoutEnabled,
    checkoutDisabledReason: recurringCheckoutEnabled ? null : checkoutDisabledReason,
  };
}

module.exports = {
  getPublicSubscriptionPlans,
  planDefinitions,
};
