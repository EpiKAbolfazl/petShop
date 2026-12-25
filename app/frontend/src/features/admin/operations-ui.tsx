'use client';
import { useRouter } from 'next/navigation';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Pagination } from '../../components/ui/pagination';
import { Badge, Card, type BadgeTone } from '../../components/ui/surfaces';
import {
  adminCopy,
  adminOperationsCopy as copy,
  adminProductCopy,
  customerCopy,
  orderCopy,
} from '../../content/fa';
import { CustomerError, CustomerLoading } from '../customer/dashboard-feedback';
import { feedbackDate, feedbackNumber } from '../feedback/feedback-message';
import { ApiError } from '../../lib/api/client';
import type { PaginationMeta } from '@petshop/contracts';
import {
  operationsFilters,
  operationsHref,
  type OperationsFilters,
  type OperationsSection,
} from './operations-filters';

export const formatDate = (date: string) => feedbackDate.format(new Date(date));

const operationDateTime = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'Asia/Tehran',
});

export const formatDateTime = (date: string) =>
  operationDateTime.format(new Date(date));

export function OperationStatus({
  status,
  label,
}: {
  status: string;
  label: string;
}) {
  const tone: BadgeTone = [
    'active',
    'confirmed',
    'delivered',
    'returned',
  ].includes(status)
    ? 'success'
    : ['deleted', 'suspended', 'cancelled'].includes(status)
      ? 'danger'
      : 'warning';
  return (
    <Badge tone={tone}>
      <span aria-hidden="true" className="me-1">
        {tone === 'success' ? '✓' : tone === 'danger' ? '×' : '◷'}
      </span>
      {label}
    </Badge>
  );
}
export function OperationFilters({
  section,
  filters,
}: {
  section: OperationsSection;
  filters: OperationsFilters;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(filters);
  const [committed, setCommitted] = useState(filters);
  const [error, setError] = useState('');
  const endDate = useRef<HTMLInputElement>(null);
  if (JSON.stringify(filters) !== JSON.stringify(committed)) {
    setCommitted(filters);
    setDraft(filters);
    setError('');
  }
  const statuses =
    section === 'categories'
      ? adminProductCopy.status
      : section === 'users'
        ? copy.customerStatus
        : orderCopy.statuses;
  function change(key: string, value: string) {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setError('');
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setError(copy.dateRangeError);
      endDate.current?.focus();
      return;
    }
    router.push(
      operationsHref(
        section,
        operationsFilters(section, { ...draft, page: undefined }),
      ),
      { scroll: false },
    );
  }
  const textField = (
    key: string,
    label: string,
    maxLength = 320,
    pattern?: string,
  ) => (
    <Input
      key={key}
      name={key}
      label={label}
      dir="auto"
      value={draft[key] ?? ''}
      maxLength={maxLength}
      pattern={pattern}
      onChange={(e) => change(key, e.target.value)}
    />
  );
  const dates = (
    <>
      <Input
        name="from"
        label={copy.from}
        type="date"
        dir="ltr"
        min="0001-01-01"
        max="9999-12-31"
        value={draft.from ?? ''}
        onChange={(e) => change('from', e.target.value)}
      />
      <Input
        ref={endDate}
        name="to"
        label={copy.to}
        type="date"
        dir="ltr"
        min="0001-01-01"
        max="9999-12-31"
        value={draft.to ?? ''}
        onChange={(e) => change('to', e.target.value)}
        error={error || undefined}
      />
    </>
  );
  const uuid =
    '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
  return (
    <Card className="p-4">
      <form
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 items-end"
        onSubmit={submit}
      >
        {section === 'audit-logs' ? (
          <>
            {textField('action', copy.auditAction, 100)}
            {textField('actor', copy.actor, 36, uuid)}
            {textField('resource', copy.resource, 100)}
            {textField('resourceId', copy.resourceId, 36, uuid)}
            {dates}
          </>
        ) : (
          <>
            {textField(
              'q',
              section === 'categories'
                ? copy.categorySearch
                : section === 'users'
                  ? copy.customerSearch
                  : copy.orderSearch,
              section === 'categories' ? 140 : 320,
            )}
            <label className="ui-field">
              {adminCopy.status}
              <select
                name="status"
                className="ui-input"
                value={draft.status ?? ''}
                onChange={(e) => change('status', e.target.value)}
              >
                <option value="">{adminCopy.allStatuses}</option>
                {Object.entries(statuses).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {section === 'orders' && (
              <>
                {textField('customer', copy.orderCustomer)}
                {dates}
              </>
            )}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{adminCopy.applyFilters}</Button>
          <Button
            variant="quiet"
            onClick={() => {
              setDraft({});
              setError('');
              router.push(operationsHref(section, {}), { scroll: false });
            }}
          >
            {copy.clear}
          </Button>
        </div>
      </form>
    </Card>
  );
}
export function OperationsTable<T extends { id: string }>({
  title,
  columns,
  items,
}: {
  title: string;
  columns: { label: string; width?: string; render: (row: T) => ReactNode }[];
  items: T[];
}) {
  return (
    <table
      role="table"
      aria-label={title}
      className="block w-full xl:table xl:table-fixed"
    >
      <thead
        role="rowgroup"
        className="sr-only xl:not-sr-only xl:table-header-group"
      >
        <tr role="row">
          {columns.map((column) => (
            <th
              key={column.label}
              scope="col"
              className={`px-3 py-3 text-start text-sm text-text-secondary ${column.width ?? ''}`}
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="grid gap-3 xl:table-row-group">
        {items.map((row) => (
          <tr
            key={row.id}
            role="row"
            className="grid grid-cols-1 rounded-2xl border border-border-muted bg-surface py-2 sm:grid-cols-2 xl:table-row xl:border-x-0 xl:border-b-0"
          >
            {columns.map((column) => (
              <td
                key={column.label}
                role="cell"
                className="block min-w-0 px-3 py-2 align-top wrap-anywhere xl:table-cell xl:py-4"
              >
                <span
                  aria-hidden="true"
                  className="block text-xs font-semibold text-text-secondary xl:hidden"
                >
                  {column.label}
                </span>
                {column.render(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function OperationsResults({
  section,
  filters,
  isPending,
  error,
  retry,
  meta,
  children,
}: {
  section: OperationsSection;
  filters: OperationsFilters;
  isPending: boolean;
  error: unknown;
  retry: () => void;
  meta?: PaginationMeta | null | undefined;
  children: ReactNode;
}) {
  const page = Number(filters.page ?? 1);
  const total = meta?.totalItems ?? 0;
  const pages = meta?.totalPages ?? 0;
  const isOutOfRange = page > Math.max(1, pages);
  const href = (value: number) =>
    operationsHref(
      section,
      operationsFilters(section, { ...filters, page: String(value) }),
    );
  return (
    <>
      <p
        role="status"
        aria-atomic="true"
        className="text-sm text-text-secondary"
      >
        {!isPending && !error && meta
          ? isOutOfRange
            ? copy.emptyPage
            : total
              ? copy.results(feedbackNumber.format(total))
              : copy.empty
          : ''}
      </p>
      {isPending ? (
        <CustomerLoading />
      ) : error ? (
        <CustomerError error={error} retry={retry} />
      ) : (
        <>
          {total > 0 && !isOutOfRange && children}
          {isOutOfRange ? (
            <ButtonLink variant="secondary" href={href(Math.max(1, pages))}>
              {customerCopy.backToList}
            </ButtonLink>
          ) : (
            <Pagination page={page} totalPages={pages} getHref={href} />
          )}
        </>
      )}
    </>
  );
}
export function OperationNotice({ notice }: { notice: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (notice) ref.current?.focus();
  }, [notice]);
  return (
    <p
      role="status"
      tabIndex={-1}
      ref={ref}
      className={
        notice ? 'rounded-xl bg-surface-muted p-3 text-success' : 'sr-only'
      }
    >
      {notice}
    </p>
  );
}
export function operationError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'CATEGORY_CYCLE') return copy.categoryCycle;
    if (error.code === 'CATEGORY_IN_USE') return copy.categoryInUse;
    if (error.code === 'CATEGORY_SLUG_CONFLICT')
      return copy.categorySlugConflict;
    if (error.code === 'CATEGORY_PARENT_UNAVAILABLE')
      return copy.categoryParentUnavailable;
    if (error.status === 409 || error.status === 404) return copy.changed;
  }
}
