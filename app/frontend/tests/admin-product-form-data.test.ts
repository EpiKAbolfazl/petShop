import { describe, expect, it } from 'vitest';
import type { AdminProductInput } from '@petshop/contracts';
import {
  normalizeProductPrice,
  rebaseProductDraft,
} from '../src/features/admin/admin-product-form-data';

describe('admin product price input', () => {
  it.each([
    ['۱۲۵۰۰', '12500'],
    ['۱۲٬۵۰۰', '12500'],
    ['12,500', '12500'],
    [' ١٢٬٥٠٠ ', '12500'],
    ['۰۰۰', '0'],
    ['۹٬۲۲۳٬۳۷۲٬۰۳۶٬۸۵۴٬۷۷۵٬۸۰۷', '9223372036854775807'],
  ])('normalizes %s to %s without losing precision', (input, expected) => {
    expect(normalizeProductPrice(input)).toBe(expected);
  });

  it.each([
    '',
    '۱۲٬۵۰',
    '۱۲٬۳۴۵,۶۷۸',
    '۱۲٫۵۰۰',
    '-12500',
    '1e3',
    '9223372036854775808',
  ])('rejects malformed or out-of-range input %s', (input) => {
    expect(normalizeProductPrice(input)).toBeUndefined();
  });
});

describe('admin product draft recovery', () => {
  const original: AdminProductInput = {
    title: 'Original title',
    slug: 'fixture-product',
    categoryId: 'fixture-category',
    description: 'Original description',
    priceToman: '12500',
    stockQuantity: 4,
    isFeatured: false,
  };

  it('preserves distinct edits and leaves competing fields at the latest values', () => {
    const draft = {
      ...original,
      title: 'Draft title',
      description: 'Draft description',
      isFeatured: true,
    };
    const latest = {
      ...original,
      description: 'Latest description',
      stockQuantity: 2,
      isFeatured: true,
    };
    expect(rebaseProductDraft(original, draft, latest)).toEqual({
      values: { ...latest, title: 'Draft title' },
      conflicts: ['description'],
    });
    expect(draft.description).toBe('Draft description');
  });
});
