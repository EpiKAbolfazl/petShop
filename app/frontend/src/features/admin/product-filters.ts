import type { AdminProductStatus } from '@petshop/contracts';
import { adminListSearch, adminPageNumber } from './admin-list-path';

const productsPath = '/admin/products';
const statuses = ['active', 'inactive', 'deleted'] as const;

export type AdminProductsPath =
  typeof productsPath | `${typeof productsPath}?${string}`;

export interface AdminProductFilters {
  q: string;
  status: AdminProductStatus | 'all';
  page: number;
}

export function adminProductFilters(
  params: Record<string, string | string[] | undefined>,
): AdminProductFilters {
  return {
    q:
      typeof params.q === 'string'
        ? params.q.replaceAll('\0', '').trim().slice(0, 260)
        : '',
    status: statuses.find((value) => value === params.status) ?? 'all',
    page: adminPageNumber(params.page) ?? 1,
  };
}

export function adminProductParams({ q, status, page }: AdminProductFilters) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (status !== 'all') params.set('status', status);
  if (page !== 1) params.set('page', String(page));
  return params;
}

export function adminProductsHref(
  filters: AdminProductFilters,
): AdminProductsPath {
  const search = adminProductParams(filters).toString();
  return search ? `${productsPath}?${search}` : productsPath;
}

export function adminProductsReturnPath(
  value: string,
): AdminProductsPath | undefined {
  if (value === productsPath) return productsPath;
  const params = adminListSearch(value, productsPath, ['q', 'status', 'page']);
  if (!params) return;

  const q = params.get('q');
  const status = params.get('status');
  const page = params.get('page');
  if (q !== null && (q.includes('\0') || q.length > 260)) return;
  if (
    status !== null &&
    status !== 'all' &&
    !statuses.some((item) => item === status)
  )
    return;
  if (page !== null && adminPageNumber(page) === undefined) return;
  return params.size ? `${productsPath}?${params}` : productsPath;
}
