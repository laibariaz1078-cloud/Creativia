function getStripeCheckoutSessionId(returnUrl) {
  if (typeof returnUrl !== 'string') return null;

  let url;
  try {
    url = new URL(returnUrl);
  } catch (_error) {
    return null;
  }

  if (url.protocol !== 'customstudio:' || url.hostname !== 'subscription-return') return null;
  const sessionId = url.searchParams.get('session_id');
  return /^cs_test_[A-Za-z0-9]+$/.test(sessionId || '') ? sessionId : null;
}

module.exports = { getStripeCheckoutSessionId };
