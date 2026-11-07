const nodemailer = require('nodemailer');
const ApiError = require('../errors/ApiError');
const { getSupportEmailConfig } = require('../config/supportEmailConfig');

function createSupportEmailService({
  env = process.env,
  createTransport = (options) => nodemailer.createTransport(options),
} = {}) {
  function getPublicConfig() {
    const config = getSupportEmailConfig(env);
    return {
      configured: config.configured,
      supportEmail: config.configured ? config.supportEmail : null,
    };
  }

  async function sendSupportMessage({ email, message }) {
    const config = getSupportEmailConfig(env);
    if (!config.configured) {
      throw new ApiError(
        503,
        'SUPPORT_EMAIL_NOT_CONFIGURED',
        'Email support is not configured yet. Please use the FAQ or How to Use guide.',
      );
    }

    try {
      const transporter = createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        ...(!config.secure && config.port === 587 ? { requireTLS: true } : {}),
        auth: { user: config.user, pass: config.password },
      });
      const result = await transporter.sendMail({
        from: config.from,
        to: config.supportEmail,
        replyTo: email,
        subject: 'Custom App Studio support request',
        text: `Reply address: ${email}\n\n${message}`,
      });
      const acceptedRecipients = Array.isArray(result.accepted) ? result.accepted : [];
      const recipientAccepted = acceptedRecipients.some((recipient) => {
        const address = typeof recipient === 'string' ? recipient : recipient?.address;
        return typeof address === 'string' && address.toLowerCase() === config.supportEmail.toLowerCase();
      });
      if (!recipientAccepted) {
        const error = new Error('Configured support recipient was not accepted.');
        error.code = 'ERECIPIENTREJECTED';
        throw error;
      }
    } catch (error) {
      const smtpCode = /^[A-Z0-9_]+$/.test(error.code || '') ? error.code : 'UNKNOWN';
      const responseCode = Number.isInteger(error.responseCode) ? error.responseCode : 'n/a';
      const authFailure = smtpCode === 'EAUTH' || responseCode === 535;
      const publicCode = authFailure ? 'SUPPORT_EMAIL_AUTH_FAILED' : 'SUPPORT_EMAIL_DELIVERY_FAILED';
      console.error(`Support email failed: code=${smtpCode} responseCode=${responseCode}. Credentials and message content suppressed.`);
      throw new ApiError(
        502,
        publicCode,
        authFailure
          ? 'Support email authentication failed. Please try again later or use the FAQ and How to Use guide.'
          : 'The support email service did not accept your message. Please try again later or use the FAQ and How to Use guide.',
      );
    }
  }

  return { getPublicConfig, sendSupportMessage };
}

module.exports = { createSupportEmailService };
