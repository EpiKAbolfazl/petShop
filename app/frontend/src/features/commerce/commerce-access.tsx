'use client';

import { Fragment, type ReactNode } from 'react';
import { ButtonLink } from '../../components/ui/button';
import { Card } from '../../components/ui/surfaces';
import { cartCopy, homeCopy, storefrontCopy } from '../../content/fa';
import { authHref } from '../auth/auth-form-data';
import { useSession } from '../auth/auth-session';
import { CustomerLoading } from '../customer/dashboard-feedback';
import { CommerceError } from './commerce-feedback';

export function CommerceAccess({
  path,
  render,
}: {
  path: '/cart' | '/checkout';
  render: (userId: string) => ReactNode;
}) {
  const session = useSession();

  if (session.isError) {
    return (
      <CommerceError
        error={session.error}
        onRetry={() => void session.refetch()}
      />
    );
  }
  if (session.isPending) return <CustomerLoading />;
  if (!session.data || session.data.user.role !== 'customer') {
    return (
      <Card className="space-y-3 p-5">
        <p>{session.data ? cartCopy.customerOnly : homeCopy.cartSignIn}</p>
        {!session.data && (
          <ButtonLink href={authHref('/login', path)}>
            {storefrontCopy.signIn}
          </ButtonLink>
        )}
      </Card>
    );
  }
  return (
    <Fragment key={session.data.user.id}>
      {render(session.data.user.id)}
    </Fragment>
  );
}
