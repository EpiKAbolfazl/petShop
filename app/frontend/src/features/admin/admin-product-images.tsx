'use client';

import type {
  AdminProductImage,
  AdminProductImages,
  AdminProductSummary,
} from '@petshop/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Dialog } from '../../components/ui/modal';
import { Badge } from '../../components/ui/surfaces';
import { adminImageCopy as copy, feedbackCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import { CustomerError, CustomerLoading } from '../customer/dashboard-feedback';
import { feedbackNumber } from '../feedback/feedback-message';
import { catalogImage } from '../storefront/home-media';
import { ProductImage } from '../storefront/product-image';
import { adminProductsKey } from './admin-api';
import { useAdmin } from './admin-shell';

const MAX_IMAGES = 8;
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type MoveControl = 'earlier' | 'later';

type ImageAction =
  | { kind: 'upload'; file: File; altText: string; revision: string }
  | {
      kind: 'order';
      id: string;
      control: MoveControl;
      ids: string[];
      revision: string;
    }
  | { kind: 'delete'; id: string; index: number; revision: string };

type FocusRequest = {
  origin: HTMLElement;
  imageId?: string;
  control?: MoveControl | 'remove' | 'cancel' | 'gallery';
};

function removalNeighbor(images: AdminProductImage[], index: number) {
  return images[index] ?? images[index - 1];
}

function imageError(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'PRODUCT_IMAGES_CHANGED':
        return copy.changed;
      case 'IMAGE_LIMIT_REACHED':
        return copy.full;
      case 'IMAGE_TOO_LARGE':
      case 'PAYLOAD_TOO_LARGE':
        return copy.tooLarge;
      case 'INVALID_IMAGE_FORMAT':
      case 'INVALID_IMAGE_NAME':
        return copy.invalidFormat;
      case 'INVALID_IMAGE_UPLOAD':
      case 'VALIDATION_ERROR':
        return copy.invalidUpload;
    }
  }
  return feedbackCopy.error.description;
}

function isFileError(error: unknown) {
  return (
    error instanceof ApiError &&
    [
      'IMAGE_TOO_LARGE',
      'PAYLOAD_TOO_LARGE',
      'INVALID_IMAGE_FORMAT',
      'INVALID_IMAGE_NAME',
    ].includes(error.code)
  );
}

function ImagePreview({ src }: { src: string | null }) {
  return (
    <div className="relative grid aspect-square w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-muted [&_img]:object-contain">
      <ProductImage
        src={src}
        alt=""
        sizes="80px"
        fallback={
          <p
            role="status"
            className="px-1 text-center text-xs text-text-secondary"
          >
            {copy.previewError}
          </p>
        }
      />
    </div>
  );
}

