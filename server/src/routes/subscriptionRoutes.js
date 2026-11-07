const express = require('express');
const { z } = require('zod');
const { getPublicSubscriptionPlans } = require('../config/subscriptionPlans');
const authenticate = require('../middleware/authenticate');
const requireDatabase = require('../middleware/requireDatabase');
const requireActiveUser = require('../middleware/requireActiveUser');
const validateBody = require('../middleware/validateBody');
const { getAccountEntitlements } = require('../services/entitlementService');
const { finishDownload, reserveDownload } = require('../services/downloadQuotaService');

const router = express.Router();
const reservationIdSchema = z.string()
  .min(16)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/);
const reservationBodySchema = z.object({ requestId: reservationIdSchema }).strict();

router.get('/plans', (_req, res) => {
  res.json(getPublicSubscriptionPlans());
});

router.get('/me', authenticate, requireDatabase, requireActiveUser, async (req, res) => {
  res.json({ entitlements: await getAccountEntitlements(req.auth.userId) });
});

router.post('/downloads/reservations', authenticate, requireDatabase, requireActiveUser, validateBody(reservationBodySchema), async (req, res) => {
  const reservation = await reserveDownload(req.auth.userId, req.validatedBody.requestId);
  res.status(reservation.idempotent ? 200 : 201).json({ reservation });
});
router.param('requestId', (req, res, next, requestId) => {
  const parsed = reservationIdSchema.safeParse(requestId);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Download request ID is invalid.' } });
    return;
  }
  next();
});
router.post('/downloads/reservations/:requestId/complete', authenticate, requireDatabase, requireActiveUser, async (req, res) => {
  res.json({ reservation: await finishDownload(req.auth.userId, req.params.requestId, true) });
});
router.post('/downloads/reservations/:requestId/fail', authenticate, requireDatabase, requireActiveUser, async (req, res) => {
  res.json({ reservation: await finishDownload(req.auth.userId, req.params.requestId, false) });
});

module.exports = router;
