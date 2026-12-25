'use client';
import type { AdminCategory, AdminCategoryInput } from '@petshop/contracts';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Dialog } from '../../components/ui/modal';
import {
  adminCopy,
  adminOperationsCopy as copy,
  adminProductCopy as product,
  customerCopy,
  feedbackCopy,
  uiCopy,
} from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import {
  DashboardTitle,
  CustomerLoading,
  CustomerError,
} from '../customer/dashboard-feedback';
import { feedbackNumber } from '../feedback/feedback-message';
import { listCatalogCategories } from '../storefront/catalog-api';
import { normalizeDigits } from '../auth/auth-form-data';
import { adminKey } from './admin-api';
import { useAdmin } from './admin-shell';
import type { OperationsFilters } from './operations-filters';
import {
  OperationFilters,
  OperationNotice,
  OperationStatus,
  OperationsResults,
  OperationsTable,
  operationError,
} from './operations-ui';

type Selection =
  | { kind: 'edit'; category?: AdminCategory }
  | {
      kind: 'status';
      category: AdminCategory;
      status: AdminCategory['status'];
    };

function CategoryEditor({
  category,
  onClose,
  onSaved,
}: {
  category?: AdminCategory | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { api } = useAdmin();
  const parents = useQuery({
    queryKey: ['admin-category-parents'],
    queryFn: listCatalogCategories,
    refetchOnWindowFocus: false,
  });
  const [sort, setSort] = useState(String(category?.sortOrder ?? 0));
  const [sortError, setSortError] = useState(false);
  const sortInput = useRef<HTMLInputElement>(null);
  const mutation = useMutation({
    mutationFn: (body: AdminCategoryInput) =>
      category
        ? api.updateCategory(category.id, {
            ...body,
            revision: category.revision,
          })
        : api.createCategory(body),
    onSuccess: onSaved,
  });
  const stale =
    mutation.error instanceof ApiError &&
    ['CATEGORY_CHANGED', 'CATEGORY_DELETED'].includes(mutation.error.code);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const sortOrder = Number(normalizeDigits(sort));
    if (
      !/^\d+$/.test(normalizeDigits(sort)) ||
      !Number.isInteger(sortOrder) ||
      sortOrder > 2147483647
    ) {
      setSortError(true);
      sortInput.current?.focus();
      return;
    }
    mutation.mutate({
      name: String(data.get('name')).trim(),
      slug: String(data.get('slug')).trim(),
      description: String(data.get('description')).trim(),
      parentId: String(data.get('parentId')) || null,
      sortOrder,
    });
  }
  const descendants = new Set<string>(category ? [category.id] : []);
  if (category && parents.data) {
    for (let i = 0; i < parents.data.length; i++)
      for (const parent of parents.data)
        if (parent.parentId && descendants.has(parent.parentId))
          descendants.add(parent.id);
  }
  const options =
    parents.data?.filter((parent) => !descendants.has(parent.id)) ?? [];
  const fieldError = (field: string) =>
    mutation.error instanceof ApiError && mutation.error.fields?.[field]
      ? product.invalid
      : undefined;
  return (
    <Dialog
      isOpen
      title={category ? copy.editCategory : copy.createCategory}
      onClose={onClose}
      isCloseDisabled={mutation.isPending}
    >
      {parents.isPending ? (
        <CustomerLoading />
      ) : !parents.data ? (
        <CustomerError
          error={parents.error}
          retry={() => void parents.refetch()}
        />
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          <fieldset
            disabled={mutation.isPending || stale}
            className="space-y-3"
          >
            <Input
              label={copy.categoryName}
              name="name"
              required
              maxLength={120}
              dir="auto"
              defaultValue={category?.name}
              error={fieldError('name')}
            />
            <Input
              label={product.slug}
              name="slug"
              required
              maxLength={140}
              dir="auto"
              hint={product.slugHint}
              defaultValue={category?.slug}
              error={fieldError('slug')}
            />
            <label className="ui-field">
              {copy.parent}
              <select
                name="parentId"
                className="ui-input"
                defaultValue={category?.parentId ?? ''}
              >
                <option value="">{copy.root}</option>
                {category?.parentId &&
                  !options.some(
                    (parent) => parent.id === category.parentId,
                  ) && (
                    <option value={category.parentId}>
                      {category.parentName}
                    </option>
                  )}
                {options.map((parent) => (
                  <option key={parent.id} value={parent.id}>
                    {parent.name} — {parent.slug}
                  </option>
                ))}
              </select>
            </label>
            <Input
              ref={sortInput}
              label={copy.sortOrder}
              name="sortOrder"
              inputMode="numeric"
              dir="ltr"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setSortError(false);
              }}
              error={sortError ? product.invalid : fieldError('sortOrder')}
            />
            <label className="ui-field">
              {product.description}
              <textarea
                name="description"
                rows={3}
                maxLength={4000}
                className="ui-input"
                dir="auto"
                defaultValue={category?.description}
              />
            </label>
          </fieldset>
          {mutation.error && (
            <p role="alert" className="text-danger">
              {operationError(mutation.error) ?? feedbackCopy.error.description}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={mutation.isPending || stale}>
              {mutation.isPending ? adminCopy.submitting : customerCopy.save}
            </Button>
            <Button
              variant="secondary"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              {uiCopy.cancel}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function CategoryStatusDialog({
  category,
  status,
  onClose,
  onSaved,
}: {
  category: AdminCategory;
  status: AdminCategory['status'];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { api, userId } = useAdmin();
  const action =
    status === 'active'
      ? product.restore
      : status === 'inactive'
        ? product.deactivate
        : product.delete;
  const [page, setPage] = useState(1);
  const impact = useQuery({
    queryKey: [...adminKey(userId), 'category-impact', category.id, page],
    queryFn: ({ signal }) => api.categoryProducts(category.id, page, signal),
    enabled: status !== 'active',
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  });
  const activeProducts =
    impact.data?.meta?.totalItems ?? category.activeProducts;
  const totalPages = impact.data?.meta?.totalPages ?? 0;
  const canGoBack = page > 1 && !impact.isFetching;
  const canGoForward = page < totalPages && !impact.isFetching;
  const isBlocked =
    status === 'deleted' && (category.activeChildren > 0 || activeProducts > 0);
  const mutation = useMutation({
    mutationFn: () =>
      api.setCategoryStatus(category.id, {
        status,
        revision: category.revision,
      }),
    onSuccess: onSaved,
  });
  return (
    <Dialog
      isOpen
      title={action}
      description={
        <>
          <strong className="block">
            <bdi>{category.name}</bdi>
          </strong>
          {status === 'active'
            ? copy.categoryRestore
            : status === 'inactive'
              ? copy.categoryHide
              : copy.categoryDelete}
        </>
      }
      onClose={onClose}
      isCloseDisabled={mutation.isPending}
    >
      <p className="rounded-xl bg-surface-muted p-3">
        {copy.categoryImpact(
          feedbackNumber.format(activeProducts),
          feedbackNumber.format(category.activeChildren),
        )}
      </p>
      {status !== 'active' && (
        <section aria-label={copy.activeProducts} className="space-y-2">
          {impact.isFetching ? (
            <CustomerLoading />
          ) : impact.isError ? (
            <CustomerError
              error={impact.error}
              retry={() => void impact.refetch()}
            />
          ) : impact.data?.data.length ? (
            <>
              <h3 className="font-bold">{copy.activeProducts}</h3>
              <ul className="space-y-1">
                {impact.data.data.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg bg-surface-muted p-2 wrap-anywhere"
                  >
                    <bdi>{item.title}</bdi>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>{page > 1 ? copy.emptyPage : copy.noActiveProducts}</p>
          )}
          {(page > 1 || totalPages > 1) && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                aria-disabled={!canGoBack}
                onClick={() => {
                  if (canGoBack) setPage(page - 1);
                }}
              >
                {uiCopy.previousPage}
              </Button>
              <Button
                variant="secondary"
                aria-disabled={!canGoForward}
                onClick={() => {
                  if (canGoForward) setPage(page + 1);
                }}
              >
                {uiCopy.nextPage}
              </Button>
            </div>
          )}
        </section>
      )}
      {isBlocked && (
        <p role="alert" className="text-danger">
          {copy.categoryInUse}
        </p>
      )}
      {mutation.error && (
        <p role="alert" className="text-danger">
          {operationError(mutation.error) ?? feedbackCopy.error.description}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={status === 'deleted' ? 'secondary' : 'primary'}
          className={status === 'deleted' ? 'text-danger' : ''}
          disabled={
            isBlocked ||
            (status !== 'active' &&
              (impact.isFetching || !impact.data || impact.isError)) ||
            mutation.isPending ||
            (!!mutation.error &&
              mutation.error instanceof ApiError &&
              mutation.error.status === 409)
          }
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? adminCopy.submitting : action}
        </Button>
        <Button
          variant="secondary"
          disabled={mutation.isPending}
          onClick={onClose}
        >
          {uiCopy.cancel}
        </Button>
      </div>
    </Dialog>
  );
}

export function CategoryPanel({ filters }: { filters: OperationsFilters }) {
  const { api, userId, client } = useAdmin();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [notice, setNotice] = useState('');
  const query = useQuery({
    queryKey: [...adminKey(userId), 'categories', filters],
    queryFn: ({ signal }) => api.categories(filters, signal),
  });
  function select(selection: Selection) {
    setNotice('');
    setSelection(selection);
  }
  function close() {
    setSelection(null);
    void query.refetch();
  }
  function saved() {
    setSelection(null);
    setNotice(copy.saved);
    void client.invalidateQueries({ queryKey: adminKey(userId) });
    void client.invalidateQueries({ queryKey: ['admin-category-parents'] });
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DashboardTitle>{copy.categories}</DashboardTitle>
        <Button onClick={() => select({ kind: 'edit' })}>
          {copy.createCategory}
        </Button>
      </div>
      <OperationFilters section="categories" filters={filters} />
      <OperationNotice notice={notice} />
      <OperationsResults
        section="categories"
        filters={filters}
        isPending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
        meta={query.data?.meta}
      >
        <OperationsTable
          title={copy.categories}
          items={query.data?.data ?? []}
          columns={[
            {
              label: copy.categoryName,
              width: 'xl:w-1/4',
              render: (row) => (
                <>
                  <p className="font-bold">
                    <bdi>{row.name}</bdi>
                  </p>
                  <p className="text-sm text-text-secondary">
                    <bdi>{row.slug}</bdi>
                  </p>
                </>
              ),
            },
            {
              label: copy.parent,
              render: (row) => <bdi>{row.parentName ?? copy.root}</bdi>,
            },
            {
              label: copy.sortOrder,
              width: 'xl:w-[10%]',
              render: (row) => feedbackNumber.format(row.sortOrder),
            },
            {
              label: copy.activeProducts,
              width: 'xl:w-[10%]',
              render: (row) => feedbackNumber.format(row.activeProducts),
            },
            {
              label: adminCopy.status,
              render: (row) => (
                <OperationStatus
                  status={row.status}
                  label={product.status[row.status]}
                />
              ),
            },
            {
              label: adminCopy.action,
              width: 'xl:w-1/4',
              render: (row) => (
                <div className="flex flex-wrap gap-2">
                  {row.status !== 'deleted' && (
                    <Button
                      variant="secondary"
                      onClick={() => select({ kind: 'edit', category: row })}
                    >
                      {copy.editCategory}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    onClick={() =>
                      select({
                        kind: 'status',
                        category: row,
                        status: row.status === 'active' ? 'inactive' : 'active',
                      })
                    }
                  >
                    {row.status === 'active'
                      ? product.deactivate
                      : product.restore}
                  </Button>
                  {row.status !== 'deleted' && (
                    <Button
                      variant="quiet"
                      className="text-danger"
                      onClick={() =>
                        select({
                          kind: 'status',
                          category: row,
                          status: 'deleted',
                        })
                      }
                    >
                      {product.delete}
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </OperationsResults>
      {selection?.kind === 'edit' && (
        <CategoryEditor
          category={selection.category}
          onClose={close}
          onSaved={saved}
        />
      )}
      {selection?.kind === 'status' && (
        <CategoryStatusDialog
          category={selection.category}
          status={selection.status}
          onClose={close}
          onSaved={saved}
        />
      )}
    </div>
  );
}
