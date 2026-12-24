'use client';

import type {
  AdminProduct,
  AdminProductInput,
  AdminProductSummary,
  CatalogCategory,
} from '@petshop/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Dialog } from '../../components/ui/modal';
import { adminProductCopy, customerCopy, feedbackCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import { normalizeDigits } from '../auth/auth-form-data';
import { CustomerError, CustomerLoading } from '../customer/dashboard-feedback';
import { listCatalogCategories } from '../storefront/catalog-api';
import { adminProductsKey } from './admin-api';
import {
  normalizeProductPrice,
  productFormValues,
  rebaseProductDraft,
} from './admin-product-form-data';
import { useAdmin } from './admin-shell';

const copy = adminProductCopy;

const productLabels: Record<keyof AdminProductInput, string> = {
  title: copy.productName,
  slug: copy.slug,
  categoryId: copy.category,
  description: copy.description,
  priceToman: copy.price,
  stockQuantity: copy.stock,
  isFeatured: copy.featured,
};

type RecoveredDraft = ReturnType<typeof rebaseProductDraft> & {
  draft: AdminProductInput;
};

function productError(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'PRODUCT_SLUG_CONFLICT':
        return copy.duplicateSlug;
      case 'PRODUCT_CATEGORY_UNAVAILABLE':
        return copy.categoryConflict;
      case 'PRODUCT_CHANGED':
        return copy.changed;
      case 'PRODUCT_NOT_FOUND':
        return copy.unavailable;
      case 'VALIDATION_ERROR':
        return copy.invalidForm;
    }
  }
  return feedbackCopy.error.description;
}

function categoryOptions(categories: CatalogCategory[]) {
  const names = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  return categories.map((category) => {
    const parent = category.parentId ? names.get(category.parentId) : undefined;
    return {
      id: category.id,
      label: parent ? `${parent} / ${category.name}` : category.name,
    };
  });
}

