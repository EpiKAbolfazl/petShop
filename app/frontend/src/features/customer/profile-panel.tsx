'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge, Card } from '../../components/ui/surfaces';
import { authCopy, customerCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import { profileKey } from './customer-api';
import {
  CustomerError,
  CustomerLoading,
  DashboardTitle,
} from './dashboard-feedback';
import { useCustomer } from './dashboard-shell';

export function ProfilePanel() {
  const { api, client, userId } = useCustomer();
  const key = profileKey(userId);
  const profile = useQuery({ queryKey: key, queryFn: api.getProfile });
  const save = useMutation({
    mutationFn: api.updateProfile,
    onSuccess: (updated) => client.setQueryData(key, updated),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    save.mutate({
      username: String(fields.get('username') ?? '').trim() || null,
      email: String(fields.get('email') ?? '').trim() || null,
    });
  }

  const fields = save.error instanceof ApiError ? save.error.fields : undefined;

  return (
    <div className="space-y-4">
      <DashboardTitle>{authCopy.account.title}</DashboardTitle>
      {profile.isPending ? (
        <CustomerLoading />
      ) : profile.isError ? (
        <CustomerError
          error={profile.error}
          retry={() => void profile.refetch()}
        />
      ) : (
        <Card className="space-y-5 p-4 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-xl font-bold">{customerCopy.profile.title}</h2>
            <p className="text-text-secondary">
              {customerCopy.profile.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-muted p-3">
            <p>
              {authCopy.mobile}{' '}
              <bdi dir="ltr" className="font-bold">
                {profile.data.mobile}
              </bdi>
            </p>
            <Badge tone={profile.data.isMobileVerified ? 'success' : 'warning'}>
              {profile.data.isMobileVerified
                ? customerCopy.profile.mobileVerified
                : customerCopy.profile.mobileUnverified}
            </Badge>
          </div>
          <form
            key={JSON.stringify([profile.data.username, profile.data.email])}
            noValidate
            aria-busy={save.isPending}
            className="space-y-4"
            onSubmit={handleSubmit}
          >
            <fieldset
              disabled={save.isPending}
              className="grid min-w-0 gap-4 sm:grid-cols-2"
            >
              <Input
                label={authCopy.username}
                name="username"
                dir="ltr"
                autoComplete="username"
                defaultValue={profile.data.username ?? ''}
                maxLength={64}
                error={fields?.username ? authCopy.errors.username : undefined}
              />
              <Input
                label={authCopy.email}
                name="email"
                type="email"
                dir="ltr"
                autoComplete="email"
                defaultValue={profile.data.email ?? ''}
                maxLength={320}
                error={fields?.email ? authCopy.errors.email : undefined}
              />
              <div className="sm:col-span-2">
                <Button type="submit">
                  {save.isPending ? customerCopy.saving : customerCopy.save}
                </Button>
              </div>
            </fieldset>
          </form>
          {save.isError && <CustomerError error={save.error} />}
          {save.isSuccess && (
            <p role="status" className="text-success">
              {customerCopy.profile.saved}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
