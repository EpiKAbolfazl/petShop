'use client';

import type {
  AuthUser,
  CustomerAddress,
  CustomerAddressInput,
  CustomerFavorite,
  CustomerProfileUpdate,
  FavoriteState,
} from '@petshop/contracts';
import type { QueryClient } from '@tanstack/react-query';
import type { ApiOptions } from '../../lib/api/client';
import { sessionRequest as customerRequest } from '../auth/session-request';

export { customerRequest };

export const customerKey = (userId: string) => ['customer', userId] as const;
export const profileKey = (userId: string) =>
  [...customerKey(userId), 'profile'] as const;
export const addressesKey = (userId: string) =>
  [...customerKey(userId), 'addresses'] as const;
export const favoritesKey = (userId: string) =>
  [...customerKey(userId), 'favorites'] as const;
export const favoritePagesKey = (userId: string) =>
  [...favoritesKey(userId), 'pages'] as const;
export const favoriteKey = (userId: string, productId: string) =>
  [...favoritesKey(userId), 'product', productId] as const;

export function customerApi(client: QueryClient, userId: string) {
  const request = customerRequest(client, userId);
  function send<T, Body = never>(
    path: '' | `/${string}`,
    options?: ApiOptions<Body>,
  ) {
    return request<T, Body>(`/users/me${path}`, options);
  }

  return {
    getProfile: async () => (await send<AuthUser>('')).data,
    updateProfile: async (body: CustomerProfileUpdate) =>
      (
        await send<AuthUser, CustomerProfileUpdate>('', {
          method: 'PATCH',
          body,
        })
      ).data,
    listAddresses: (page: number) =>
      send<CustomerAddress[]>(`/addresses?page=${page}`),
    createAddress: (body: CustomerAddressInput) =>
      send<CustomerAddress, CustomerAddressInput>('/addresses', {
        method: 'POST',
        body,
      }),
    updateAddress: (id: string, body: CustomerAddressInput) =>
      send<CustomerAddress, CustomerAddressInput>(`/addresses/${id}`, {
        method: 'PUT',
        body,
      }),
    makeDefaultAddress: (id: string) =>
      send<CustomerAddress>(`/addresses/${id}/default`, { method: 'PUT' }),
    deleteAddress: (id: string) =>
      send<{ deleted: true }>(`/addresses/${id}`, { method: 'DELETE' }),
    listFavorites: (page: number) =>
      send<CustomerFavorite[]>(`/favorites?page=${page}`),
    getFavorite: async (id: string) =>
      (await send<FavoriteState>(`/favorites/${id}`)).data,
    setFavorite: async (id: string, isFavorite: boolean) =>
      (
        await send<FavoriteState>(`/favorites/${id}`, {
          method: isFavorite ? 'PUT' : 'DELETE',
        })
      ).data,
  };
}
