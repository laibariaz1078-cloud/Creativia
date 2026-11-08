const express = require('express');
const requireDatabase = require('../middleware/requireDatabase');
const { handleStripeWebhook } = require('../services/stripeBillingService');

const router = express.Router();

router.post('/', express.raw({ type: 'application/json', limit: '1mb' }), (req, _res, next) => {
  console.info('[stripe] webhook request received', {
    signaturePresent: Boolean(req.get('stripe-signature')),
  });
  next();
}, requireDatabase, async (req, res) => {
  const result = await handleStripeWebhook(req.body, req.get('stripe-signature'));
  res.json(result);
});

module.exports = router;
