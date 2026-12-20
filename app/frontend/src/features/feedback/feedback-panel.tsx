'use client';

import type {
  CustomerCommentEntry,
  CustomerRatingEntry,
  FeedbackProduct,
} from '@petshop/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Dialog } from '../../components/ui/modal';
import { Badge, Card, type BadgeTone } from '../../components/ui/surfaces';
import { customerCopy, productCopy, reviewCopy } from '../../content/fa';
import {
  DashboardPagination,
  CustomerLoading,
} from '../customer/dashboard-feedback';
import { useCustomer } from '../customer/dashboard-shell';
import { productPath } from '../storefront/catalog-paths';
import {
  commentsKey,
  feedbackApi,
  productFeedbackKey,
  ratingsKey,
} from './feedback-api';
import { CommentForm, RatingForm } from './feedback-forms';
import {
  FeedbackError,
  feedbackDate,
  feedbackNumber,
} from './feedback-message';

const commentsPath = '/account/feedback';
const ratingsPath = '/account/feedback/ratings';

function FeedbackProductTitle({ product }: { product: FeedbackProduct }) {
  return (
    <h2 className="text-lg font-extrabold [overflow-wrap:anywhere]">
      {product.slug ? (
        <a
          href={`${productPath(product.slug)}#reviews`}
          className="underline underline-offset-4"
        >
          {product.title}
        </a>
      ) : (
        product.title
      )}
    </h2>
  );
}

const statusTone: Record<CustomerCommentEntry['status'], BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  hidden: 'neutral',
};

type SavedHandler = (message: string, shouldMoveFocus?: boolean) => void;

function CommentCard({
  comment,
  onSaved,
}: {
  comment: CustomerCommentEntry;
  onSaved: SavedHandler;
}) {
  const { client, userId } = useCustomer();
  const router = useRouter();
  const api = feedbackApi(client, userId);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.deleteComment(comment.id),
    onSuccess: () => handleSaved(reviewCopy.deletedComment, true),
  });

  function handleSaved(message: string, moveFocus?: boolean) {
    setDialog(null);
    onSaved(message, moveFocus);
    void client.invalidateQueries({ queryKey: commentsKey(userId) });
    void client.invalidateQueries({
      queryKey: productFeedbackKey(userId, comment.product.id),
    });
    router.refresh();
  }

  function handleClose() {
    if (isEditing || remove.isPending) return;
    remove.reset();
    setDialog(null);
  }

  const canEdit = comment.status === 'pending' || comment.status === 'approved';

  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <FeedbackProductTitle product={comment.product} />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={statusTone[comment.status]}>
          {reviewCopy.commentStatus[comment.status]}
        </Badge>
        {comment.isVerifiedPurchase && (
          <Badge tone="info">{productCopy.verifiedPurchase}</Badge>
        )}
        <time
          dateTime={comment.createdAt}
          className="text-sm text-text-secondary"
        >
          {feedbackDate.format(new Date(comment.createdAt))}
        </time>
      </div>
      {!comment.product.slug && (
        <p className="text-text-secondary">
          {customerCopy.favorites.unavailable}
        </p>
      )}
      <p dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">
        {comment.content}
      </p>
      {comment.moderationReason && (
        <div className="rounded-lg bg-surface-muted p-3 [overflow-wrap:anywhere]">
          <p className="font-bold">{reviewCopy.moderationReason}</p>
          <p className="whitespace-pre-wrap">{comment.moderationReason}</p>
        </div>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setDialog('edit')}>
            {reviewCopy.editComment}
          </Button>
          {comment.status === 'pending' && (
            <Button
              variant="quiet"
              className="text-danger"
              onClick={() => setDialog('delete')}
            >
              {reviewCopy.deleteComment}
            </Button>
          )}
        </div>
      )}
      {dialog === 'edit' && (
        <Dialog
          isOpen
          title={reviewCopy.editComment}
          {...(comment.status === 'approved'
            ? { description: reviewCopy.editNotice }
            : {})}
          onClose={handleClose}
        >
          <CommentForm
            comment={comment}
            save={(content) => api.updateComment(comment.id, { content })}
            onPendingChange={setIsEditing}
            onSaved={() => handleSaved(reviewCopy.savedComment)}
          />
        </Dialog>
      )}
      {dialog === 'delete' && (
        <Dialog
          isOpen
          title={reviewCopy.deleteComment}
          description={reviewCopy.confirmDelete}
          onClose={handleClose}
        >
          {remove.error && <FeedbackError error={remove.error} />}
          <Button disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending
              ? customerCopy.addresses.deleting
              : reviewCopy.deleteComment}
          </Button>
        </Dialog>
      )}
    </Card>
  );
}

