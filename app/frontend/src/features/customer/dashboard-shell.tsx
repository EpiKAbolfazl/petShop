'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { DashboardNavigation } from '../../components/layout/dashboard-navigation';
import { SkipLink } from '../../components/layout/skip-link';
import { Button } from '../../components/ui/button';
import {
  authCopy,
  customerCopy,
  feedbackCopy,
  orderCopy,
  reviewCopy,
  storefrontCopy,
} from '../../content/fa';
import { authApi, sessionQueryKey } from '../auth/auth-api';
import { useAuthAction } from '../auth/auth-fields';
import { authHref, safeReturnPath } from '../auth/auth-form-data';
import { useSession } from '../auth/auth-session';
import { StorefrontIcon } from '../storefront/storefront-icon';
import { customerApi, customerKey } from './customer-api';
import {
  CustomerError,
  dashboardPage,
  dashboardPageHref,
} from './dashboard-feedback';

const CustomerContext = createContext<string | null>(null);

const links = [
  { href: '/account', label: customerCopy.profile.title },
  { href: '/account/addresses', label: customerCopy.addresses.title },
  { href: '/account/favorites', label: customerCopy.favorites.title },
  { href: '/account/orders', label: orderCopy.title },
  { href: '/account/feedback', label: reviewCopy.title },
] as const;

export function useCustomer() {
  const userId = useContext(CustomerContext);
  const client = useQueryClient();
  if (!userId) throw new Error('A customer session is required.');
  return { api: customerApi(client, userId), client, userId };
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const logout = useAuthAction();
  const user = session.data?.user;
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (session.data === null) {
      const isOrderRoute =
        pathname === '/account/orders' ||
        pathname.startsWith('/account/orders/');
      const isFeedbackRoute =
        pathname === '/account/feedback' ||
        pathname === '/account/feedback/ratings';
      const page =
        isOrderRoute || isFeedbackRoute
          ? dashboardPage(
              new URLSearchParams(window.location.search).get('page') ??
                undefined,
            )
          : 1;
      const returnPath =
        safeReturnPath(dashboardPageHref(pathname, page)) ?? '/account';
      router.replace(authHref('/login', returnPath));
    } else if (isAdmin) router.replace('/admin');
  }, [session.data, isAdmin, router, pathname]);

  function handleSignOut(userId: string) {
    void logout.run(async () => {
      await client.cancelQueries({ queryKey: sessionQueryKey });
      await authApi.logout();
      client.removeQueries({ queryKey: customerKey(userId) });
      client.setQueryData(sessionQueryKey, null);
    });
  }

  return (
    <div className="page-container space-y-4 py-4 sm:space-y-7 sm:py-7">
      <SkipLink target="account-main" />
      <header className="dashboard-header">
        <Link
          href="/"
          aria-label={storefrontCopy.home}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-secondary px-4 font-extrabold"
        >
          <StorefrontIcon name="paw" className="size-5" />
          {storefrontCopy.title}
        </Link>
        {user && !isAdmin && (
          <Button
            variant="secondary"
            disabled={logout.isPending}
            onClick={() => handleSignOut(user.id)}
          >
            {logout.isPending
              ? authCopy.account.signingOut
              : authCopy.account.signOut}
          </Button>
        )}
      </header>
      {logout.problem?.message && (
        <p role="alert" className="text-danger">
          {logout.problem.message}
        </p>
      )}
      <div className="dashboard-layout">
        {!session.error && user && !isAdmin && (
          <DashboardNavigation
            label={customerCopy.navigation}
            links={links}
            pathname={pathname}
          />
        )}
        <main id="account-main" tabIndex={-1} className="min-w-0">
          {session.error ? (
            <CustomerError
              error={session.error}
              retry={() => void session.refetch()}
            />
          ) : !user || isAdmin ? (
            <p role="status">
              {user ? feedbackCopy.loading : authCopy.account.checking}
            </p>
          ) : (
            <CustomerContext.Provider value={user.id} key={user.id}>
              {children}
            </CustomerContext.Provider>
          )}
        </main>
      </div>
    </div>
  );
}
