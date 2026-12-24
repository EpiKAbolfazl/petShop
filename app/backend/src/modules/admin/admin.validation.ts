import { z } from 'zod';
import { paginationFields } from '../../shared/http/pagination.ts';

const moderationStatus = z.enum(['approved', 'rejected', 'hidden']);
const reason = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => !value.includes('\0'));

export const adminCommentsQuery = z.strictObject({
  ...paginationFields,
  status: z.enum(['pending', ...moderationStatus.options]).optional(),
  product: z
    .string()
    .trim()
    .max(240)
    .refine((value) => !value.includes('\0'))
    .optional(),
});

export type AdminCommentsQuery = z.output<typeof adminCommentsQuery>;

export const commentModerationBody = z.strictObject({
  status: moderationStatus,
  reason: reason.optional(),
  revision: z.string().regex(/^\d{1,20}\.\d{6}$/),
});
