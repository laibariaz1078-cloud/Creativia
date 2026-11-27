const { z } = require('zod');
const { LEGAL_VERSION } = require('../../../src/config/legalConfig.cjs');

const passwordSchema = z.string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(72, 'Password must not exceed 72 characters.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password is too long.');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: passwordSchema,
  legalVersion: z.literal(LEGAL_VERSION),
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(72)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password is too long.'),
}).strict();

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).optional(),
  phone: z.string().trim().max(40).optional(),
  jobTitle: z.string().trim().max(80).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one profile field must be provided.');

const deleteAccountSchema = z.object({ password: passwordSchema }).strict();
const passwordResetRequestSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
}).strict();
const passwordResetVerifySchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  code: z.string().regex(/^\d{4}$/),
}).strict();
const passwordResetSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  resetAuthorization: z.string().min(32).max(256),
  newPassword: passwordSchema,
  confirmPassword: passwordSchema,
}).strict().refine((value) => value.newPassword === value.confirmPassword, {
  message: 'New password and confirmation do not match.',
  path: ['confirmPassword'],
});
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password is too long.'),
  newPassword: passwordSchema,
  confirmPassword: passwordSchema,
}).strict().refine((value) => value.newPassword === value.confirmPassword, {
  message: 'New password and confirmation do not match.',
  path: ['confirmPassword'],
});
const googleSignInSchema = z.object({
  idToken: z.string().min(100).max(8192),
  legalVersion: z.literal(LEGAL_VERSION),
}).strict();
const googleConsentSchema = googleSignInSchema;
const googleLinkSchema = z.object({
  idToken: z.string().min(100).max(8192),
  currentPassword: z.string().min(1).max(72)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password is too long.'),
}).strict();

module.exports = {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  deleteAccountSchema,
  passwordResetRequestSchema,
  passwordResetVerifySchema,
  passwordResetSchema,
  changePasswordSchema,
  googleSignInSchema,
  googleConsentSchema,
  googleLinkSchema,
};
