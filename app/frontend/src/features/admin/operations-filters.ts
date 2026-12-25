import { adminPageNumber } from './admin-list-path';

export type OperationsSection =
  'categories' | 'users' | 'orders' | 'audit-logs';
export type OperationsPath =
  | `/admin/${OperationsSection}`
  | `/admin/${OperationsSection}?${string}`
  | `/admin/orders/${string}`;
export type OperationsFilters = Record<string, string>;
const statuses: Record<OperationsSection, readonly string[]> = {
  categories: ['active', 'inactive', 'deleted'],
  users: ['active', 'suspended', 'deleted'],
  orders: [
    'pending_confirmation',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
    'return_requested',
    'returned',
  ],
  'audit-logs': [],
};
const fields = {
  categories: ['q', 'status'],
  users: ['q', 'status'],
  orders: ['q', 'status', 'customer', 'from', 'to'],
  'audit-logs': ['action', 'actor', 'resource', 'resourceId', 'from', 'to'],
} as const;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return (
    !Number.isNaN(date.valueOf()) &&
    date.toISOString().slice(0, 10) === value &&
    !value.startsWith('0000')
  );
}
export function operationsFilters(
  section: OperationsSection,
  source: Record<string, unknown>,
): OperationsFilters {
  const result: OperationsFilters = {};
  for (const key of fields[section]) {
    const raw = source[key];
    if (typeof raw !== 'string') continue;
    const value = raw.trim();
    if (!value || value.includes('\0')) continue;
    if (key === 'status' && !statuses[section].includes(value)) continue;
    if ((key === 'actor' || key === 'resourceId') && !uuid.test(value))
      continue;
    if ((key === 'from' || key === 'to') && !isDate(value)) continue;
    const max =
      key === 'action' || key === 'resource'
        ? 100
        : section === 'categories'
          ? 140
          : 320;
    if (value.length > max) continue;
    result[key] = value;
  }
  if (result.from && result.to && result.from > result.to) {
    delete result.from;
    delete result.to;
  }
  const page = adminPageNumber(source.page);
  if (page && page > 1) result.page = String(page);
  return result;
}
export function operationsHref(
  section: OperationsSection,
  filters: OperationsFilters,
): OperationsPath {
  const query = new URLSearchParams(filters).toString();
  return query ? `/admin/${section}?${query}` : `/admin/${section}`;
}
export function operationsReturnPath(path: string): OperationsPath | undefined {
  const detail = /^\/admin\/orders\/([^/?#]+)(?:\?([^#]*))?$/.exec(path);
  if (detail?.[1] && uuid.test(detail[1])) {
    const params = new URLSearchParams(detail[2]);
    const normalized = operationsFilters('orders', Object.fromEntries(params));
    if (
      [...params.keys()].some(
        (key) =>
          params.getAll(key).length !== 1 ||
          normalized[key] !== params.get(key),
      )
    )
      return;
    const query = new URLSearchParams(normalized).toString();
    return query
      ? `/admin/orders/${detail[1]}?${query}`
      : `/admin/orders/${detail[1]}`;
  }
  const match =
    /^\/admin\/(categories|users|orders|audit-logs)(?:\?([^#]*))?$/.exec(path);
  if (!match) return;
  const section = match[1] as OperationsSection;
  const params = new URLSearchParams(match[2]);
  const normalized = operationsFilters(section, Object.fromEntries(params));
  if (
    [...params.keys()].some(
      (key) =>
        params.getAll(key).length !== 1 || normalized[key] !== params.get(key),
    )
  )
    return;
  return operationsHref(section, normalized);
}
