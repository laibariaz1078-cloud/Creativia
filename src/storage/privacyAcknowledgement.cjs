const PRIVACY_ACKNOWLEDGEMENT_KEY = 'cas.privacy.acknowledgement.v1';

function getLocalDataKeysToClear(keys) {
  return keys.filter((key) => key.startsWith('cas.') && key !== PRIVACY_ACKNOWLEDGEMENT_KEY);
}

async function isAcknowledgementRequired(storage, policyVersion) {
  const acknowledgedVersion = await storage.getItem(PRIVACY_ACKNOWLEDGEMENT_KEY);
  return acknowledgedVersion !== policyVersion;
}

async function getPrivacyLaunchRoute(storage, policyVersion) {
  return (await isAcknowledgementRequired(storage, policyVersion))
    ? 'PrivacyAcknowledgement'
    : 'Home';
}

async function acknowledgePolicy(storage, policyVersion) {
  await storage.setItem(PRIVACY_ACKNOWLEDGEMENT_KEY, policyVersion);
}

module.exports = {
  PRIVACY_ACKNOWLEDGEMENT_KEY,
  acknowledgePolicy,
  getLocalDataKeysToClear,
  getPrivacyLaunchRoute,
  isAcknowledgementRequired,
};
