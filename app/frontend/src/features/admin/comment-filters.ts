import type { CommentStatus } from '@petshop/contracts';
import { adminListSearch, adminPageNumber } from './admin-list-path';

const statuses = ['all', 'pending', 'approved', 'rejected', 'hidden'] as const;
const commentsPath = '/admin/comments';

export type AdminCommentsPath =
  typeof commentsPath | `${typeof commentsPath}?${string}`;

export interface AdminCommentFilters {
  status: CommentStatus | 'all';
  product: string;
  page: number;
}

export function adminCommentFilters(
  params: Record<string, string | string[] | undefined>,
): AdminCommentFilters {
  const status = statuses.find((value) => value === params.status) ?? 'pending';
  const product =
    typeof params.product === 'string'
      ? params.product.replaceAll('\0', '').trim().slice(0, 240)
      : '';

  return { status, product, page: adminPageNumber(params.page) ?? 1 };
}

export function adminCommentParams({
  status,
  product,
  page,
}: AdminCommentFilters) {
  const params = new URLSearchParams();
  if (status !== 'all') params.set('status', status);
  if (product) params.set('product', product);
  if (page !== 1) params.set('page', String(page));
  return params;
}

export function adminCommentsHref(
  filters: AdminCommentFilters,
): AdminCommentsPath {
  const params = adminCommentParams(filters);
  if (filters.status === 'all') params.set('status', 'all');
  return `${commentsPath}?${params}`;
}

export function adminCommentsReturnPath(
  value: string,
): AdminCommentsPath | undefined {
  const params = adminListSearch(value, commentsPath, [
    'status',
    'product',
    'page',
  ]);
  if (!params) return;

  const status = params.get('status');
  const product = params.get('product');
  const page = params.get('page');
  if (status !== null && !statuses.some((item) => item === status)) return;
  if (product !== null && (product.length > 240 || product.includes('\0')))
    return;
  if (page !== null && adminPageNumber(page) === undefined) return;

  return params.size ? `${commentsPath}?${params}` : commentsPath;
}
