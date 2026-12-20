'use client';

import type { CustomerComment, CustomerRating } from '@petshop/contracts';
import { useMutation } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { customerCopy, productCopy, reviewCopy } from '../../content/fa';
import { FeedbackError, feedbackNumber } from './feedback-message';

export function CommentForm({
  comment,
  save,
  onSaved,
  onPendingChange,
}: {
  comment?: CustomerComment;
  save: (content: string) => Promise<CustomerComment>;
  onSaved: (result: CustomerComment) => void;
  onPendingChange?: (isPending: boolean) => void;
}) {
  const id = useId();
  const [content, setContent] = useState(comment?.content ?? '');
  const [isInvalid, setIsInvalid] = useState(false);
  const mutation = useMutation({
    mutationFn: save,
    onMutate: () => onPendingChange?.(true),
    onSuccess: (comment) => onSaved(comment),
    onSettled: () => onPendingChange?.(false),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;
    if (!content.trim()) {
      setIsInvalid(true);
      event.currentTarget.querySelector('textarea')?.focus();
      return;
    }
    mutation.mutate(content.trim());
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <div className="ui-field">
        <label htmlFor={id}>{reviewCopy.comment}</label>
        <textarea
          id={id}
          dir="auto"
          className="ui-input w-full resize-y"
          rows={4}
          required
          maxLength={2000}
          disabled={mutation.isPending}
          value={content}
          aria-invalid={isInvalid || undefined}
          aria-describedby={isInvalid ? `${id}-error` : undefined}
          onChange={(event) => {
            setContent(event.target.value);
            setIsInvalid(false);
          }}
        />
        {isInvalid && (
          <span id={`${id}-error`} role="alert" className="ui-field-error">
            {reviewCopy.errors.commentInvalid}
          </span>
        )}
      </div>
      {mutation.error && <FeedbackError error={mutation.error} />}
      <Button
        type="submit"
        disabled={mutation.isPending || content.trim() === comment?.content}
      >
        {mutation.isPending
          ? customerCopy.saving
          : comment
            ? customerCopy.save
            : reviewCopy.addComment}
      </Button>
    </form>
  );
}

const scores = [1, 2, 3, 4, 5];

export function RatingForm({
  rating,
  save,
  onSaved,
  onPendingChange,
}: {
  rating: CustomerRating | null;
  save: (score: number) => Promise<CustomerRating>;
  onSaved: (result: CustomerRating) => void;
  onPendingChange?: (isPending: boolean) => void;
}) {
  const id = useId();
  const [score, setScore] = useState(rating?.score ?? 0);
  const mutation = useMutation({
    mutationFn: save,
    onMutate: () => onPendingChange?.(true),
    onSuccess: (rating) => onSaved(rating),
    onSettled: () => onPendingChange?.(false),
  });
  const hasSavedSelection = mutation.isSuccess && mutation.data.score === score;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!score || score === rating?.score || mutation.isPending) return;
    mutation.mutate(score);
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <fieldset disabled={mutation.isPending} className="min-w-0">
        <legend className="mb-2 font-bold">{reviewCopy.rating}</legend>
        <div className="grid max-w-80 grid-cols-5 gap-1">
          {scores.map((value) => (
            <label key={value} className="min-w-0">
              <input
                type="radio"
                className="peer sr-only"
                name={id}
                checked={score === value}
                onChange={() => setScore(value)}
              />
              <span className="sr-only">
                {productCopy.ratingStars(feedbackNumber.format(value))}
              </span>
              <span
                aria-hidden="true"
                className="flex min-h-11 cursor-pointer items-center justify-center gap-0.5 rounded-lg border border-border-muted bg-surface px-0.5 font-bold peer-checked:border-current peer-checked:bg-brand-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:cursor-default"
              >
                <span>★</span> {feedbackNumber.format(value)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {mutation.error && <FeedbackError error={mutation.error} />}
      <Button
        type="submit"
        disabled={mutation.isPending || !score || score === rating?.score}
      >
        {mutation.isPending
          ? customerCopy.saving
          : rating
            ? customerCopy.save
            : reviewCopy.addRating}
      </Button>
      <p role="status" className={hasSavedSelection ? undefined : 'sr-only'}>
        {hasSavedSelection ? reviewCopy.savedRating : ''}
      </p>
    </form>
  );
}
