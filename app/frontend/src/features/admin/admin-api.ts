'use client';

import type {
  AdminComment,
  AdminOverview,
  AdminProduct,
  AdminProductDelete,
  AdminProductInput,
  AdminProductImages,
  AdminProductImageOrder,
  AdminProductSummary,
  AdminProductUpdate,
  AdminProductVisibility,
  CommentModerationInput,
} from '@petshop/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { sessionRequest } from '../auth/session-request';
import {
  adminCommentParams,
  type AdminCommentFilters,
} from './comment-filters';
import {
  adminProductParams,
  type AdminProductFilters,
} from './product-filters';

export const adminKey = (userId: string) => ['admin', userId] as const;
export const overviewKey = (userId: string) =>
  [...adminKey(userId), 'overview'] as const;
export const moderationKey = (userId: string) =>
  [...adminKey(userId), 'comments'] as const;
export const adminProductsKey = (userId: string) =>
  [...adminKey(userId), 'products'] as const;

export function adminApi(client: QueryClient, userId: string) {
  const request = sessionRequest(client, userId);

  return {
    overview: async (signal: AbortSignal) =>
      (await request<AdminOverview>('/admin/overview', { signal })).data,
    listComments: (filters: AdminCommentFilters, signal: AbortSignal) =>
      request<AdminComment[]>(
        `/admin/comments?${adminCommentParams(filters)}`,
        { signal },
      ),
    moderateComment: (id: string, body: CommentModerationInput) =>
      request<Pick<AdminComment, 'id' | 'status'>, CommentModerationInput>(
        `/admin/comments/${id}`,
        { method: 'PATCH', body },
      ),
    listProducts: (filters: AdminProductFilters, signal: AbortSignal) =>
      request<AdminProductSummary[]>(
        `/admin/products?${adminProductParams(filters)}`,
        { signal },
      ),
    product: async (id: string, signal: AbortSignal) =>
      (await request<AdminProduct>(`/admin/products/${id}`, { signal })).data,
    productImages: async (id: string, signal: AbortSignal) =>
      (
        await request<AdminProductImages>(`/admin/products/${id}/images`, {
          signal,
        })
      ).data,
    uploadProductImage: (
      id: string,
      revision: string,
      file: File,
      altText: string,
    ) => {
      const body = new FormData();
      body.set('revision', revision);
      body.set('image', file);
      body.set('altText', altText);
      return request<AdminProductImages, FormData>(
        `/admin/products/${id}/images`,
        { method: 'POST', body },
      );
    },
    reorderProductImages: (id: string, body: AdminProductImageOrder) =>
      request<AdminProductImages, AdminProductImageOrder>(
        `/admin/products/${id}/images/order`,
        { method: 'PUT', body },
      ),
    removeProductImage: (id: string, imageId: string, revision: string) =>
      request<AdminProductImages, { revision: string }>(
        `/admin/products/${id}/images/${imageId}`,
        { method: 'DELETE', body: { revision } },
      ),
    createProduct: (body: AdminProductInput) =>
      request<AdminProduct, AdminProductInput>('/admin/products', {
        method: 'POST',
        body,
      }),
    updateProduct: (id: string, body: AdminProductUpdate) =>
      request<AdminProduct, AdminProductUpdate>(`/admin/products/${id}`, {
        method: 'PUT',
        body,
      }),
    deleteProduct: (id: string, body: AdminProductDelete) =>
      request<AdminProduct, AdminProductDelete>(`/admin/products/${id}`, {
        method: 'DELETE',
        body,
      }),
    setProductVisibility: (id: string, body: AdminProductVisibility) =>
      request<AdminProduct, AdminProductVisibility>(
        `/admin/products/${id}/visibility`,
        { method: 'PATCH', body },
      ),
  };
}
