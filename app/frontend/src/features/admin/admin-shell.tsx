'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Card } from '../../components/ui/surfaces';
import {
  adminCopy,
  adminProductCopy,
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
  { href: '/admin/products', label: adminProductCopy.title },
  { href: '/admin/comments', label: adminCopy.comments },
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
    const adminPath =
      links.find(({ href }) => href === pathname)?.href ?? '/admin';
    const returnPath =
      safeReturnPath(adminPath + window.location.search) ?? adminPath;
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
      <header className="flex flex-wrap items-center justify-between gap-2">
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
        <main>
          <CustomerError
            error={session.error}
            retry={() => void session.refetch()}
          />
        </main>
      ) : !user ? (
        <main>
          <CustomerLoading />
        </main>
      ) : !isAdmin ? (
        <main>
          <Card className="max-w-2xl space-y-3 p-5 sm:p-8">
            <h1 className="text-2xl font-extrabold">
              {feedbackCopy.forbidden.title}
            </h1>
            <p>{feedbackCopy.forbidden.description}</p>
            <ButtonLink href="/account">{storefrontCopy.account}</ButtonLink>
          </Card>
        </main>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[12rem_minmax(0,1fr)] lg:items-start lg:gap-6">
          <Card className="p-2">
            <nav
              aria-label={adminCopy.navigation}
              className="flex flex-wrap gap-1 lg:flex-col"
            >
              {links.map(({ href, label }) => (
                <ButtonLink
                  key={href}
                  href={href}
                  variant={pathname === href ? 'primary' : 'quiet'}
                  aria-current={pathname === href ? 'page' : undefined}
                  className="lg:justify-start"
                >
                  {label}
                </ButtonLink>
              ))}
            </nav>
          </Card>
          <main className="min-w-0">
            <AdminContext.Provider value={user.id} key={user.id}>
              {children}
            </AdminContext.Provider>
          </main>
        </div>
      )}
    </div>
  );
}
