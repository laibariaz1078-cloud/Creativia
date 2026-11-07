const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { register, login, refresh, logout } = require('../controllers/authController');
const requireDatabase = require('../middleware/requireDatabase');
const validateBody = require('../middleware/validateBody');
const { registerSchema, loginSchema } = require('../validation/authSchemas');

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
router.post('/register', validateBody(registerSchema), requireDatabase, register);
router.post('/login', validateBody(loginSchema), requireDatabase, login);
router.post('/refresh', requireDatabase, refresh);
router.post('/logout', requireDatabase, logout);

module.exports = router;
