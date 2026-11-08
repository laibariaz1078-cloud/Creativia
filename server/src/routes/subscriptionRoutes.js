const express = require('express');
const { z } = require('zod');
const authenticate = require('../middleware/authenticate');
const requireDatabase = require('../middleware/requireDatabase');
const requireActiveUser = require('../middleware/requireActiveUser');
const validateBody = require('../middleware/validateBody');
const { getAccountEntitlements } = require('../services/entitlementService');
const {
  completeCheckoutSession,
  createCheckoutSession,
  createCustomerPortalSession,
  getStripePlanCatalog,
  refreshCheckoutSubscription,
} = require('../services/stripeBillingService');
const { finishDownload, reserveDownload } = require('../services/downloadQuotaService');

const router = express.Router();
const checkoutBodySchema = z.object({
  planType: z.enum(['monthly', 'yearly']),
}).strict();
const checkoutCompletionBodySchema = z.object({
  sessionId: z.string().regex(/^cs_test_[A-Za-z0-9]+$/),
}).strict();
const reservationIdSchema = z.string()
  .min(16)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/);
const reservationBodySchema = z.object({ requestId: reservationIdSchema }).strict();

router.get('/plans', async (_req, res) => {
  res.json(await getStripePlanCatalog());
});

router.get('/me', authenticate, requireDatabase, requireActiveUser, async (req, res) => {
  res.json({ entitlements: await getAccountEntitlements(req.auth.userId) });
});

router.post('/checkout', authenticate, requireDatabase, requireActiveUser, validateBody(checkoutBodySchema), async (req, res) => {
  res.status(201).json(await createCheckoutSession(req.auth.userId, req.validatedBody.planType));
});

router.post('/checkout/complete', authenticate, requireDatabase, requireActiveUser, validateBody(checkoutCompletionBodySchema), async (req, res) => {
  const result = await completeCheckoutSession(req.auth.userId, req.validatedBody.sessionId);
  res.json({
    ...result,
    entitlements: await getAccountEntitlements(req.auth.userId),
  });
});

router.post('/refresh', authenticate, requireDatabase, requireActiveUser, async (req, res) => {
  const result = await refreshCheckoutSubscription(req.auth.userId);
  res.json({
    ...result,
    entitlements: await getAccountEntitlements(req.auth.userId),
  });
});

router.post('/portal', authenticate, requireDatabase, requireActiveUser, async (req, res) => {
  res.json(await createCustomerPortalSession(req.auth.userId));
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
