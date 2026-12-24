import { z } from 'zod';
import {
  paginationFields,
  paginationSchema,
} from '../../shared/http/pagination.ts';

const slug = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[\p{L}\p{M}\p{N}\u200c_-]+$/u);

export const tomanSchema = z
  .string()
  .regex(/^\d{1,19}$/)
  .pipe(
    z.string().refine((value) => BigInt(value) <= 9223372036854775807n, {
      message: 'Price exceeds the supported range.',
    }),
  );

export const categoryQuerySchema = paginationSchema;
export const categoryParamsSchema = z.object({ slug: slug(140) });
export const productSlugSchema = slug(260);
export const productParamsSchema = z.object({ slug: productSlugSchema });

const productFilters = z.strictObject({
  ...paginationFields,
  q: z
    .string()
    .trim()
    .max(100)
    .transform((value) =>
      value
        .toLowerCase()
        .replaceAll('\u064a', '\u06cc')
        .replaceAll('\u0643', '\u06a9')
        .replace(/[\s\u200c]+/gu, ''),
    )
    .pipe(
      z
        .string()
        .min(2)
        .refine((value) => !value.includes('\0'), {
          message: 'Search contains an invalid character.',
        }),
    )
    .optional(),
  availability: z.enum(['in-stock', 'out-of-stock']).optional(),
  minPrice: tomanSchema.optional(),
  maxPrice: tomanSchema.optional(),
  minRating: z
    .string()
    .regex(/^[1-5](?:\.\d)?$/)
    .transform(Number)
    .pipe(z.number().min(1).max(5))
    .optional(),
  featured: z
    .enum(['1', '0'])
    .transform((value) => value === '1')
    .optional(),
  sort: z
    .enum(['newest', 'price-asc', 'price-desc', 'rating'])
    .default('newest'),
});

function hasValidPriceRange({
  minPrice,
  maxPrice,
}: Pick<z.output<typeof productFilters>, 'minPrice' | 'maxPrice'>) {
  return (
    minPrice === undefined ||
    maxPrice === undefined ||
    BigInt(minPrice) <= BigInt(maxPrice)
  );
}

const priceRangeError = {
  path: ['maxPrice'],
  message: 'Maximum price must be at least the minimum price.',
};

export const productQuerySchema = productFilters
  .extend({ category: slug(140).optional() })
  .refine(hasValidPriceRange, priceRangeError);
export const categoryProductsQuerySchema = productFilters.refine(
  hasValidPriceRange,
  priceRangeError,
);

export type CategoryQuery = z.output<typeof categoryQuerySchema>;
export type ProductQuery = z.output<typeof productQuerySchema>;
