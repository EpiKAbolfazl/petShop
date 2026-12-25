import { describe, expect, it } from 'vitest';
import { adminOrderTransitions } from '../src/modules/admin/admin-operations.service.ts';
import {
  auditQuery,
  categoryBody,
  categoryVisibility,
  customerUpdate,
  orderQuery,
  orderUpdate,
} from '../src/modules/admin/admin-operations.validation.ts';

describe('administrator operation rules', () => {
  it('only allows the documented transitions and does not reopen terminal orders', () => {
    expect(adminOrderTransitions).toEqual({
      pending_confirmation: ['confirmed', 'cancelled'],
      confirmed: ['processing', 'cancelled'],
      processing: ['shipped', 'cancelled'],
      shipped: ['delivered'],
      delivered: ['return_requested'],
      return_requested: ['returned'],
      cancelled: [],
      returned: [],
    });
  });
  it('rejects invalid category inputs and unknown fields', () => {
    const input = {
      name: 'Category',
      slug: 'category',
      description: '',
      parentId: null,
      sortOrder: 0,
    };
    expect(categoryBody.safeParse(input).success).toBe(true);
    for (const override of [
      { sortOrder: -1 },
      { slug: 'a/b' },
      { parentId: 'invalid' },
      { name: ' ' },
      { isActive: true },
    ])
      expect(categoryBody.safeParse({ ...input, ...override }).success).toBe(
        false,
      );
    expect(
      categoryVisibility.safeParse({
        status: 'deleted',
        revision: '123.000000',
      }).success,
    ).toBe(true);
  });
  it('restricts account status and validates order decisions and date filters', () => {
    expect(
      customerUpdate.safeParse({ status: 'deleted', revision: '123.000000' })
        .success,
    ).toBe(false);
    expect(
      customerUpdate.safeParse({
        status: 'active',
        revision: '123.000000',
        role: 'admin',
      }).success,
    ).toBe(false);
    expect(
      orderUpdate.safeParse({
        previousStatus: 'confirmed',
        status: 'processing',
        reason: '',
      }).success,
    ).toBe(true);
    expect(
      orderUpdate.safeParse({
        previousStatus: 'confirmed',
        status: 'invalid',
        reason: '',
      }).success,
    ).toBe(false);
    expect(orderQuery.safeParse({ from: '2026-02-30' }).success).toBe(false);
    expect(
      orderQuery.safeParse({ from: '2026-10-01', to: '2026-09-01' }).success,
    ).toBe(false);
    expect(auditQuery.safeParse({ actor: 'invalid' }).success).toBe(false);
    expect(
      auditQuery.safeParse({
        resource: 'order',
        action: 'order.status_changed',
        from: '2026-01-01',
        to: '2026-12-31',
      }).success,
    ).toBe(true);
  });
});
