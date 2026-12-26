'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { DashboardNavigation } from '../../components/layout/dashboard-navigation';
import { SkipLink } from '../../components/layout/skip-link';
import { Button, ButtonLink } from '../../components/ui/button';
import { Card } from '../../components/ui/surfaces';
import {
  adminCopy,
  adminOperationsCopy,
  authCopy,
  feedbackCopy,
  storefrontCopy,
} from '../../content/fa';
import { authApi, sessionQueryKey } from '../auth/auth-api';
import { useAuthAction } from '../auth/auth-fields';
import { authHref, safeReturnPath } from '../auth/auth-form-data';
import { useSession } from '../auth/auth-session';
import { CustomerError, CustomerLoading } from '../customer/dashboard-feedback';
import { adminApi, adminKey } from './admin-api';

const AdminContext = createContext<string | null>(null);

const links = [
  { href: '/admin', label: adminCopy.overview },
  { href: '/admin/products', label: adminCopy.products },
  { href: '/admin/categories', label: adminCopy.categories },
  { href: '/admin/users', label: adminCopy.users },
  { href: '/admin/orders', label: adminCopy.orders },
  { href: '/admin/comments', label: adminCopy.comments },
  { href: '/admin/audit-logs', label: adminOperationsCopy['audit-logs'] },
] as const;

export function useAdmin() {
  const userId = useContext(AdminContext);
  const client = useQueryClient();
  if (!userId) throw new Error('An administrator session is required.');
  return { userId, api: adminApi(client, userId), client };
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const client = useQueryClient();
  const session = useSession();
  const logout = useAuthAction();
  const user = session.data?.user;
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (session.data !== null) return;
    const adminPath = pathname.startsWith('/admin/orders/')
      ? pathname
      : (links.find(({ href }) => href === pathname)?.href ?? '/admin');
    const returnPath =
      safeReturnPath(adminPath + window.location.search) ??
      safeReturnPath(adminPath) ??
      '/admin';
    router.replace(authHref('/login', returnPath));
  }, [session.data, pathname, router]);

  function handleSignOut(userId: string) {
    void logout.run(async () => {
      await client.cancelQueries({ queryKey: sessionQueryKey });
      await authApi.logout();
      client.setQueryData(sessionQueryKey, null);
      client.removeQueries({ queryKey: adminKey(userId) });
    });
  }

  return (
    <div className="page-container space-y-4 py-4 sm:space-y-6 sm:py-7">
      <SkipLink target="admin-main" />
      <header className="dashboard-header">
        <ButtonLink
          href={isAdmin && !session.error ? '/admin' : '/'}
          variant="secondary"
        >
          {adminCopy.title}
        </ButtonLink>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/" variant="quiet">
            {storefrontCopy.home}
          </ButtonLink>
          {user && isAdmin && (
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
        </div>
      </header>
      {logout.problem?.message && (
        <p role="alert" className="text-danger">
          {logout.problem.message}
        </p>
      )}
      {session.error ? (
        <main id="admin-main" tabIndex={-1}>
          <CustomerError
            error={session.error}
            retry={() => void session.refetch()}
          />
        </main>
      ) : !user ? (
        <main id="admin-main" tabIndex={-1}>
          <CustomerLoading />
        </main>
      ) : !isAdmin ? (
        <main id="admin-main" tabIndex={-1}>
          <Card className="max-w-2xl space-y-3 p-5 sm:p-8">
            <h1 className="text-2xl font-extrabold">
              {feedbackCopy.forbidden.title}
            </h1>
            <p>{feedbackCopy.forbidden.description}</p>
            <ButtonLink href="/account">{storefrontCopy.account}</ButtonLink>
          </Card>
        </main>
      ) : (
        <div className="dashboard-layout">
          <DashboardNavigation
            label={adminCopy.navigation}
            links={links}
            pathname={pathname}
          />
          <main id="admin-main" tabIndex={-1} className="min-w-0">
            <AdminContext.Provider value={user.id} key={user.id}>
              {children}
            </AdminContext.Provider>
          </main>
        </div>
      )}
    </div>
  );
}
