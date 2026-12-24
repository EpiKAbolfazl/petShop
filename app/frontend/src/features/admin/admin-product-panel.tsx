'use client';

import type {
  AdminProductStatus,
  AdminProductSummary,
} from '@petshop/contracts';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Pagination } from '../../components/ui/pagination';
import { Badge, Card, type BadgeTone } from '../../components/ui/surfaces';
import {
  adminCopy,
  adminImageCopy,
  adminProductCopy,
  customerCopy,
} from '../../content/fa';
import { toman } from '../commerce/commerce-feedback';
import {
  CustomerError,
  CustomerLoading,
  DashboardTitle,
} from '../customer/dashboard-feedback';
import { feedbackNumber } from '../feedback/feedback-message';
import { adminProductsKey, overviewKey } from './admin-api';
import {
  ProductEditorDialog,
  ProductStateDialog,
} from './admin-product-dialogs';
import { useAdmin } from './admin-shell';
import { ProductImagesDialog } from './admin-product-images';
import {
  adminProductFilters,
  adminProductsHref,
  type AdminProductFilters,
} from './product-filters';

const copy = adminProductCopy;
const appearances: Record<
  AdminProductStatus,
  { tone: BadgeTone; icon: string }
> = {
  active: { tone: 'success', icon: '✓' },
  inactive: { tone: 'warning', icon: '−' },
  deleted: { tone: 'neutral', icon: '×' },
};

type ProductDialog =
  | { kind: 'editor'; productId: string | null }
  | { kind: 'visibility' | 'delete'; product: AdminProductSummary }
  | { kind: 'images'; product: AdminProductSummary };

