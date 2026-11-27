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

async function waitForProEntitlement(initialEntitlements, getEntitlements, {
  attempts = 10,
  intervalMs = 1000,
  wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
} = {}) {
  let entitlements = initialEntitlements;
  for (let attempt = 0; attempt < attempts && entitlements?.plan !== 'pro'; attempt += 1) {
    await wait(intervalMs);
    entitlements = await getEntitlements();
  }
  return entitlements;
}

module.exports = { getStripeCheckoutSessionId, waitForProEntitlement };
