import { describe, expect, it } from 'vitest';
import {
  operationsFilters,
  operationsReturnPath,
  operationsHref,
} from '../src/features/admin/operations-filters';
import { safeReturnPath } from '../src/features/auth/auth-form-data';
const id = '10000000-0000-4000-8000-000000000001';
describe('administrator operation filters', () => {
  it('only preserves section-specific validated query parameters', () => {
    expect(
      operationsFilters('categories', {
        q: ' category ',
        status: 'inactive',
        page: '2',
        actor: id,
      }),
    ).toEqual({ q: 'category', status: 'inactive', page: '2' });
    expect(
      operationsFilters('orders', {
        status: 'unknown',
        from: '2026-02-30',
        to: '2026-03-01',
      }),
    ).toEqual({ to: '2026-03-01' });
    expect(
      operationsFilters('audit-logs', {
        actor: 'bad',
        from: '2026-03-01',
        to: '2026-02-01',
      }),
    ).toEqual({});
  });
  it('preserves filters through sign-in and rejects invalid return paths', () => {
    const path = operationsHref('orders', {
      q: 'PS-1',
      status: 'confirmed',
      page: '2',
    });
    expect(safeReturnPath(path)).toBe(path);
    expect(safeReturnPath('/admin/orders/' + id + '?status=confirmed')).toBe(
      '/admin/orders/' + id + '?status=confirmed',
    );
    expect(safeReturnPath('/admin/categories?status=deleted')).toBe(
      '/admin/categories?status=deleted',
    );
    expect(operationsReturnPath('/admin/users?q=a&q=b')).toBeUndefined();
    expect(operationsReturnPath('/admin/audit-logs?actor=bad')).toBeUndefined();
    expect(
      operationsReturnPath('/admin/orders/' + id + '?next=https://example.com'),
    ).toBeUndefined();
  });
});
