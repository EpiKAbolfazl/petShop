import { z } from 'zod';
import {
  emailSchema,
  mobileSchema,
  usernameSchema,
} from '../auth/auth.validation.ts';

const textField = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !value.includes('\0'));

export const profileUpdateSchema = z
  .strictObject({
    username: usernameSchema.nullable().optional(),
    email: emailSchema.nullable().optional(),
  })
  .refine((value) => value.username !== undefined || value.email !== undefined);

export const addressSchema = z.strictObject({
  recipientName: textField(160),
  mobile: mobileSchema,
  province: textField(100),
  city: textField(100),
  postalAddress: textField(1000),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{10}$/),
  label: textField(80).nullable().optional(),
  isDefault: z.boolean().optional(),
});

export const addressParamsSchema = z.strictObject({ addressId: z.uuid() });
export const favoriteParamsSchema = z.strictObject({ productId: z.uuid() });
