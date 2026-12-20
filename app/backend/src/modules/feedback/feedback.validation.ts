import { z } from 'zod';

export const feedbackProductParams = z.object({ productId: z.uuid() });
export const commentParams = z.object({ commentId: z.uuid() });

export const commentBody = z.strictObject({
  content: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .refine(
      (value) => !value.includes('\0'),
      'Comment contains an invalid character.',
    ),
});
export const createCommentBody = commentBody.extend({ productId: z.uuid() });
export const ratingBody = z.strictObject({
  score: z.number().int().min(1).max(5),
});
