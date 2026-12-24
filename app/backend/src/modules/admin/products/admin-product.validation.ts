import { z } from 'zod';
import { paginationFields } from '../../../shared/http/pagination.ts';
import {
  productSlugSchema,
  tomanSchema,
} from '../../catalog/catalog.validation.ts';

const text = (max: number, min = 0) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((value) => !value.includes('\0'));

const revision = z.string().regex(/^\d{1,20}\.\d{6}$/);

export const adminProductParams = z.object({ productId: z.uuid() });

export const adminProductsQuery = z.strictObject({
  ...paginationFields,
  q: text(260).optional(),
  status: z.enum(['active', 'inactive', 'deleted']).optional(),
});

export type AdminProductsQuery = z.output<typeof adminProductsQuery>;

export const createAdminProductBody = z.strictObject({
  title: text(240, 1),
  slug: productSlugSchema,
  categoryId: z.uuid(),
  description: text(4000),
  priceToman: tomanSchema,
  stockQuantity: z.number().int().min(0).max(2147483647),
  isFeatured: z.boolean(),
});

export const updateAdminProductBody = createAdminProductBody.extend({
  revision,
});
export const adminProductVisibilityBody = z.strictObject({
  isActive: z.boolean(),
  revision,
});
export const adminProductDeleteBody = z.strictObject({ revision });
