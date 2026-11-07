const monthlyPlan = Object.freeze({
  planType: 'monthly',
  name: 'Monthly Pro',
  amountMinor: 1000,
  currency: 'USD',
  interval: 'MONTH',
  intervalCount: 1,
});

const yearlyAmountMinor = 9900;

const yearlyPlan = Object.freeze({
  planType: 'yearly',
  name: 'Yearly Pro',
  amountMinor: yearlyAmountMinor,
  currency: 'USD',
  interval: 'YEAR',
  intervalCount: 1,
  savingsMinor: monthlyPlan.amountMinor * 12 - yearlyAmountMinor,
});

const recurringCheckoutEnabled = false;
const checkoutDisabledReason = 'Google Play Billing is not configured or verified yet. Purchases are unavailable.';

function getPublicSubscriptionPlans() {
  return {
    plans: [monthlyPlan, yearlyPlan],
    recurringCheckoutEnabled,
    checkoutDisabledReason,
  };
}

module.exports = {
  checkoutDisabledReason,
  getPublicSubscriptionPlans,
  recurringCheckoutEnabled,
};
