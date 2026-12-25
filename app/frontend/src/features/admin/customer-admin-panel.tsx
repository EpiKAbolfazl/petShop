'use client';
import type { AdminCustomer } from '@petshop/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/modal';
import {
  adminCopy,
  adminOperationsCopy as copy,
  feedbackCopy,
  uiCopy,
} from '../../content/fa';
import { DashboardTitle } from '../customer/dashboard-feedback';
import { feedbackNumber } from '../feedback/feedback-message';
import { ApiError } from '../../lib/api/client';
import { adminKey } from './admin-api';
import { useAdmin } from './admin-shell';
import type { OperationsFilters } from './operations-filters';
import {
  formatDate,
  OperationFilters,
  OperationNotice,
  OperationStatus,
  OperationsResults,
  OperationsTable,
  operationError,
} from './operations-ui';

function CustomerStatusDialog({
  customer,
  onClose,
  onSaved,
}: {
  customer: AdminCustomer;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { api } = useAdmin();
  const suspend = customer.status === 'active';
  const action = suspend ? copy.suspend : copy.reactivate;
  const mutation = useMutation({
    mutationFn: () =>
      api.setCustomerStatus(customer.id, {
        status: suspend ? 'suspended' : 'active',
        revision: customer.revision,
      }),
    onSuccess: onSaved,
  });
  return (
    <Dialog
      isOpen
      title={action}
      description={
        <>
          <strong className="block">
            <bdi>{customer.username ?? customer.mobile}</bdi>
          </strong>
          {suspend ? copy.suspendHint : copy.reactivateHint}
        </>
      }
      onClose={onClose}
      isCloseDisabled={mutation.isPending}
    >
      {mutation.error && (
        <p role="alert" className="text-danger">
          {operationError(mutation.error) ?? feedbackCopy.error.description}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={
            mutation.isPending ||
            (mutation.error instanceof ApiError &&
              mutation.error.status === 409)
          }
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? adminCopy.submitting : action}
        </Button>
        <Button
          variant="secondary"
          disabled={mutation.isPending}
          onClick={onClose}
        >
          {uiCopy.cancel}
        </Button>
      </div>
    </Dialog>
  );
}
export function CustomerAdminPanel({
  filters,
}: {
  filters: OperationsFilters;
}) {
  const { api, userId, client } = useAdmin();
  const [customer, setCustomer] = useState<AdminCustomer | null>(null);
  const [notice, setNotice] = useState('');
  const query = useQuery({
    queryKey: [...adminKey(userId), 'users', filters],
    queryFn: ({ signal }) => api.customers(filters, signal),
  });
  return (
    <div className="space-y-4">
      <DashboardTitle>{copy.users}</DashboardTitle>
      <OperationFilters section="users" filters={filters} />
      <OperationNotice notice={notice} />
      <OperationsResults
        section="users"
        filters={filters}
        isPending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
        meta={query.data?.meta}
      >
        <OperationsTable
          title={copy.users}
          items={query.data?.data ?? []}
          columns={[
            {
              label: copy.customer,
              render: (row) => (
                <>
                  <p className="font-bold">
                    <bdi>{row.username ?? copy.customer}</bdi>
                  </p>
                  <p className="text-xs text-text-secondary">
                    <bdi>{row.id}</bdi>
                  </p>
                </>
              ),
            },
            {
              label: copy.mobile,
              render: (row) => (
                <>
                  <bdi dir="ltr">{row.mobile}</bdi>
                  <p className="text-sm text-text-secondary">
                    {row.isVerified ? copy.verified : copy.unverified}
                  </p>
                  <p className="text-sm">
                    <bdi>{row.email ?? copy.noValue}</bdi>
                  </p>
                </>
              ),
            },
            {
              label: copy.registration,
              render: (row) => (
                <time dateTime={row.createdAt}>
                  {formatDate(row.createdAt)}
                </time>
              ),
            },
            {
              label: copy.orderCount,
              render: (row) => feedbackNumber.format(row.orderCount),
            },
            {
              label: adminCopy.status,
              render: (row) => (
                <OperationStatus
                  status={row.status}
                  label={copy.customerStatus[row.status]}
                />
              ),
            },
            {
              label: adminCopy.action,
              render: (row) =>
                row.status !== 'deleted' && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setNotice('');
                      setCustomer(row);
                    }}
                  >
                    {row.status === 'active' ? copy.suspend : copy.reactivate}
                  </Button>
                ),
            },
          ]}
        />
      </OperationsResults>
      {customer && (
        <CustomerStatusDialog
          customer={customer}
          onClose={() => {
            setCustomer(null);
            void query.refetch();
          }}
          onSaved={() => {
            setCustomer(null);
            setNotice(copy.saved);
            void client.invalidateQueries({ queryKey: adminKey(userId) });
          }}
        />
      )}
    </div>
  );
}
