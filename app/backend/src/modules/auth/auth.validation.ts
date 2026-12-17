import { z } from 'zod';

export function normalizeMobile(value: string): string {
  const compact = value.trim().replace(/[\s()-]/g, '');
  if (compact.startsWith('+98')) return '0' + compact.slice(3);
  if (compact.startsWith('0098')) return '0' + compact.slice(4);
  if (compact.startsWith('98')) return '0' + compact.slice(2);
  return compact;
}

export const mobileSchema = z
  .string()
  .transform(normalizeMobile)
  .pipe(z.string().regex(/^09\d{9}$/, 'Mobile number format is invalid.'));

export const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .regex(
    /^[A-Za-z0-9_.-]+$/,
    'Username may contain Latin letters, numbers, dots, dashes, and underscores.',
  );

export const emailSchema = z
  .string()
  .trim()
  .transform((value) => value.toLocaleLowerCase('en-US'))
  .pipe(z.email().max(320));

const passwordSchema = z.string().min(12).max(128);
const otpSchema = z.string().regex(/^\d{6}$/, 'Code must contain six digits.');

export const registerSchema = z
  .object({
    mobile: mobileSchema,
    username: usernameSchema.optional(),
    email: emailSchema.optional(),
    password: passwordSchema,
    passwordConfirmation: z.string(),
  })
  .strict()
  .refine((value) => value.password === value.passwordConfirmation, {
    path: ['passwordConfirmation'],
    message: 'Password confirmation does not match.',
  });

export const verifyMobileSchema = z
  .object({ mobile: mobileSchema, code: otpSchema })
  .strict();

export const resendOtpSchema = z.object({ mobile: mobileSchema }).strict();

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(320),
    password: z.string().min(1).max(128),
  })
  .strict();

export const forgotPasswordSchema = z.object({ mobile: mobileSchema }).strict();

export const resetPasswordSchema = z
  .object({
    mobile: mobileSchema,
    code: otpSchema,
    password: passwordSchema,
    passwordConfirmation: z.string(),
  })
  .strict()
  .refine((value) => value.password === value.passwordConfirmation, {
    path: ['passwordConfirmation'],
    message: 'Password confirmation does not match.',
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type VerifyMobileInput = z.infer<typeof verifyMobileSchema>;
export type ResendOtpInput = z.infer<typeof resendOtpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export function normalizeIdentifier(identifier: string): string {
  const trimmed = identifier.trim();
  const mobile = normalizeMobile(trimmed);
  return /^09\d{9}$/.test(mobile) ? mobile : trimmed.toLocaleLowerCase('en-US');
}