function FilePreview({ file }: { file: File }) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(
    null,
  );
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreview({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return preview?.file === file ? <ImagePreview src={preview.url} /> : null;
}

function ActionFeedback({
  status,
  error,
  retry,
}: {
  status?: string | undefined;
  error?: string | undefined;
  retry?: ReactNode;
}) {
  return (
    <>
      <p role="status" className={status ? 'text-sm' : 'sr-only'}>
        {status}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {retry}
    </>
  );
}

function focusInDialog(target: HTMLElement) {
  target.focus({ preventScroll: true });
  const dialog = target.closest('dialog');
  if (!dialog) return;

  // Keep the focus outline visible with the smallest necessary dialog scroll.
  const bounds = dialog.getBoundingClientRect();
  const control = target.getBoundingClientRect();
  if (control.height === 0) return;
  if (control.top < bounds.top + 4)
    dialog.scrollTop += control.top - bounds.top - 4;
  else if (control.bottom > bounds.bottom - 4)
    dialog.scrollTop += control.bottom - bounds.bottom + 4;
}

export function ProductImagesDialog({
  product,
  onClose,
}: {
  product: AdminProductSummary;
  onClose: () => void;
}) {
  const { api, client, userId } = useAdmin();
  const queryKey = [...adminProductsKey(userId), 'images', product.id];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => api.productImages(product.id, signal),
    staleTime: 0,
  });
  const [file, setFile] = useState<File | null>(null);
  const [altText, setAltText] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLOListElement>(null);
  const galleryHeading = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<FocusRequest | null>(null);
  const dialogId = useId();
  const mutation = useMutation({
    mutationFn: (action: ImageAction) => {
      if (action.kind === 'upload')
        return api.uploadProductImage(
          product.id,
          action.revision,
          action.file,
          action.altText,
        );
      if (action.kind === 'order')
        return api.reorderProductImages(product.id, {
          revision: action.revision,
          ids: action.ids,
        });
      return api.removeProductImage(product.id, action.id, action.revision);
    },
    onSuccess: ({ data }, action) => {
      client.setQueryData<AdminProductImages>(queryKey, data);
      if (action.kind === 'upload') {
        setFile(null);
        setAltText('');
        if (fileInput.current) fileInput.current.value = '';
      }
      if (action.kind === 'delete') setConfirmId(null);
      void client.invalidateQueries({
        queryKey: adminProductsKey(userId),
        refetchType: 'none',
      });
    },
  });
  const action = mutation.variables;
  const isStale =
    mutation.error instanceof ApiError &&
    mutation.error.code === 'PRODUCT_IMAGES_CHANGED';
  const isBusy = mutation.isPending || query.isFetching;
  const images = query.data?.images ?? [];
  const isFull = images.length >= MAX_IMAGES;
  const isBlocked = isBusy || isStale || query.isError || !query.data;
  const isUploading = mutation.isPending && action?.kind === 'upload';
  const uploadError = action?.kind === 'upload' ? mutation.error : null;
  const uploadFileError = isFileError(uploadError)
    ? imageError(uploadError)
    : undefined;
  const isStaleRowMissing =
    isStale &&
    action?.kind !== 'upload' &&
    !images.some(({ id }) => id === action?.id);
  const hasRemoved = mutation.isSuccess && action?.kind === 'delete';
  const removedNextId = hasRemoved
    ? removalNeighbor(images, action.index)?.id
    : undefined;

  useLayoutEffect(() => {
    const request = pendingFocus.current;
    if (!request || isBusy) return;
    pendingFocus.current = null;

    const { origin, imageId, control } = request;
    const active = origin.ownerDocument.activeElement;
    const dialog = galleryHeading.current?.closest('dialog');
    if (
      active !== origin &&
      active !== origin.ownerDocument.body &&
      active !== dialog
    )
      return;

    const row = Array.from(gallery.current?.children ?? []).find(
      (element) => element.getAttribute('data-image-id') === imageId,
    );
    const target =
      row?.querySelector<HTMLButtonElement>(
        `[data-image-control="${control}"]:not(:disabled)`,
      ) ??
      row?.querySelector<HTMLButtonElement>(
        '[data-image-control]:not(:disabled)',
      ) ??
      (control === 'gallery' || fileInput.current?.disabled
        ? galleryHeading.current
        : fileInput.current);
    if (target) focusInDialog(target);
  });

  function clearUploadFeedback() {
    if (action?.kind === 'upload' && !isStale && !isUploading) mutation.reset();
  }

  function handleSelectFile(next: File | null) {
    clearUploadFeedback();
    const error =
      next && (next.size === 0 || !ALLOWED_TYPES.includes(next.type))
        ? copy.invalidFormat
        : next && next.size > MAX_BYTES
          ? copy.tooLarge
          : '';
    setSelectionError(error);
    setFile(error ? null : next);
    if (error && fileInput.current) fileInput.current.value = '';
  }

  function handleAction(next: ImageAction, origin: HTMLElement) {
    if (isBlocked) return;
    mutation.mutate(next, {
      onSuccess: ({ data }) => {
        if (next.kind === 'order') {
          pendingFocus.current = {
            origin,
            imageId: next.id,
            control: next.control,
          };
        } else if (next.kind === 'delete') {
          const neighbor = removalNeighbor(data.images, next.index);
          pendingFocus.current = neighbor
            ? { origin, imageId: neighbor.id, control: 'remove' }
            : { origin, control: 'gallery' };
        } else pendingFocus.current = { origin };
      },
    });
  }

  function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.data || !file || isFull) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const active = event.currentTarget.ownerDocument.activeElement;
    handleAction(
      { kind: 'upload', file, altText, revision: query.data.revision },
      active instanceof HTMLInputElement
        ? active
        : submitter instanceof HTMLElement
          ? submitter
          : event.currentTarget,
    );
  }

  function handleMove(
    index: number,
    direction: -1 | 1,
    origin: HTMLButtonElement,
  ) {
    if (!query.data) return;
    const ids = images.map(({ id }) => id);
    const next = index + direction;
    if (next < 0 || next >= ids.length) return;
    const id = ids[index]!;
    [ids[index], ids[next]] = [ids[next]!, id];
    handleAction(
      {
        kind: 'order',
        id,
        control: direction === -1 ? 'earlier' : 'later',
        ids,
        revision: query.data.revision,
      },
      origin,
    );
  }

  async function handleReload(origin: HTMLButtonElement, imageId?: string) {
    if (isBusy) return;
    const result = await query.refetch();
    if (result.isSuccess) {
      pendingFocus.current = imageId
        ? { origin, imageId, control: 'remove' }
        : { origin };
      mutation.reset();
      setConfirmId(null);
    }
  }

  function reloadButton(imageId?: string) {
    return (
      <Button
        variant="secondary"
        data-image-control="reload"
        aria-disabled={isBusy || undefined}
        onClick={(event) => void handleReload(event.currentTarget, imageId)}
      >
        {query.isFetching ? copy.reloading : copy.reload}
      </Button>
    );
  }

  return (
    <Dialog
      isOpen
      isCloseDisabled={mutation.isPending}
      title={copy.title}
      description={
        <bdi className="[overflow-wrap:anywhere]">{product.title}</bdi>
      }
      onClose={onClose}
    >
      {query.isError && !query.data ? (
        <CustomerError error={query.error} retry={() => void query.refetch()} />
      ) : !query.data ? (
        <CustomerLoading />
      ) : (
        <div className="space-y-4">
          <form
            aria-labelledby={`${dialogId}-upload`}
            onSubmit={handleUpload}
            className="space-y-2 rounded-xl border border-border-muted p-3 sm:space-y-3"
          >
            <h3 id={`${dialogId}-upload`} className="font-bold">
              {copy.add}
            </h3>
            <Input
              ref={fileInput}
              type="file"
              label={copy.file}
              hint={isFull ? copy.full : copy.hint}
              error={selectionError || uploadFileError}
              accept={ALLOWED_TYPES.join(',')}
              disabled={isUploading || isFull}
              className="block w-full max-w-full p-1.5 text-sm file:me-2 file:min-h-11 file:max-w-full file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-secondary file:px-2 file:font-bold file:text-text-primary disabled:file:cursor-not-allowed disabled:file:bg-surface-muted sm:file:px-3"
              onChange={(event) =>
                handleSelectFile(event.currentTarget.files?.[0] ?? null)
              }
            />
            {file && (
              <div className="flex items-center gap-3">
                <FilePreview file={file} />
                <p className="min-w-0 text-sm [overflow-wrap:anywhere]">
                  <bdi>{file.name}</bdi>
                </p>
              </div>
            )}
            <Input
              label={copy.altText}
              hint={copy.altTextHint}
              maxLength={300}
              value={altText}
              onChange={(event) => {
                setAltText(event.target.value);
                if (!uploadFileError) clearUploadFeedback();
              }}
              disabled={isFull}
              readOnly={isUploading}
              dir="auto"
            />
            <Button
              type="submit"
              disabled={
                (!isUploading && !uploadError && isBlocked) || isFull || !file
              }
              aria-disabled={
                isUploading || (Boolean(uploadError) && isBlocked) || undefined
              }
            >
              {copy.upload}
            </Button>
            <ActionFeedback
              status={
                isUploading
                  ? copy.uploading
                  : action?.kind === 'upload' && mutation.isSuccess
                    ? copy.uploaded
                    : undefined
              }
              error={
                uploadError && !uploadFileError
                  ? imageError(uploadError)
                  : undefined
              }
              retry={uploadError && isStale ? reloadButton() : undefined}
            />
          </form>

          <section
            aria-labelledby={`${dialogId}-gallery`}
            className="space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id={`${dialogId}-gallery`}
                ref={galleryHeading}
                tabIndex={-1}
                className="font-bold"
              >
                {copy.gallery}
              </h3>
              <Badge tone={isFull ? 'warning' : 'neutral'}>
                {copy.count(feedbackNumber.format(images.length))}
              </Badge>
            </div>
            {(isStaleRowMissing || (query.isError && !isStale)) && (
              <ActionFeedback
                error={
                  isStaleRowMissing
                    ? copy.changed
                    : feedbackCopy.error.description
                }
                retry={reloadButton()}
              />
            )}
            {images.length === 0 ? (
              <p className="rounded-xl bg-surface-muted p-3 text-sm text-text-secondary">
                {copy.empty}
              </p>
            ) : (
              <>
                <p className="text-sm text-text-secondary">{copy.orderHint}</p>
                <ol ref={gallery} role="list" className="space-y-2">
                  {images.map((image, index) => {
                    const position = feedbackNumber.format(index + 1);
                    const name = image.altText || copy.position(position);
                    const controlName =
                      image.altText &&
                      images.some(
                        (other) =>
                          other.id !== image.id &&
                          other.altText === image.altText,
                      )
                        ? copy.namedPosition(name, position)
                        : name;
                    const rowAction =
                      action?.kind !== 'upload' && action?.id === image.id
                        ? action
                        : undefined;
                    const isSavingRow =
                      Boolean(rowAction) && mutation.isPending;
                    const rowError = rowAction ? mutation.error : null;
                    const keepRowActionFocusable =
                      isSavingRow || Boolean(rowError);
                    const confirmationId = `${dialogId}-remove-${image.id}`;
                    const rowStatus = isSavingRow
                      ? rowAction?.kind === 'order'
                        ? copy.savingOrder
                        : copy.removing
                      : rowAction?.kind === 'order' && mutation.isSuccess
                        ? copy.reordered
                        : removedNextId === image.id
                          ? copy.removed
                          : undefined;
                    return (
                      <li
                        key={image.id}
                        data-image-id={image.id}
                        className="grid gap-2 rounded-xl border border-border-muted p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <ImagePreview src={catalogImage(image.storageKey)} />
                          <div className="min-w-0 space-y-1">
                            <p className="font-bold [overflow-wrap:anywhere]">
                              <bdi>{name}</bdi>
                            </p>
                            {image.isPrimary && (
                              <Badge tone="success">{copy.primary}</Badge>
                            )}
                          </div>
                        </div>
                        {confirmId === image.id ? (
                          <div className="space-y-2 rounded-lg bg-surface-muted p-2 sm:col-span-2">
                            <p
                              id={confirmationId}
                              className="text-sm [overflow-wrap:anywhere]"
                            >
                              {copy.confirmRemove} <bdi>{name}</bdi>؟
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                variant="secondary"
                                data-image-control="cancel"
                                aria-label={copy.cancelNamed(controlName)}
                                aria-describedby={confirmationId}
                                disabled={isBusy}
                                onClick={(event) => {
                                  pendingFocus.current = {
                                    origin: event.currentTarget,
                                    imageId: image.id,
                                    control: 'remove',
                                  };
                                  if (rowError && !isStale) mutation.reset();
                                  setConfirmId(null);
                                }}
                              >
                                {copy.cancel}
                              </Button>
                              <Button
                                variant="secondary"
                                className="text-danger"
                                aria-label={copy.confirmNamed(controlName)}
                                aria-describedby={confirmationId}
                                disabled={isBlocked && !keepRowActionFocusable}
                                aria-disabled={isBlocked || undefined}
                                onClick={(event) =>
                                  handleAction(
                                    {
                                      kind: 'delete',
                                      id: image.id,
                                      index,
                                      revision: query.data.revision,
                                    },
                                    event.currentTarget,
                                  )
                                }
                              >
                                {copy.confirm}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2 text-sm sm:justify-end [&>.ui-button]:px-2.5">
                            {(['earlier', 'later'] as const).map((control) => {
                              const isBoundary =
                                control === 'earlier'
                                  ? index === 0
                                  : index === images.length - 1;
                              const keepFocusable =
                                keepRowActionFocusable &&
                                rowAction?.kind === 'order' &&
                                rowAction.control === control;
                              return (
                                <Button
                                  key={control}
                                  variant="secondary"
                                  data-image-control={control}
                                  disabled={
                                    isBoundary || (isBlocked && !keepFocusable)
                                  }
                                  aria-disabled={
                                    (isBlocked && keepFocusable) || undefined
                                  }
                                  aria-label={
                                    control === 'earlier'
                                      ? copy.moveEarlier(controlName)
                                      : copy.moveLater(controlName)
                                  }
                                  onClick={(event) =>
                                    handleMove(
                                      index,
                                      control === 'earlier' ? -1 : 1,
                                      event.currentTarget,
                                    )
                                  }
                                >
                                  {copy[control]}
                                </Button>
                              );
                            })}
                            <Button
                              variant="quiet"
                              className="text-danger"
                              data-image-control="remove"
                              disabled={isBlocked}
                              aria-label={copy.removeNamed(controlName)}
                              onClick={(event) => {
                                pendingFocus.current = {
                                  origin: event.currentTarget,
                                  imageId: image.id,
                                  control: 'cancel',
                                };
                                setConfirmId(image.id);
                              }}
                            >
                              {copy.remove}
                            </Button>
                          </div>
                        )}
                        <div
                          className={
                            rowStatus || rowError
                              ? 'space-y-2 sm:col-span-2'
                              : 'contents'
                          }
                        >
                          <ActionFeedback
                            status={rowStatus}
                            error={rowError ? imageError(rowError) : undefined}
                            retry={
                              rowError && isStale
                                ? reloadButton(image.id)
                                : undefined
                            }
                          />
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
            <ActionFeedback
              status={hasRemoved && !removedNextId ? copy.removed : undefined}
            />
          </section>
        </div>
      )}
    </Dialog>
  );
}