function RatingCard({
  rating,
  onSaved,
}: {
  rating: CustomerRatingEntry;
  onSaved: SavedHandler;
}) {
  const { client, userId } = useCustomer();
  const router = useRouter();
  const api = feedbackApi(client, userId);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <FeedbackProductTitle product={rating.product} />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="warning">
          {productCopy.ratingStars(feedbackNumber.format(rating.score))}
        </Badge>
        <time
          dateTime={rating.updatedAt}
          className="text-sm text-text-secondary"
        >
          {feedbackDate.format(new Date(rating.updatedAt))}
        </time>
      </div>
      {!rating.product.slug ? (
        <p className="text-text-secondary">
          {customerCopy.favorites.unavailable}
        </p>
      ) : !rating.canRate ? (
        <p className="text-text-secondary">{reviewCopy.deliveryRequired}</p>
      ) : (
        <Button variant="secondary" onClick={() => setIsOpen(true)}>
          {reviewCopy.editRating}
        </Button>
      )}
      {isOpen && (
        <Dialog
          isOpen
          title={reviewCopy.editRating}
          onClose={() => {
            if (!isSaving) setIsOpen(false);
          }}
        >
          <RatingForm
            rating={rating}
            save={(score) => api.saveRating(rating.product.id, { score })}
            onPendingChange={setIsSaving}
            onSaved={() => {
              setIsOpen(false);
              onSaved(reviewCopy.savedRating);
              void client.invalidateQueries({ queryKey: ratingsKey(userId) });
              void client.invalidateQueries({
                queryKey: productFeedbackKey(userId, rating.product.id),
              });
              router.refresh();
            }}
          />
        </Dialog>
      )}
    </Card>
  );
}

export function FeedbackPanel({
  section,
  page,
}: {
  section: 'comments' | 'ratings';
  page: number;
}) {
  const { client, userId } = useCustomer();
  const api = feedbackApi(client, userId);
  const isComments = section === 'comments';
  const comments = useQuery({
    queryKey: [...commentsKey(userId), page],
    queryFn: () => api.listComments(page),
    enabled: isComments,
  });
  const ratings = useQuery({
    queryKey: [...ratingsKey(userId), page],
    queryFn: () => api.listRatings(page),
    enabled: !isComments,
  });
  const query = isComments ? comments : ratings;
  const [message, setMessage] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  function handleSaved(text: string, moveFocus?: boolean) {
    setMessage(text);
    if (moveFocus) requestAnimationFrame(() => heading.current?.focus());
  }

  return (
    <section className="space-y-4">
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-2xl font-extrabold sm:text-3xl"
      >
        {reviewCopy.title}
      </h1>
      <nav aria-label={reviewCopy.navigation} className="flex flex-wrap gap-2">
        <ButtonLink
          href={commentsPath}
          variant={isComments ? 'primary' : 'secondary'}
          aria-current={isComments ? 'page' : undefined}
        >
          {reviewCopy.comments}
        </ButtonLink>
        <ButtonLink
          href={ratingsPath}
          variant={!isComments ? 'primary' : 'secondary'}
          aria-current={!isComments ? 'page' : undefined}
        >
          {reviewCopy.ratings}
        </ButtonLink>
      </nav>
      <div
        role="status"
        className={message ? 'rounded-xl bg-surface-muted p-3' : undefined}
      >
        {message}
      </div>
      {query.error ? (
        <FeedbackError error={query.error} retry={() => void query.refetch()} />
      ) : !query.data ? (
        <CustomerLoading />
      ) : (
        <>
          {query.data.data.length === 0 ? (
            <Card className="p-5">
              {isComments ? reviewCopy.noComments : reviewCopy.noRatings}
            </Card>
          ) : isComments ? (
            comments.data?.data.map((comment) => (
              <CommentCard
                key={comment.id}
                comment={comment}
                onSaved={handleSaved}
              />
            ))
          ) : (
            ratings.data?.data.map((rating) => (
              <RatingCard
                key={rating.id}
                rating={rating}
                onSaved={handleSaved}
              />
            ))
          )}
          <DashboardPagination
            page={page}
            totalPages={query.data.meta?.totalPages ?? 0}
            path={isComments ? commentsPath : ratingsPath}
          />
        </>
      )}
    </section>
  );
}
