import type { AdminProduct, AdminProductInput } from '@petshop/contracts';
import { normalizeDigits } from '../auth/auth-form-data';

export function normalizeProductPrice(input: string) {
  const value = normalizeDigits(input.trim());
  if (!/^\d+$/.test(value) && !/^\d{1,3}([,٬])\d{3}(?:\1\d{3})*$/.test(value))
    return;
  const digits = value.replace(/[,٬]/g, '');
  if (digits.length <= 19 && BigInt(digits) <= 9223372036854775807n)
    return BigInt(digits).toString();
}

export function productFormValues(product: AdminProduct): AdminProductInput {
  return {
    title: product.title,
    slug: product.slug,
    categoryId: product.category.id,
    description: product.description,
    priceToman: product.priceToman,
    stockQuantity: product.stockQuantity,
    isFeatured: product.isFeatured,
  };
}

export function rebaseProductDraft(
  previous: AdminProductInput,
  draft: AdminProductInput,
  latest: AdminProductInput,
) {
  const values = { ...latest };
  const conflicts: (keyof AdminProductInput)[] = [];

  function mergeField<Key extends keyof AdminProductInput>(key: Key) {
    if (draft[key] === previous[key]) return;
    if (latest[key] !== previous[key] && latest[key] !== draft[key]) {
      conflicts.push(key);
      return;
    }
    values[key] = draft[key];
  }

  for (const key of Object.keys(latest) as (keyof AdminProductInput)[])
    mergeField(key);
  return { values, conflicts };
}
