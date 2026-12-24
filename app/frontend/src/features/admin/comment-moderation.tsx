'use client';

import type {
  AdminComment,
  CommentStatus,
  ModeratedCommentStatus,
} from '@petshop/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Dialog } from '../../components/ui/modal';
import { Pagination } from '../../components/ui/pagination';
import { Badge, Card, type BadgeTone } from '../../components/ui/surfaces';
import {
  adminCopy,
  customerCopy,
  feedbackCopy,
  productCopy,
  reviewCopy,
} from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import {
  CustomerError,
  CustomerLoading,
  DashboardTitle,
} from '../customer/dashboard-feedback';
import { feedbackDate, feedbackNumber } from '../feedback/feedback-message';
import { moderationKey, overviewKey } from './admin-api';
import { useAdmin } from './admin-shell';
import {
  adminCommentFilters,
  adminCommentsHref,
  type AdminCommentFilters,
} from './comment-filters';

const appearances: Record<CommentStatus, { tone: BadgeTone; icon: string }> = {
  pending: { tone: 'warning', icon: '◷' },
  approved: { tone: 'success', icon: '✓' },
  rejected: { tone: 'danger', icon: '×' },
  hidden: { tone: 'neutral', icon: '−' },
};

const actions: Record<CommentStatus, readonly ModeratedCommentStatus[]> = {
  pending: ['approved', 'rejected'],
  approved: ['hidden'],
  rejected: [],
  hidden: [],
};

interface ModerationSelection {
  comment: AdminComment;
  status: ModeratedCommentStatus;
}

