const express = require('express');
const { z } = require('zod');
const authenticate = require('../middleware/authenticateSupabase');
const requireSupabaseBackend = require('../middleware/requireSupabaseBackend');
const validateBody = require('../middleware/validateBody');
const {
  completeCheckoutSession,
  createCheckoutSession,
  createCustomerPortalSession,
  finishDownload,
  getAccountEntitlements,
  getStripePlanCatalogForClient,
  refreshCheckoutSubscription,
  reserveDownload,
} = require('../services/supabaseBillingService');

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
  res.json(await getStripePlanCatalogForClient());
});

router.get('/me', authenticate, requireSupabaseBackend, async (req, res) => {
  res.json({ entitlements: await getAccountEntitlements(req.auth.userId) });
});

router.post('/checkout', authenticate, requireSupabaseBackend, validateBody(checkoutBodySchema), async (req, res) => {
  res.status(201).json(await createCheckoutSession(req.auth.user, req.validatedBody.planType));
});

router.post('/checkout/complete', authenticate, requireSupabaseBackend, validateBody(checkoutCompletionBodySchema), async (req, res) => {
  const result = await completeCheckoutSession(req.auth.user, req.validatedBody.sessionId);
  res.json({
    ...result,
    entitlements: await getAccountEntitlements(req.auth.userId),
  });
});

router.post('/refresh', authenticate, requireSupabaseBackend, async (req, res) => {
  const result = await refreshCheckoutSubscription(req.auth.user);
  res.json(result);
});

router.post('/portal', authenticate, requireSupabaseBackend, async (req, res) => {
  res.json(await createCustomerPortalSession(req.auth.userId));
});

router.post('/downloads/reservations', authenticate, requireSupabaseBackend, validateBody(reservationBodySchema), async (req, res) => {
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
router.post('/downloads/reservations/:requestId/complete', authenticate, requireSupabaseBackend, async (req, res) => {
  res.json({ reservation: await finishDownload(req.auth.userId, req.params.requestId, true) });
});
router.post('/downloads/reservations/:requestId/fail', authenticate, requireSupabaseBackend, async (req, res) => {
  res.json({ reservation: await finishDownload(req.auth.userId, req.params.requestId, false) });
});

module.exports = router;
