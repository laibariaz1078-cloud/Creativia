export const SUBSCRIPTION_DISPLAY_PLANS = Object.freeze({
  free: Object.freeze({ price: 0, period: 'forever' }),
  monthly: Object.freeze({ price: 299, period: 'month' }),
  yearly: Object.freeze({ price: 2499, period: 'year' }),
});

export const SUBSCRIPTION_FEATURES = Object.freeze([
  Object.freeze({ key: 'designs', label: 'Saved designs', free: '5', pro: 'Unlimited' }),
  Object.freeze({ key: 'downloads', label: 'Monthly downloads', free: '10', pro: 'Unlimited' }),
  Object.freeze({ key: 'templates', label: 'Templates', free: 'All', pro: 'All' }),
  Object.freeze({ key: 'tools', label: 'Editing tools', free: 'All', pro: 'All' }),
]);

export const YEARLY_SAVINGS = (
  SUBSCRIPTION_DISPLAY_PLANS.monthly.price * 12
  - SUBSCRIPTION_DISPLAY_PLANS.yearly.price
);
