'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, ButtonLink } from '../../components/ui/button';
import { authCopy, feedbackCopy, storefrontCopy } from '../../content/fa';
import { authApi, sessionQueryKey } from './auth-api';
import { AuthCard } from './auth-card';
import { useAuthAction } from './auth-fields';
import { authHref, authProblem, type ProtectedPath } from './auth-form-data';

export function ProtectedAccount({ path }: { path: ProtectedPath }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const logout = useAuthAction();
  const {
    data: session,
    error,
    refetch,
  } = useQuery({
    queryKey: sessionQueryKey,
    queryFn: authApi.refresh,
    retry: false,
  });
  const loginPath = authHref('/login', path);
  const isAdminPage = path === '/admin';

  useEffect(() => {
    if (session === null) router.replace(loginPath);
  }, [session, router, loginPath]);

  function handleSignOut() {
    void logout.run(async () => {
      await queryClient.cancelQueries({ queryKey: sessionQueryKey });
      await authApi.logout();
      queryClient.setQueryData(sessionQueryKey, null);
    });
  }

  if (error) {
    return (
      <AuthCard
        title={feedbackCopy.error.title}
        description={authProblem(error).message}
      >
        <Button onClick={() => void refetch()}>
          {feedbackCopy.error.retry}
        </Button>
      </AuthCard>
    );
  }

  if (!session) {
    return <p role="status">{authCopy.account.checking}</p>;
  }

  if (isAdminPage && session.user.role !== 'admin') {
    return (
      <AuthCard {...feedbackCopy.forbidden}>
        <ButtonLink href="/account">{storefrontCopy.account}</ButtonLink>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={isAdminPage ? authCopy.account.admin : authCopy.account.title}
      description={authCopy.account.signedIn}
    >
      <bdi dir="auto" className="block font-bold">
        {session.user.username ?? session.user.mobile}
      </bdi>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={handleSignOut}
          disabled={logout.isPending}
        >
          {logout.isPending
            ? authCopy.account.signingOut
            : authCopy.account.signOut}
        </Button>
        <ButtonLink variant="quiet" href="/">
          {storefrontCopy.home}
        </ButtonLink>
      </div>
      {logout.problem?.message && (
        <p role="alert" className="text-danger">
          {logout.problem.message}
        </p>
      )}
    </AuthCard>
  );
}