function ProductForm({
  product,
  recovery,
  categories,
  error,
  isPending,
  isStale,
  isReloading,
  hasReloadFailed,
  onReload,
  onSave,
}: {
  product?: AdminProduct | undefined;
  recovery?: RecoveredDraft | undefined;
  categories: CatalogCategory[];
  error: unknown;
  isPending: boolean;
  isStale: boolean;
  isReloading: boolean;
  hasReloadFailed: boolean;
  onReload: () => void;
  onSave: (input: AdminProductInput) => void;
}) {
  const categoryErrorId = useId();
  const descriptionErrorId = useId();
  const priceInput = useRef<HTMLInputElement>(null);
  const recoveryNotice = useRef<HTMLParagraphElement>(null);
  const [hasInvalidPrice, setHasInvalidPrice] = useState(false);
  const initialValues =
    recovery?.values ?? (product && productFormValues(product));
  const options = categoryOptions(categories);
  const oldCategory =
    product && !options.some(({ id }) => id === product.category.id)
      ? product.category
      : undefined;

  useEffect(() => {
    if (recovery) recoveryNotice.current?.focus();
  }, [recovery]);

  function fieldError(field: keyof AdminProductInput) {
    return error instanceof ApiError && error.fields?.[field]
      ? copy.invalid
      : undefined;
  }

  const categoryError =
    error instanceof ApiError && error.code === 'PRODUCT_CATEGORY_UNAVAILABLE'
      ? copy.categoryConflict
      : fieldError('categoryId');
  const slugError =
    error instanceof ApiError && error.code === 'PRODUCT_SLUG_CONFLICT'
      ? copy.duplicateSlug
      : fieldError('slug');
  const descriptionError = fieldError('description');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || isStale) return;
    const data = new FormData(event.currentTarget);
    const field = (name: keyof AdminProductInput) =>
      String(data.get(name) ?? '').trim();
    const stock = normalizeDigits(field('stockQuantity'));
    const priceToman = normalizeProductPrice(field('priceToman'));
    if (priceToman === undefined) {
      setHasInvalidPrice(true);
      priceInput.current?.focus();
      return;
    }

    onSave({
      title: field('title'),
      slug: field('slug'),
      categoryId: field('categoryId'),
      description: field('description'),
      priceToman,
      stockQuantity: /^\d+$/.test(stock) ? Number(stock) : -1,
      isFeatured: data.has('isFeatured'),
    });
  }

  function recoveredValue(
    draft: AdminProductInput,
    field: keyof AdminProductInput,
  ) {
    if (field === 'categoryId')
      return (
        options.find(({ id }) => id === draft.categoryId)?.label ??
        draft.categoryId
      );
    if (field === 'isFeatured')
      return draft.isFeatured ? copy.featuredValue.yes : copy.featuredValue.no;
    return draft[field];
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={isPending} className="space-y-4">
      {recovery && (
        <section className="space-y-2 rounded-xl bg-surface-muted p-3 text-sm">
          <p ref={recoveryNotice} tabIndex={-1} role="status">
            {copy.draftRecovered}
          </p>
          {recovery.conflicts.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-bold">
                {copy.draftConflicts}
              </summary>
              <p className="mt-2">{copy.draftConflictsHint}</p>
              <dl className="mt-2 space-y-2">
                {recovery.conflicts.map((field) => (
                  <div key={field}>
                    <dt className="font-bold">{productLabels[field]}</dt>
                    <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                      <bdi>{recoveredValue(recovery.draft, field)}</bdi>
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </section>
      )}
      <fieldset
        disabled={isPending || isStale}
        className="grid min-w-0 items-start gap-3 sm:grid-cols-2"
      >
        <Input
          label={copy.productName}
          name="title"
          defaultValue={initialValues?.title}
          error={fieldError('title')}
          maxLength={240}
          dir="auto"
          required
        />
        <Input
          label={copy.slug}
          name="slug"
          defaultValue={initialValues?.slug}
          hint={copy.slugHint}
          error={slugError}
          maxLength={260}
          dir="auto"
          required
        />
        <label className="ui-field sm:col-span-2">
          {copy.category}
          <select
            name="categoryId"
            className="ui-input"
            defaultValue={initialValues?.categoryId ?? ''}
            aria-invalid={Boolean(categoryError)}
            aria-describedby={categoryError ? categoryErrorId : undefined}
            required
          >
            <option value="" disabled>
              {copy.selectCategory}
            </option>
            {oldCategory && (
              <option value={oldCategory.id}>
                {oldCategory.name} · {copy.unavailableCategory}
              </option>
            )}
            {options.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          {categoryError && (
            <span id={categoryErrorId} className="ui-field-error" role="alert">
              {categoryError}
            </span>
          )}
        </label>
        <Input
          label={copy.price}
          name="priceToman"
          defaultValue={initialValues?.priceToman}
          ref={priceInput}
          onChange={() => setHasInvalidPrice(false)}
          dir="ltr"
          inputMode="numeric"
          hint={copy.priceHint}
          error={
            hasInvalidPrice || fieldError('priceToman')
              ? copy.invalidPrice
              : undefined
          }
          required
        />
        <Input
          label={copy.stock}
          name="stockQuantity"
          defaultValue={initialValues?.stockQuantity}
          dir="ltr"
          inputMode="numeric"
          maxLength={10}
          error={fieldError('stockQuantity')}
          required
        />
        <label className="ui-field sm:col-span-2">
          {copy.description}
          <textarea
            name="description"
            className="ui-input min-h-24"
            dir="auto"
            rows={4}
            maxLength={4000}
            defaultValue={initialValues?.description}
            aria-invalid={Boolean(descriptionError)}
            aria-describedby={descriptionError ? descriptionErrorId : undefined}
          />
          {descriptionError && (
            <span
              id={descriptionErrorId}
              className="ui-field-error"
              role="alert"
            >
              {descriptionError}
            </span>
          )}
        </label>
        <label className="flex min-h-11 items-center gap-2 sm:col-span-2">
          <input
            type="checkbox"
            name="isFeatured"
            defaultChecked={initialValues?.isFeatured}
            className="size-5 accent-brand-primary"
          />
          {copy.featured}
        </label>
      </fieldset>
      {Boolean(error) && (
        <p role="alert" className="text-sm text-danger">
          {productError(error)}
        </p>
      )}
      {!product && !categories.length && (
        <p role="status">{copy.noAvailableCategories}</p>
      )}
      {isStale ? (
        <>
          {hasReloadFailed && (
            <p role="alert" className="text-sm text-danger">
              {copy.reloadFailed}
            </p>
          )}
          <Button type="button" disabled={isReloading} onClick={onReload}>
            {isReloading ? copy.reloading : copy.reload}
          </Button>
        </>
      ) : (
        <Button
          type="submit"
          disabled={isPending || (!product && !categories.length)}
        >
          {isPending
            ? customerCopy.saving
            : product
              ? customerCopy.save
              : copy.add}
        </Button>
      )}
    </form>
  );
}

export function ProductEditorDialog({
  productId,
  onClose,
  onSaved,
}: {
  productId: string | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { api, userId } = useAdmin();
  const [recovery, setRecovery] = useState<RecoveredDraft>();
  const [isReloading, setIsReloading] = useState(false);
  const [hasReloadFailed, setHasReloadFailed] = useState(false);
  const detail = useQuery({
    queryKey: [...adminProductsKey(userId), 'detail', productId],
    queryFn: ({ signal }) => api.product(productId!, signal),
    enabled: productId !== null,
    staleTime: Infinity,
    refetchOnMount: 'always',
  });
  const categories = useQuery({
    queryKey: [...adminProductsKey(userId), 'category-options'],
    queryFn: () => listCatalogCategories(),
    refetchOnWindowFocus: false,
  });
  const mutation = useMutation({
    mutationFn: ({
      input,
      product,
    }: {
      input: AdminProductInput;
      product: AdminProduct | undefined;
    }) =>
      product
        ? api.updateProduct(product.id, {
            ...input,
            revision: product.revision,
          })
        : api.createProduct(input),
    onSuccess: () => onSaved(productId ? copy.updated : copy.created),
  });
  const isStale =
    mutation.error instanceof ApiError &&
    mutation.error.code === 'PRODUCT_CHANGED';
  const product = isStale ? mutation.variables?.product : detail.data;
  const error =
    (productId && !isStale ? detail.error : null) ??
    (categories.data ? null : categories.error);

  async function handleReload() {
    const submission = mutation.variables;
    if (!submission?.product || isReloading) return;
    setIsReloading(true);
    setHasReloadFailed(false);

    try {
      const { data: latest } = await detail.refetch({ throwOnError: true });
      if (!latest) throw new Error('The latest product was not returned.');
      setRecovery({
        ...rebaseProductDraft(
          productFormValues(submission.product),
          submission.input,
          productFormValues(latest),
        ),
        draft: submission.input,
      });
      mutation.reset();
    } catch {
      setHasReloadFailed(true);
    } finally {
      setIsReloading(false);
    }
  }

  return (
    <Dialog
      isOpen
      title={productId ? copy.edit : copy.add}
      onClose={() => {
        if (!mutation.isPending && !isReloading) onClose();
      }}
    >
      {error ? (
        <CustomerError
          error={error}
          retry={() =>
            void (detail.error ? detail.refetch() : categories.refetch())
          }
        />
      ) : !categories.data ||
        (productId && (!product || (!isStale && detail.isFetching))) ? (
        <CustomerLoading />
      ) : (
        <ProductForm
          key={product?.revision ?? 'new'}
          product={product}
          recovery={recovery}
          categories={categories.data}
          error={mutation.error}
          isPending={mutation.isPending}
          isStale={isStale}
          isReloading={isReloading}
          hasReloadFailed={hasReloadFailed}
          onReload={() => void handleReload()}
          onSave={(input) => mutation.mutate({ input, product })}
        />
      )}
    </Dialog>
  );
}

const stateActions = {
  delete: {
    label: copy.delete,
    question: copy.confirmDelete,
    success: copy.deleted,
  },
  deactivate: {
    label: copy.deactivate,
    question: copy.confirmDeactivate,
    success: copy.deactivated,
  },
  restore: {
    label: copy.restore,
    question: copy.confirmRestore,
    success: copy.restored,
  },
};

export function ProductStateDialog({
  product,
  action,
  onClose,
  onSaved,
  onReload,
}: {
  product: AdminProductSummary;
  action: 'visibility' | 'delete';
  onClose: () => void;
  onSaved: (message: string) => void;
  onReload: () => void;
}) {
  const { api } = useAdmin();
  const isDeleting = action === 'delete';
  const isRestoring = product.status !== 'active';
  const { label, question, success } =
    stateActions[
      isDeleting ? 'delete' : isRestoring ? 'restore' : 'deactivate'
    ];
  const mutation = useMutation({
    mutationFn: () =>
      isDeleting
        ? api.deleteProduct(product.id, { revision: product.revision })
        : api.setProductVisibility(product.id, {
            isActive: isRestoring,
            revision: product.revision,
          }),
    onSuccess: () => onSaved(success),
  });
  const isStale =
    mutation.error instanceof ApiError &&
    mutation.error.code === 'PRODUCT_CHANGED';

  return (
    <Dialog
      isOpen
      title={label}
      description={
        <>
          «<bdi>{product.title}</bdi>» {question}
          {isDeleting && <> {copy.deleteDetails}</>}
        </>
      }
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      {mutation.error && (
        <p role="alert" className="text-danger">
          {productError(mutation.error)}
        </p>
      )}
      {isStale ? (
        <Button onClick={onReload}>{copy.reload}</Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          {isDeleting && (
            <Button
              variant="secondary"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              {copy.cancelDelete}
            </Button>
          )}
          <Button
            variant={isDeleting ? 'secondary' : 'primary'}
            className={isDeleting ? 'text-danger' : ''}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending
              ? isDeleting
                ? copy.deleting
                : customerCopy.saving
              : label}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
