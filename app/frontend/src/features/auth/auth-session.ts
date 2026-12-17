'use client';

import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { authApi, sessionQueryKey } from './auth-api';

export const sessionQuery = {
  queryKey: sessionQueryKey,
  queryFn: authApi.refresh,
  retry: false,
} as const;

const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

export function useSession() {
  const session = useQuery(sessionQuery);
  // The storefront header can populate the session cache before other controls hydrate.
  const hasHydrated = useSyncExternalStore(
    subscribe,
    browserSnapshot,
    serverSnapshot,
  );
  if (hasHydrated) return session;
  return {
    data: undefined,
    error: null,
    isError: false,
    isPending: true,
    refetch: session.refetch,
  } as const;
}
