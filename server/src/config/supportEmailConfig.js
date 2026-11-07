const { z } = require('zod');

const supportEmailConfigSchema = z.object({
  SMTP_HOST: z.string().trim().min(1),
  SMTP_PORT: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(65535)),
  SMTP_SECURE: z.enum(['true', 'false']).transform((value) => value === 'true'),
  SMTP_USER: z.string().trim().min(1),
  SMTP_PASS: z.string().min(1),
  SMTP_FROM: z.string().trim().email(),
  SUPPORT_EMAIL: z.string().trim().email(),
});

function getSupportEmailConfig(env = process.env) {
  const parsed = supportEmailConfigSchema.safeParse(env);
  if (!parsed.success) return { configured: false };

  return {
    configured: true,
    host: parsed.data.SMTP_HOST,
    port: parsed.data.SMTP_PORT,
    secure: parsed.data.SMTP_SECURE,
    user: parsed.data.SMTP_USER,
    password: parsed.data.SMTP_PASS,
    from: parsed.data.SMTP_FROM,
    supportEmail: parsed.data.SUPPORT_EMAIL,
  };
}

module.exports = { getSupportEmailConfig };
