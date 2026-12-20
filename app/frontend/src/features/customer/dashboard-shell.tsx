'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Card } from '../../components/ui/surfaces';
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
      <header className="flex flex-wrap items-center justify-between gap-2">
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
      <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        {!session.error && user && !isAdmin && (
          <Card className="p-2 lg:p-3">
            <nav
              aria-label={customerCopy.navigation}
              className="grid grid-cols-2 gap-1 sm:grid-cols-5 lg:grid-cols-1"
            >
              {links.map(({ href, label }) => {
                const isActive =
                  pathname === href ||
                  (href !== '/account' && pathname.startsWith(href + '/'));
                return (
                  <ButtonLink
                    key={href}
                    href={href}
                    aria-current={isActive ? 'page' : undefined}
                    variant={isActive ? 'primary' : 'quiet'}
                    className="min-w-0 px-1 text-center text-sm lg:justify-start lg:px-3"
                  >
                    {label}
                  </ButtonLink>
                );
              })}
            </nav>
          </Card>
        )}
        <main className="min-w-0">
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
