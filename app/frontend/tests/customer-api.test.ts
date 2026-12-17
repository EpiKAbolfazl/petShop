import { QueryClient } from '@tanstack/react-query';
import type { AuthenticationData } from '@petshop/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionQueryKey } from '../src/features/auth/auth-api';
import { safeReturnPath } from '../src/features/auth/auth-form-data';
import { customerApi } from '../src/features/customer/customer-api';

const session: AuthenticationData = {
  user: {
    id: 'customer-fixture',
    username: null,
    email: null,
    mobile: '09860000000',
    role: 'customer',
    isMobileVerified: true,
  },
  accessToken: 'expired-fixture-token',
  expiresIn: 900,
};
const refreshed: AuthenticationData = {
  ...session,
  accessToken: 'renewed-fixture-token',
};

function success(data: unknown) {
  return Response.json({ success: true, data, meta: null });
}

function unauthorized() {
  return Response.json(
    {
      success: false,
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Expired session.',
        requestId: 'fixture',
      },
    },
    { status: 401 },
  );
}

function clientForSession() {
  const client = new QueryClient();
  client.setQueryData(sessionQueryKey, session);
  return client;
}

afterEach(() => vi.unstubAllGlobals());

describe('authenticated customer requests', () => {
  it('coalesces expired requests into a single token refresh and retries with the new token', async () => {
    const client = clientForSession();
    const fetch = vi.fn(async (url: URL, init: RequestInit) => {
      if (url.pathname.endsWith('/auth/refresh')) return success(refreshed);
      const token = new Headers(init.headers).get('Authorization');
      if (token !== 'Bearer ' + refreshed.accessToken) return unauthorized();
      return success(url.pathname.endsWith('/addresses') ? [] : session.user);
    });
    vi.stubGlobal('fetch', fetch);

    const api = customerApi(client, session.user.id);
    await expect(
      Promise.all([api.getProfile(), api.listAddresses(1)]),
    ).resolves.toMatchObject([session.user, { data: [] }]);
    const refreshCalls = fetch.mock.calls.filter(([url]) =>
      url.pathname.endsWith('/auth/refresh'),
    );
    expect(refreshCalls).toHaveLength(1);
    expect(client.getQueryData(sessionQueryKey)).toEqual(refreshed);
  });

  it('does not retry a write when the cookie has switched to another account', async () => {
    const client = clientForSession();
    const next = {
      ...refreshed,
      user: { ...session.user, id: 'other-fixture' },
    };
    const fetch = vi.fn(async (url: URL) =>
      url.pathname.endsWith('/auth/refresh') ? success(next) : unauthorized(),
    );
    vi.stubGlobal('fetch', fetch);

    await expect(
      customerApi(client, session.user.id).updateProfile({ email: null }),
    ).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(sessionQueryKey)).toEqual(next);
  });

  it('recognizes dashboard sections and product details as local return destinations', () => {
    expect(safeReturnPath('/account/addresses')).toBe('/account/addresses');
    expect(safeReturnPath('/products/food-example')).toBe(
      '/products/food-example',
    );
    expect(safeReturnPath('/products/%2Fexample.test')).toBeUndefined();
    expect(safeReturnPath('/products/../account')).toBeUndefined();
  });
});
