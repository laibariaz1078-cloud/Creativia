const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { register, login, refresh, logout } = require('../controllers/authController');
const { googleSignIn, linkGoogleAccount } = require('../controllers/googleAuthController');
const { recordGoogleSignupConsent } = require('../controllers/googleConsentController');
const {
  requestPasswordReset,
  verifyPasswordResetCode,
  resetPassword,
  changePassword,
} = require('../controllers/passwordController');
const requireDatabase = require('../middleware/requireDatabase');
const requireSupabaseBackend = require('../middleware/requireSupabaseBackend');
const authenticate = require('../middleware/authenticate');
const validateBody = require('../middleware/validateBody');
const {
  registerSchema,
  loginSchema,
  passwordResetRequestSchema,
  passwordResetVerifySchema,
  passwordResetSchema,
  changePasswordSchema,
  googleSignInSchema,
  googleConsentSchema,
  googleLinkSchema,
} = require('../validation/authSchemas');

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(_req, res) {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Try again later.' },
    });
  },
});

router.use(authLimiter);
const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(_req, res) {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many password reset requests. Please try again later.' },
    });
  },
});
router.post('/register', validateBody(registerSchema), requireDatabase, register);
router.post('/login', validateBody(loginSchema), requireDatabase, login);
router.post('/google/consent', validateBody(googleConsentSchema), requireSupabaseBackend, recordGoogleSignupConsent);
router.post('/google', validateBody(googleSignInSchema), requireDatabase, googleSignIn);
router.post('/google/link', authenticate, validateBody(googleLinkSchema), requireDatabase, linkGoogleAccount);
router.post('/password-reset/request', passwordResetRequestLimiter, validateBody(passwordResetRequestSchema), requireDatabase, requestPasswordReset);
router.post('/password-reset/verify', validateBody(passwordResetVerifySchema), requireDatabase, verifyPasswordResetCode);
router.post('/password-reset/reset', validateBody(passwordResetSchema), requireDatabase, resetPassword);
router.post('/change-password', authenticate, validateBody(changePasswordSchema), requireDatabase, changePassword);
router.post('/refresh', requireDatabase, refresh);
router.post('/logout', requireDatabase, logout);

module.exports = router;
