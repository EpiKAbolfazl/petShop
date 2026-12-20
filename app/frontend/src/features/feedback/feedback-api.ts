'use client';

import type {
  CommentInput,
  CreateCommentInput,
  CustomerComment,
  CustomerCommentEntry,
  CustomerRating,
  CustomerRatingEntry,
  ProductFeedbackState,
  RatingInput,
} from '@petshop/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { customerKey, customerRequest } from '../customer/customer-api';

export const feedbackKey = (userId: string) =>
  [...customerKey(userId), 'feedback'] as const;
export const commentsKey = (userId: string) =>
  [...feedbackKey(userId), 'comments'] as const;
export const ratingsKey = (userId: string) =>
  [...feedbackKey(userId), 'ratings'] as const;
export const productFeedbackKey = (userId: string, productId: string) =>
  [...feedbackKey(userId), 'product', productId] as const;

export function feedbackApi(client: QueryClient, userId: string) {
  const request = customerRequest(client, userId);
  return {
    productState: async (id: string) =>
      (await request<ProductFeedbackState>(`/users/me/feedback/products/${id}`))
        .data,
    listComments: (page: number) =>
      request<CustomerCommentEntry[]>(`/users/me/comments?page=${page}`),
    createComment: async (body: CreateCommentInput) =>
      (
        await request<CustomerComment, CreateCommentInput>(
          '/users/me/comments',
          { method: 'POST', body },
        )
      ).data,
    updateComment: async (id: string, body: CommentInput) =>
      (
        await request<CustomerComment, CommentInput>(
          `/users/me/comments/${id}`,
          { method: 'PUT', body },
        )
      ).data,
    deleteComment: (id: string) =>
      request<{ deleted: true }>(`/users/me/comments/${id}`, {
        method: 'DELETE',
      }),
    listRatings: (page: number) =>
      request<CustomerRatingEntry[]>(`/users/me/ratings?page=${page}`),
    saveRating: async (id: string, body: RatingInput) =>
      (
        await request<CustomerRating, RatingInput>(`/users/me/ratings/${id}`, {
          method: 'PUT',
          body,
        })
      ).data,
  };
}
