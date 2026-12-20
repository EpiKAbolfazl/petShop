'use client';

import type { ProductFeedbackState } from '@petshop/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ButtonLink } from '../../components/ui/button';
import { authCopy, reviewCopy } from '../../content/fa';
import { authHref } from '../auth/auth-form-data';
import { useSession } from '../auth/auth-session';
import { CustomerLoading } from '../customer/dashboard-feedback';
import { productPath } from '../storefront/catalog-paths';
import {
  commentsKey,
  feedbackApi,
  productFeedbackKey,
  ratingsKey,
} from './feedback-api';
import { CommentForm, RatingForm } from './feedback-forms';
import { FeedbackError } from './feedback-message';

export function ProductFeedback({
  productId,
  slug,
}: {
  productId: string;
  slug: string;
}) {
  const session = useSession();
  const user = session.data?.user;
  return (
    <div className="mt-5 border-t border-border-muted pt-5">
      {session.error ? (
        <FeedbackError
          error={session.error}
          retry={() => void session.refetch()}
        />
      ) : session.isPending ? (
        <CustomerLoading />
      ) : !user ? (
        <ButtonLink
          href={authHref('/login', `${productPath(slug)}#reviews`)}
          variant="secondary"
        >
          {reviewCopy.signIn}
        </ButtonLink>
      ) : user.role !== 'customer' || !user.isMobileVerified ? (
        <p>
          {user.role === 'customer'
            ? authCopy.errors.unverified
            : reviewCopy.customerOnly}
        </p>
      ) : (
        <CustomerProductFeedback
          key={`${user.id}:${productId}`}
          userId={user.id}
          productId={productId}
        />
      )}
    </div>
  );
}

function CustomerProductFeedback({
  userId,
  productId,
}: {
  userId: string;
  productId: string;
}) {
  const client = useQueryClient();
  const router = useRouter();
  const api = feedbackApi(client, userId);
  const key = productFeedbackKey(userId, productId);
  const query = useQuery({
    queryKey: key,
    queryFn: () => api.productState(productId),
  });
  const [savedCommentId, setSavedCommentId] = useState<string | null>(null);
  const commentStatusRef = useRef<HTMLParagraphElement>(null);
  const pendingConfirmationId =
    query.data?.activeCommentStatus === 'pending' ? savedCommentId : null;

  useEffect(() => {
    if (pendingConfirmationId) commentStatusRef.current?.focus();
  }, [pendingConfirmationId]);

  if (query.error)
    return (
      <FeedbackError error={query.error} retry={() => void query.refetch()} />
    );
  if (!query.data) return <CustomerLoading />;

  const { activeCommentStatus, isVerifiedPurchase, rating } = query.data;
  return (
    <div className="storefront-detail-feedback">
      {isVerifiedPurchase ? (
        <RatingForm
          rating={rating}
          save={(score) => api.saveRating(productId, { score })}
          onSaved={(saved) => {
            client.setQueryData<ProductFeedbackState>(
              key,
              (state) => state && { ...state, rating: saved },
            );
            void client.invalidateQueries({ queryKey: ratingsKey(userId) });
            router.refresh();
          }}
        />
      ) : (
        <div className="space-y-2">
          <h3>{reviewCopy.rating}</h3>
          <p>{reviewCopy.deliveryRequired}</p>
        </div>
      )}
      <div className="space-y-2">
        <p
          ref={commentStatusRef}
          role="status"
          tabIndex={-1}
          className={pendingConfirmationId ? undefined : 'sr-only'}
        >
          {pendingConfirmationId ? reviewCopy.savedComment : ''}
        </p>
        {activeCommentStatus ? (
          <div className="space-y-2">
            <p>{reviewCopy.commentStatus[activeCommentStatus]}</p>
            <ButtonLink href="/account/feedback" variant="secondary">
              {reviewCopy.manageComment}
            </ButtonLink>
          </div>
        ) : (
          <CommentForm
            save={(content) => api.createComment({ productId, content })}
            onSaved={(saved) => {
              client.setQueryData<ProductFeedbackState>(
                key,
                (state) =>
                  state && { ...state, activeCommentStatus: 'pending' },
              );
              void client.invalidateQueries({ queryKey: commentsKey(userId) });
              setSavedCommentId(saved.id);
            }}
          />
        )}
      </div>
    </div>
  );
}