function ModerationFilters({ filters }: { filters: AdminCommentFilters }) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => ({
    committed: filters,
    product: filters.product,
    status: String(filters.status),
  }));
  if (
    draft.committed.product !== filters.product ||
    draft.committed.status !== filters.status
  ) {
    setDraft({
      committed: filters,
      product: filters.product,
      status: filters.status,
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = adminCommentFilters({
      product: draft.product,
      status: draft.status,
    });
    setDraft({
      committed: filters,
      product: next.product,
      status: next.status,
    });
    router.push(adminCommentsHref(next), { scroll: false });
  }

  return (
    <Card>
      <form
        className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
        onSubmit={handleSubmit}
      >
        <Input
          label={adminCopy.searchProduct}
          name="product"
          dir="auto"
          maxLength={240}
          value={draft.product}
          onChange={(event) =>
            setDraft({ ...draft, product: event.target.value })
          }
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
            {Object.entries(reviewCopy.commentStatus).map(([status, label]) => (
              <option key={status} value={status}>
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

function CommentRows({
  comments,
  onSelect,
}: {
  comments: AdminComment[];
  onSelect: (selection: ModerationSelection) => void;
}) {
  const cell = 'block min-w-0 px-4 py-2 align-top xl:table-cell xl:py-4';

  return (
    <table
      role="table"
      aria-label={adminCopy.comments}
      className="block w-full xl:table xl:table-fixed"
    >
      <thead
        role="rowgroup"
        className="sr-only xl:not-sr-only xl:table-header-group"
      >
        <tr role="row" className="text-start text-sm text-text-secondary">
          <th scope="col" className="w-[20%] px-4 py-3 text-start">
            {adminCopy.product}
          </th>
          <th scope="col" className="w-[36%] px-4 py-3 text-start">
            {reviewCopy.comment}
          </th>
          <th scope="col" className="w-[21%] px-4 py-3 text-start">
            {adminCopy.status}
          </th>
          <th scope="col" className="w-[23%] px-4 py-3 text-start">
            {adminCopy.action}
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup" className="grid gap-3 xl:table-row-group">
        {comments.map((comment) => {
          const { tone, icon } = appearances[comment.status];
          return (
            <tr
              role="row"
              key={comment.id}
              className="block rounded-2xl border border-border-muted bg-surface py-2 xl:table-row xl:border-x-0 xl:border-b-0"
            >
              <td role="cell" className={cell}>
                <p className="font-bold [overflow-wrap:anywhere]">
                  <bdi>{comment.product.title}</bdi>
                </p>
                <p className="text-sm text-text-secondary [overflow-wrap:anywhere]">
                  <bdi>{comment.authorUsername ?? adminCopy.author}</bdi>
                </p>
                <time
                  dateTime={comment.createdAt}
                  className="text-sm text-text-secondary"
                >
                  {feedbackDate.format(new Date(comment.createdAt))}
                </time>
              </td>
              <td role="cell" className={cell}>
                <p
                  dir="auto"
                  className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                >
                  {comment.content}
                </p>
                {comment.moderationReason && (
                  <div className="mt-2 rounded-lg bg-surface-muted p-2 text-sm">
                    <p className="font-bold">{reviewCopy.moderationReason}</p>
                    <p
                      dir="auto"
                      className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                    >
                      {comment.moderationReason}
                    </p>
                  </div>
                )}
              </td>
              <td role="cell" className={cell}>
                <div className="flex flex-wrap items-start gap-2">
                  <Badge tone={tone}>
                    <span aria-hidden="true" className="me-1">
                      {icon}
                    </span>
                    {reviewCopy.commentStatus[comment.status]}
                  </Badge>
                  <Badge tone={comment.isVerifiedPurchase ? 'info' : 'neutral'}>
                    {comment.isVerifiedPurchase
                      ? productCopy.verifiedPurchase
                      : adminCopy.unverifiedPurchase}
                  </Badge>
                </div>
              </td>
              <td role="cell" className={cell}>
                <div className="flex flex-wrap gap-2">
                  {actions[comment.status].map((status) => (
                    <Button
                      key={status}
                      variant={status === 'approved' ? 'primary' : 'secondary'}
                      onClick={() => onSelect({ comment, status })}
                    >
                      {adminCopy.actions[status]}
                    </Button>
                  ))}
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ModerationDialog({
  selection,
  onClose,
  onSaved,
  onRefresh,
}: {
  selection: ModerationSelection;
  onClose: () => void;
  onSaved: (status: ModeratedCommentStatus) => void;
  onRefresh: () => void;
}) {
  const { api } = useAdmin();
  const { comment, status } = selection;
  const mutation = useMutation({
    mutationFn: (reason: string) =>
      api.moderateComment(comment.id, {
        status,
        reason,
        revision: comment.revision,
      }),
    onSuccess: () => onSaved(status),
  });
  const isStale =
    mutation.error instanceof ApiError &&
    (mutation.error.status === 409 || mutation.error.status === 404);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending || isStale) return;
    const reason = new FormData(event.currentTarget).get('reason');
    mutation.mutate(typeof reason === 'string' ? reason.trim() : '');
  }

  return (
    <Dialog
      isOpen
      title={adminCopy.actions[status]}
      description={adminCopy.confirmations[status](comment.product.title)}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
    >
      <blockquote
        dir="auto"
        className="max-h-40 overflow-auto rounded-xl bg-surface-muted p-3 whitespace-pre-wrap [overflow-wrap:anywhere]"
      >
        {comment.content}
      </blockquote>
      <form className="space-y-3" onSubmit={handleSubmit}>
        <label className="ui-field">
          {adminCopy.reason}
          <textarea
            className="ui-input min-h-20"
            name="reason"
            dir="auto"
            rows={3}
            maxLength={2000}
            aria-describedby="moderation-reason-hint"
            disabled={mutation.isPending || isStale}
          />
        </label>
        <p id="moderation-reason-hint" className="text-sm text-text-secondary">
          {adminCopy.reasonHint}
        </p>
        {isStale ? (
          <p role="alert" className="text-danger">
            {adminCopy.changed}
          </p>
        ) : mutation.error ? (
          <p role="alert" className="text-danger">
            {mutation.error instanceof ApiError && mutation.error.fields?.reason
              ? adminCopy.invalidReason
              : feedbackCopy.error.description}
          </p>
        ) : null}
        {isStale ? (
          <Button onClick={onRefresh}>{adminCopy.refreshQueue}</Button>
        ) : (
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending
              ? adminCopy.submitting
              : adminCopy.actions[status]}
          </Button>
        )}
      </form>
    </Dialog>
  );
}

export function CommentModerationPanel({
  filters,
}: {
  filters: AdminCommentFilters;
}) {
  const { api, client, userId } = useAdmin();
  const [selection, setSelection] = useState<ModerationSelection | null>(null);
  const [notice, setNotice] = useState('');
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const result = useQuery({
    queryKey: [...moderationKey(userId), filters],
    queryFn: ({ signal }) => api.listComments(filters, signal),
  });

  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  function handleRefresh() {
    setSelection(null);
    void client.invalidateQueries({ queryKey: moderationKey(userId) });
    void client.invalidateQueries({ queryKey: overviewKey(userId) });
  }

  function handleSaved(status: ModeratedCommentStatus) {
    setNotice(adminCopy.saved[status]);
    handleRefresh();
  }

  const totalPages = result.data?.meta?.totalPages ?? 0;
  const totalItems =
    result.data?.meta?.totalItems ?? result.data?.data.length ?? 0;
  const isEmpty = result.isSuccess && result.data.data.length === 0;
  const resultSummary = !result.isSuccess
    ? ''
    : totalItems === 0
      ? adminCopy.noComments
      : isEmpty
        ? adminCopy.noCommentsOnPage
        : adminCopy.commentResults(feedbackNumber.format(totalItems));
  const getHref = (page: number) => adminCommentsHref({ ...filters, page });

  return (
    <div className="space-y-4">
      <DashboardTitle>{adminCopy.comments}</DashboardTitle>
      <ModerationFilters filters={filters} />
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
            <CommentRows
              comments={result.data.data}
              onSelect={(value) => {
                setNotice('');
                setSelection(value);
              }}
            />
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
      {selection && (
        <ModerationDialog
          selection={selection}
          onClose={() => setSelection(null)}
          onSaved={handleSaved}
          onRefresh={handleRefresh}
        />
      )}
    </div>
  );
}
