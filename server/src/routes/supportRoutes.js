const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { createSupportController } = require('../controllers/supportController');
const { createSupportEmailService } = require('../services/supportEmailService');
const validateBody = require('../middleware/validateBody');
const { supportMessageSchema } = require('../validation/supportSchemas');

function createSupportRouter(emailService = createSupportEmailService()) {
  const router = express.Router();
  const { getSupportConfig, sendSupportMessage } = createSupportController(emailService);
  const supportMessageLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 3,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many support messages. Please try again later.' },
      });
    },
  });

  router.get('/config', getSupportConfig);
  router.post('/messages', supportMessageLimiter, validateBody(supportMessageSchema), sendSupportMessage);
  return router;
}

module.exports = createSupportRouter();
module.exports.createSupportRouter = createSupportRouter;
