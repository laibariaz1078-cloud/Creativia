const { LEGAL_VERSION } = require('../../../src/config/legalConfig.cjs');
const ApiError = require('../errors/ApiError');
const { verifyGoogleIdToken } = require('../services/googleTokenService');
const { requestSupabase } = require('../services/supabaseBackend');

function createGoogleConsentController({
  verifyIdToken = verifyGoogleIdToken,
  recordConsent = async ({ googleSubject, legalVersion }) => {
    await requestSupabase('rpc/record_google_signup_consent', {
      method: 'POST',
      body: {
        p_google_subject: googleSubject,
        p_legal_consent_version: legalVersion,
      },
    });
  },
  acceptedLegalVersion = LEGAL_VERSION,
} = {}) {
  async function recordGoogleSignupConsent(req, res) {
    const { idToken, legalVersion } = req.validatedBody;
    if (legalVersion !== acceptedLegalVersion) {
      throw new ApiError(400, 'LEGAL_CONSENT_REQUIRED', 'Accept the current Privacy Policy and Terms before continuing with Google.');
    }

    const identity = await verifyIdToken(idToken);
    await recordConsent({
      googleSubject: identity.subject,
      legalVersion: acceptedLegalVersion,
    });
    res.status(204).end();
  }

  return { recordGoogleSignupConsent };
}

module.exports = {
  ...createGoogleConsentController(),
  createGoogleConsentController,
};
