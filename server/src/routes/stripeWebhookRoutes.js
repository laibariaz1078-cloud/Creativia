const express = require('express');
const requireSupabaseBackend = require('../middleware/requireSupabaseBackend');
const { handleStripeWebhook } = require('../services/supabaseBillingService');

const router = express.Router();

router.post('/', express.raw({ type: 'application/json', limit: '1mb' }), (req, _res, next) => {
  console.info('[stripe] webhook request received', {
    signaturePresent: Boolean(req.get('stripe-signature')),
  });
  next();
}, requireSupabaseBackend, async (req, res) => {
  const result = await handleStripeWebhook(req.body, req.get('stripe-signature'));
  res.json(result);
});

module.exports = router;
