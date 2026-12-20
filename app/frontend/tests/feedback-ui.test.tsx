// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { customerCopy, productCopy, reviewCopy } from '../src/content/fa';
import { safeReturnPath } from '../src/features/auth/auth-form-data';
import {
  CommentForm,
  RatingForm,
} from '../src/features/feedback/feedback-forms';

afterEach(cleanup);

function renderForm(children: ReactNode) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  );
}

describe('customer feedback controls', () => {
  it('keeps the comment draft after failure and submits trimmed content once on retry', async () => {
    const comment = {
      id: 'comment',
      content: 'My draft.',
      status: 'pending' as const,
      isVerifiedPurchase: false,
      moderationReason: null,
      createdAt: '2026-03-01T00:00:00Z',
    };
    let finish!: (value: typeof comment) => void;
    const save = vi
      .fn<(content: string) => Promise<typeof comment>>()
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
    const saved = vi.fn();
    renderForm(<CommentForm save={save} onSaved={saved} />);
    const textbox = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: reviewCopy.comment,
    });
    expect(textbox.dir).toBe('auto');
    fireEvent.change(textbox, { target: { value: '   ' } });
    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: reviewCopy.addComment,
    });
    fireEvent.click(button);
    expect(screen.getByText(reviewCopy.errors.commentInvalid)).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(textbox, { target: { value: ' My draft. ' } });
    fireEvent.click(button);
    await screen.findByRole('alert');
    expect(textbox.value).toBe(' My draft. ');
    fireEvent.click(button);
    await waitFor(() => expect(button.disabled).toBe(true));
    fireEvent.click(button);
    expect(save.mock.calls.map(([content]) => content)).toEqual([
      'My draft.',
      'My draft.',
    ]);
    finish(comment);
    await waitFor(() => expect(saved).toHaveBeenCalledWith(comment));
  });

  it('enables a rating update only after selecting a different score', async () => {
    const rating = {
      id: 'rating',
      score: 4,
      updatedAt: '2026-03-01T00:00:00Z',
    };
    const saved = vi.fn();
    const save = vi.fn(async (score: number) => ({ ...rating, score }));
    renderForm(<RatingForm rating={rating} save={save} onSaved={saved} />);
    const existing = screen.getByRole<HTMLInputElement>('radio', {
      name: productCopy.ratingStars('۴'),
    });
    const submit = screen.getByRole<HTMLButtonElement>('button', {
      name: customerCopy.save,
    });
    expect(existing.checked).toBe(true);
    expect(submit.disabled).toBe(true);
    fireEvent.click(
      screen.getByRole('radio', { name: productCopy.ratingStars('۵') }),
    );
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() =>
      expect(saved).toHaveBeenCalledWith({ ...rating, score: 5 }),
    );
    expect(save.mock.calls.map(([score]) => score)).toEqual([5]);
    const notice = await within(submit.closest('form')!).findByText(
      reviewCopy.savedRating,
    );
    expect(notice).toBe(submit.nextElementSibling);
  });

  it('allows feedback return paths while rejecting unexpected fragments and URLs', () => {
    expect(safeReturnPath('/products/cat-food#reviews')).toBe(
      '/products/cat-food#reviews',
    );
    expect(safeReturnPath('/account/feedback/ratings?page=2')).toBe(
      '/account/feedback/ratings?page=2',
    );
    expect(safeReturnPath('/products/cat-food#unknown')).toBeUndefined();
    expect(
      safeReturnPath('/products/%2F%2Fexample.test#reviews'),
    ).toBeUndefined();
    expect(
      safeReturnPath('/account/feedback/ratings?page=9007199254740992'),
    ).toBeUndefined();
  });
});
