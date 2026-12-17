'use client';

import type {
  Cart,
  CartAddRequest,
  CartQuantityRequest,
  CheckoutRequest,
  OrderDetails,
  OrderSummary,
} from '@petshop/contracts';
import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { customerKey, customerRequest } from '../customer/customer-api';

export const cartKey = (userId?: string) =>
  userId ? [...customerKey(userId), 'cart'] : ['customer', 'guest', 'cart'];
export const orderKey = (userId: string) => [...customerKey(userId), 'orders'];
export const orderDetailsKey = (userId: string, orderId: string) =>
  [...orderKey(userId), 'order', orderId] as const;

export function commerceApi(client: QueryClient, userId: string) {
  const send = customerRequest(client, userId);
  return {
    cart: async () => (await send<Cart>('/cart')).data,
    add: async (body: CartAddRequest) =>
      (
        await send<Cart, CartAddRequest>('/cart/items', {
          method: 'POST',
          body,
        })
      ).data,
    setQuantity: async (productId: string, body: CartQuantityRequest) =>
      (
        await send<Cart, CartQuantityRequest>(`/cart/items/${productId}`, {
          method: 'PUT',
          body,
        })
      ).data,
    remove: async (productId: string) =>
      (await send<Cart>(`/cart/items/${productId}`, { method: 'DELETE' })).data,
    clear: async () => (await send<Cart>('/cart', { method: 'DELETE' })).data,
    checkout: async (body: CheckoutRequest, key: string) =>
      (
        await send<OrderDetails, CheckoutRequest>('/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          body,
        })
      ).data,
    orders: (page: number) => send<OrderSummary[]>(`/orders?page=${page}`),
    order: async (orderId: string) =>
      (await send<OrderDetails>(`/orders/${orderId}`)).data,
    cancel: async (orderId: string) =>
      (
        await send<OrderDetails>(`/orders/${orderId}/cancellation`, {
          method: 'POST',
        })
      ).data,
  };
}

export function useCart(userId?: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: cartKey(userId),
    queryFn: () => commerceApi(client, userId!).cart(),
    enabled: Boolean(userId),
  });
}

export async function receiveCart(
  client: QueryClient,
  userId: string,
  cart: Cart,
) {
  const key = cartKey(userId);
  await client.cancelQueries({ queryKey: key });
  client.setQueryData(key, cart);
}
