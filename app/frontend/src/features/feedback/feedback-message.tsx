import { feedbackCopy, customerCopy, reviewCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import { Button } from '../../components/ui/button';

const messages: Readonly<Record<string, string>> = {
  ACTIVE_COMMENT_EXISTS: reviewCopy.errors.commentExists,
  COMMENT_NOT_FOUND: reviewCopy.errors.commentMissing,
  COMMENT_NOT_EDITABLE: reviewCopy.errors.commentLocked,
  COMMENT_NOT_DELETABLE: reviewCopy.errors.commentLocked,
  RATING_REQUIRES_DELIVERY: reviewCopy.deliveryRequired,
  PRODUCT_NOT_FOUND: customerCopy.favorites.unavailable,
};

export function FeedbackError({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  let message: string = feedbackCopy.error.description;
  if (error instanceof ApiError) {
    if (error.fields?.content) message = reviewCopy.errors.commentInvalid;
    else if (Object.hasOwn(messages, error.code))
      message = messages[error.code]!;
  }
  return (
    <div className="space-y-2">
      <p role="alert" className="rounded-xl bg-surface-muted p-3 text-danger">
        {message}
      </p>
      {retry && (
        <Button variant="secondary" onClick={retry}>
          {feedbackCopy.error.retry}
        </Button>
      )}
    </div>
  );
}

export const feedbackDate = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'medium',
  timeZone: 'Asia/Tehran',
});

export const feedbackNumber = new Intl.NumberFormat('fa-IR');
