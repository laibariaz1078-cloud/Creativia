const express = require('express');
const { z } = require('zod');
const { ipKeyGenerator, rateLimit } = require('express-rate-limit');
const authenticate = require('../middleware/authenticateSupabase');
const requireSupabaseBackend = require('../middleware/requireSupabaseBackend');
const validateBody = require('../middleware/validateBody');
const { generateGeminiDesign, ALLOWED_TASKS, ALLOWED_TONES } = require('../services/geminiDesignService');

const router = express.Router();
const AI_RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;
const AI_RATE_LIMIT = 40;
const aiBodySchema = z.object({
  module: z.enum(['resume', 'card', 'invite']),
  task: z.enum([...ALLOWED_TASKS]),
  prompt: z.string().trim().min(1).max(500),
  selectedTone: z.enum([...ALLOWED_TONES]).optional(),
  selectedText: z.string().max(800).optional(),
  selectedElement: z.object({
    type: z.enum(['text', 'shape', 'image']),
    fontFamily: z.string().max(40).optional(),
    fontSize: z.number().int().min(6).max(120).optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
  }).optional(),
}).strict();

const aiLimiter = rateLimit({
  windowMs: AI_RATE_LIMIT_WINDOW_MS,
  limit: AI_RATE_LIMIT,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator(req) {
    return req.auth?.userId || ipKeyGenerator(req.ip);
  },
  handler(_req, res) {
    res.status(429).json({
      error: {
        code: 'AI_RATE_LIMITED',
        message: 'You have reached the limit of 40 AI requests in the current 24-hour period.',
      },
    });
  },
});

router.post('/generate',
  authenticate,
  requireSupabaseBackend,
  aiLimiter,
  validateBody(aiBodySchema),
  async (req, res, next) => {
    try {
      const result = await generateGeminiDesign(req.validatedBody);
      res.json(result);
    } catch (error) {
      next(error);
    }
  },
);

module.exports = router;
module.exports.aiLimiter = aiLimiter;
