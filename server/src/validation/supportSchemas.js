const { z } = require('zod');

const supportMessageSchema = z.object({
  email: z.string().trim().max(254).email().transform((value) => value.toLowerCase()),
  message: z.string().trim().min(10, 'Message must be at least 10 characters long.').max(4000),
}).strict();

module.exports = { supportMessageSchema };