function ProductFilters({ filters }: { filters: AdminProductFilters }) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => ({
    committed: filters,
    q: filters.q,
    status: String(filters.status),
  }));

  if (
    draft.committed.q !== filters.q ||
    draft.committed.status !== filters.status
  ) {
    setDraft({ committed: filters, q: filters.q, status: filters.status });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = adminProductFilters({ q: draft.q, status: draft.status });
    setDraft({ committed: filters, q: next.q, status: next.status });
    router.push(adminProductsHref(next), { scroll: false });
  }

  return (
    <Card>
      <form
        className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
        onSubmit={handleSubmit}
      >
        <Input
          label={copy.search}
          name="q"
          dir="auto"
          maxLength={260}
          value={draft.q}
          onChange={(event) => setDraft({ ...draft, q: event.target.value })}
        />
        <label className="ui-field">
          {adminCopy.status}
          <select
            className="ui-input"
            name="status"
            value={draft.status}
            onChange={(event) =>
              setDraft({ ...draft, status: event.target.value })
            }
          >
            <option value="all">{adminCopy.allStatuses}</option>
            {Object.entries(copy.status).map(([status, label]) => (
              <option value={status} key={status}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">{adminCopy.applyFilters}</Button>
      </form>
    </Card>
  );
}

function ProductRows({
  products,
  onSelect,
}: {
  products: AdminProductSummary[];
  onSelect: (dialog: ProductDialog) => void;
}) {
  const cell = 'block min-w-0 px-4 py-2 align-top xl:table-cell xl:py-4';

  return (
    <table
      role="table"
      aria-label={copy.title}
      className="block w-full xl:table xl:table-fixed"
    >
      <thead
        role="rowgroup"
        className="sr-only xl:not-sr-only xl:table-header-group"
      >
        <tr role="row" className="text-sm text-text-secondary">
          <th scope="col" className="w-[27%] px-4 py-3 text-start">
            {copy.productName}
          </th>
          <th scope="col" className="w-[18%] px-4 py-3 text-start">
            {copy.price}
          </th>
          <th scope="col" className="w-[14%] px-4 py-3 text-start">
            {copy.stock}
          </th>
          <th scope="col" className="w-[14%] px-4 py-3 text-start">
            {adminCopy.status}
          </th>
          <th scope="col" className="w-[27%] px-4 py-3 text-start">
            {adminCopy.action}
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup" className="grid gap-3 xl:table-row-group">
        {products.map((product) => {
          const { tone, icon } = appearances[product.status];
          return (
            <tr
              role="row"
              key={product.id}
              className="block rounded-2xl border border-border-muted bg-surface py-2 xl:table-row xl:border-x-0 xl:border-b-0"
            >
              <td role="cell" className={cell}>
                <p className="font-extrabold [overflow-wrap:anywhere]">
                  <bdi>{product.title}</bdi>
                </p>
                <p className="text-sm text-text-secondary [overflow-wrap:anywhere]">
                  <bdi>{product.slug}</bdi>
                </p>
                <p className="text-sm text-text-secondary [overflow-wrap:anywhere]">
                  <bdi>{product.category.name}</bdi>
                </p>
                {!product.category.isAvailable && (
                  <p className="text-sm text-warning">
                    {copy.unavailableCategory}
                  </p>
                )}
              </td>
              <td role="cell" className={cell}>
                <p className="[overflow-wrap:anywhere]">
                  {toman(product.priceToman)}
                </p>
              </td>
              <td role="cell" className={cell}>
                <p>
                  <span className="me-1 text-sm text-text-secondary xl:hidden">
                    {copy.stock}
                  </span>
                  {feedbackNumber.format(product.stockQuantity)}
                </p>
              </td>
              <td role="cell" className={cell}>
                <div className="flex flex-wrap gap-2">
                  <Badge tone={tone}>
                    <span aria-hidden="true" className="me-1">
                      {icon}
                    </span>
                    {copy.status[product.status]}
                  </Badge>
                  {product.isFeatured && (
                    <Badge tone="info">{copy.featured}</Badge>
                  )}
                </div>
              </td>
              <td role="cell" className={cell}>
                <div className="grid grid-cols-2 gap-2 text-sm sm:flex sm:flex-wrap xl:grid [&>.ui-button]:min-w-0 [&>.ui-button]:px-2">
                  <Button
                    variant="secondary"
                    onClick={() =>
                      onSelect({ kind: 'editor', productId: product.id })
                    }
                  >
                    {copy.edit}
                  </Button>
                  <Button
                    variant="secondary"
                    aria-label={adminImageCopy.actionFor(product.title)}
                    onClick={() => onSelect({ kind: 'images', product })}
                  >
                    {adminImageCopy.action}
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={() => onSelect({ kind: 'visibility', product })}
                  >
                    {product.status === 'active'
                      ? copy.deactivate
                      : copy.restore}
                  </Button>
                  {product.status !== 'deleted' && (
                    <Button
                      variant="quiet"
                      className="text-danger"
                      onClick={() => onSelect({ kind: 'delete', product })}
                    >
                      {copy.delete}
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function AdminProductPanel({
  filters,
}: {
  filters: AdminProductFilters;
}) {
  const { api, client, userId } = useAdmin();
  const [dialog, setDialog] = useState<ProductDialog | null>(null);
  const [notice, setNotice] = useState('');
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const result = useQuery({
    queryKey: [...adminProductsKey(userId), 'list', filters],
    queryFn: ({ signal }) => api.listProducts(filters, signal),
  });

  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  function handleSelect(next: ProductDialog) {
    setNotice('');
    setDialog(next);
  }

  function handleReload() {
    setDialog(null);
    void client.invalidateQueries({ queryKey: adminProductsKey(userId) });
  }

  function handleSaved(message: string) {
    setNotice(message);
    handleReload();
    void client.invalidateQueries({ queryKey: overviewKey(userId) });
  }

  const getHref = (page: number) => adminProductsHref({ ...filters, page });
  const totalPages = result.data?.meta?.totalPages ?? 0;
  const totalItems =
    result.data?.meta?.totalItems ?? result.data?.data.length ?? 0;
  const isEmpty = result.isSuccess && result.data.data.length === 0;
  const resultSummary = !result.isSuccess
    ? ''
    : totalItems === 0
      ? copy.empty
      : isEmpty
        ? copy.emptyPage
        : copy.results(feedbackNumber.format(totalItems));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DashboardTitle>{copy.title}</DashboardTitle>
        <Button
          onClick={() => handleSelect({ kind: 'editor', productId: null })}
        >
          {copy.add}
        </Button>
      </div>
      <ProductFilters filters={filters} />
      <p
        role="status"
        ref={noticeRef}
        tabIndex={-1}
        className={
          notice ? 'rounded-xl bg-surface-muted p-3 text-success' : 'sr-only'
        }
      >
        {notice}
      </p>
      <p
        role="status"
        aria-atomic="true"
        className={isEmpty ? 'ui-card p-5' : 'sr-only'}
      >
        <span key={getHref(filters.page)}>{resultSummary}</span>
      </p>
      {result.isError ? (
        <CustomerError
          error={result.error}
          retry={() => void result.refetch()}
        />
      ) : !result.data ? (
        <CustomerLoading />
      ) : (
        <>
          {result.data.data.length > 0 && (
            <ProductRows products={result.data.data} onSelect={handleSelect} />
          )}
          {filters.page > Math.max(1, totalPages) ? (
            <ButtonLink
              href={getHref(Math.max(1, totalPages))}
              variant="secondary"
            >
              {customerCopy.backToList}
            </ButtonLink>
          ) : (
            <Pagination
              page={filters.page}
              totalPages={totalPages}
              getHref={getHref}
            />
          )}
        </>
      )}
      {dialog?.kind === 'editor' && (
        <ProductEditorDialog
          productId={dialog.productId}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}
      {dialog?.kind === 'images' && (
        <ProductImagesDialog
          product={dialog.product}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog && (dialog.kind === 'visibility' || dialog.kind === 'delete') && (
        <ProductStateDialog
          product={dialog.product}
          action={dialog.kind}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
          onReload={handleReload}
        />
      )}
    </div>
  );
}
