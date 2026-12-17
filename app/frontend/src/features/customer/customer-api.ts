'use client';

import type {
  AuthUser,
  AuthenticationData,
  CustomerAddress,
  CustomerAddressInput,
  CustomerFavorite,
  CustomerProfileUpdate,
  FavoriteState,
} from '@petshop/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest, type ApiOptions } from '../../lib/api/client';
import { sessionQuery } from '../auth/auth-session';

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

function sessionRequired() {
  return new ApiError(401, {
    code: 'AUTHENTICATION_REQUIRED',
    message: 'Authentication is required.',
    requestId: null,
  });
}

function isUnauthorized(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

export function customerRequest(client: QueryClient, userId: string) {
  function currentSession() {
    const session = client.getQueryData<AuthenticationData | null>(
      sessionQuery.queryKey,
    );
    if (session?.user.id !== userId) throw sessionRequired();
    return session;
  }

  async function send<T, Body = never>(
    path: `/${string}`,
    options: ApiOptions<Body> = {},
  ) {
    function call(accessToken: string) {
      const headers = new Headers(options.headers);
      headers.set('Authorization', `Bearer ${accessToken}`);
      return apiRequest<T, Body>(path, {
        ...options,
        cache: 'no-store',
        headers,
      });
    }

    const initial = currentSession();
    try {
      return await call(initial.accessToken);
    } catch (error) {
      if (!isUnauthorized(error)) throw error;
      const cached = currentSession();
      const session =
        cached.accessToken !== initial.accessToken
          ? cached
          : await client.fetchQuery({ ...sessionQuery, staleTime: 0 });
      if (session?.user.id !== userId) throw sessionRequired();
      const current = currentSession();
      try {
        return await call(current.accessToken);
      } catch (retryError) {
        if (
          isUnauthorized(retryError) &&
          currentSession().accessToken === current.accessToken
        ) {
          client.setQueryData(sessionQuery.queryKey, null);
        }
        throw retryError;
      }
    }
  }

  return send;
}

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
