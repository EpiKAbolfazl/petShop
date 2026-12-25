import { z } from 'zod';
import { paginationFields } from '../../shared/http/pagination.ts';
import { categoryParamsSchema } from '../catalog/catalog.validation.ts';

const text = (max: number, min = 0) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((value) => !value.includes('\0'));
const revision = z.string().regex(/^\d{1,20}\.\d{6}$/);
const visibility = z.enum(['active', 'inactive', 'deleted']);
const customerStatus = z.enum(['active', 'suspended', 'deleted']);
const orderStatus = z.enum([
  'pending_confirmation',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'return_requested',
  'returned',
]);
export const resourceParams = z.strictObject({ id: z.uuid() });
export const categoryQuery = z.strictObject({
  ...paginationFields,
  q: text(140).optional(),
  status: visibility.optional(),
});
export const categoryBody = z.strictObject({
  name: text(120, 1),
  slug: categoryParamsSchema.shape.slug,
  description: text(4000),
  parentId: z.uuid().nullable(),
  sortOrder: z.number().int().min(0).max(2147483647),
});
export const categoryUpdate = categoryBody.extend({ revision });
export const categoryVisibility = z.strictObject({
  status: visibility,
  revision,
});
export const customerQuery = z.strictObject({
  ...paginationFields,
  q: text(320).optional(),
  status: customerStatus.optional(),
});
export const customerUpdate = z.strictObject({
  status: z.enum(['active', 'suspended']),
  revision,
});
const dates = { from: z.iso.date().optional(), to: z.iso.date().optional() };
const validDates = (value: {
  from?: string | undefined;
  to?: string | undefined;
}) => !value.from || !value.to || value.from <= value.to;
export const orderQuery = z
  .strictObject({
    ...paginationFields,
    ...dates,
    status: orderStatus.optional(),
    q: text(320).optional(),
    customer: text(320).optional(),
  })
  .refine(validDates);
export const orderUpdate = z.strictObject({
  previousStatus: orderStatus,
  status: orderStatus,
  reason: text(2000),
});
export const auditQuery = z
  .strictObject({
    ...paginationFields,
    ...dates,
    action: text(100).optional(),
    actor: z.uuid().optional(),
    resource: text(100).optional(),
    resourceId: z.uuid().optional(),
  })
  .refine(validDates);
export type CategoryQuery = z.output<typeof categoryQuery>;
export type CustomerQuery = z.output<typeof customerQuery>;
export type OrderQuery = z.output<typeof orderQuery>;
export type AuditQuery = z.output<typeof auditQuery>;
