'use client';

import type { AuthenticationData } from '@petshop/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest, type ApiOptions } from '../../lib/api/client';
import { sessionQuery } from './auth-session';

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

export function sessionRequest(client: QueryClient, userId: string) {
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
