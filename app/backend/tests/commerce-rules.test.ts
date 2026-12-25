import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { StoredCartItem } from '../src/modules/carts/cart.repository.ts';
import { summarizeCart } from '../src/modules/carts/cart.service.ts';
import {
  checkoutKeySchema,
  checkoutSchema,
} from '../src/modules/orders/order.validation.ts';
import { requireRole } from '../src/shared/middleware/authentication.middleware.ts';

const product: StoredCartItem = {
  productId: '10000000-0000-4000-8000-000000000001',
  title: 'Fixture product',
  slug: 'fixture-product',
  unitPriceToman: '9007199254740993',
  quantity: 3,
  availableQuantity: 10,
  isAvailable: true,
};

describe('checkout rules', () => {
  it('keeps monetary totals exact above the safe integer range', () => {
    const cart = summarizeCart([
      product,
      { ...product, productId: 'second', quantity: 2, unitPriceToman: '11' },
    ]);
    expect(cart.items.map(({ lineTotalToman }) => lineTotalToman)).toEqual([
      '27021597764222979',
      '22',
    ]);
    expect(cart).toMatchObject({
      subtotalToman: '27021597764223001',
      deliveryToman: '0',
      totalToman: '27021597764223001',
      itemCount: 5,
    });
    expect(summarizeCart([])).toMatchObject({ totalToman: '0', itemCount: 0 });
  });

  it('ignores item order but detects changes between equal-price products', () => {
    const first = { ...product, quantity: 1 };
    const second = { ...product, productId: 'second', quantity: 2 };
    const baseline = summarizeCart([first, second]);
    const changed = summarizeCart([
      { ...first, quantity: 2 },
      { ...second, quantity: 1 },
    ]);
    expect(summarizeCart([second, first]).version).toBe(baseline.version);
    expect(changed.totalToman).toBe(baseline.totalToman);
    expect(changed.version).not.toBe(baseline.version);
  });

  it('validates checkout snapshots and rejects client-submitted totals', () => {
    const valid = { addressId: product.productId, cartVersion: 'a'.repeat(64) };
    expect(checkoutSchema.safeParse(valid).success).toBe(true);
    expect(
      checkoutSchema.safeParse({ ...valid, totalToman: '1' }).success,
    ).toBe(false);
    expect(
      checkoutSchema.safeParse({ ...valid, cartVersion: 'a'.repeat(63) })
        .success,
    ).toBe(false);
    expect(checkoutKeySchema.safeParse('order-attempt_1').success).toBe(true);
    expect(checkoutKeySchema.safeParse('a'.repeat(201)).success).toBe(false);
  });
});

describe('administrator authorization', () => {
  it('allows an administrator and distinguishes unauthenticated and forbidden requests', () => {
    const middleware = requireRole('admin');
    const next = vi.fn();
    const response = {} as Response;
    middleware({} as Request, response, next);
    middleware(
      { authenticatedUser: { id: 'guest-1', role: 'customer' } } as Request,
      response,
      next,
    );
    middleware(
      { authenticatedUser: { id: 'admin-1', role: 'admin' } } as Request,
      response,
      next,
    );
    expect(next.mock.calls).toEqual([
      [
        expect.objectContaining({
          status: 401,
          code: 'AUTHENTICATION_REQUIRED',
        }),
      ],
      [expect.objectContaining({ status: 403, code: 'FORBIDDEN' })],
      [],
    ]);
  });
});
