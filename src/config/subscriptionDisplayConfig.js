export const SUBSCRIPTION_DISPLAY_PLANS = Object.freeze({
  free: Object.freeze({ amountMinor: 0, currency: 'USD', interval: 'FOREVER' }),
  monthly: Object.freeze({ amountMinor: 1000, currency: 'USD', interval: 'MONTH' }),
  yearly: Object.freeze({ amountMinor: 9900, currency: 'USD', interval: 'YEAR' }),
});

export const SUBSCRIPTION_FEATURES = Object.freeze([
  Object.freeze({ key: 'designs', label: 'Saved designs', free: '5', pro: 'Unlimited' }),
  Object.freeze({ key: 'downloads', label: 'Monthly downloads', free: '10', pro: 'Unlimited' }),
  Object.freeze({ key: 'templates', label: 'Templates', free: 'All', pro: 'All' }),
  Object.freeze({ key: 'tools', label: 'Editing tools', free: 'All', pro: 'All' }),
]);

export const YEARLY_SAVINGS = (
  SUBSCRIPTION_DISPLAY_PLANS.monthly.amountMinor * 12
  - SUBSCRIPTION_DISPLAY_PLANS.yearly.amountMinor
);
