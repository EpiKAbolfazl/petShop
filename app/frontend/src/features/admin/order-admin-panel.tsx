'use client';
import type { AdminOrderDetails, OrderStatus } from '@petshop/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Dialog } from '../../components/ui/modal';
import { Card } from '../../components/ui/surfaces';
import {
  adminCopy,
  adminOperationsCopy as copy,
  checkoutCopy,
  customerCopy,
  feedbackCopy,
  orderCopy,
  uiCopy,
} from '../../content/fa';
import {
  CustomerError,
  CustomerLoading,
  DashboardTitle,
} from '../customer/dashboard-feedback';
import { DeliveryAddress } from '../commerce/delivery-address';
import { AmountSummary } from '../commerce/amount-summary';
import { toman } from '../commerce/commerce-feedback';
import { feedbackNumber } from '../feedback/feedback-message';
import { ApiError } from '../../lib/api/client';
import { adminKey } from './admin-api';
import { useAdmin } from './admin-shell';
import type { OperationsFilters } from './operations-filters';
import { operationsHref } from './operations-filters';
import {
  formatDate,
  formatDateTime,
  OperationFilters,
  OperationNotice,
  OperationStatus,
  OperationsResults,
  OperationsTable,
  operationError,
} from './operations-ui';

export function OrderAdminPanel({ filters }: { filters: OperationsFilters }) {
  const { api, userId } = useAdmin();
  const query = useQuery({
    queryKey: [...adminKey(userId), 'orders', filters],
    queryFn: ({ signal }) => api.orders(filters, signal),
  });
  return (
    <div className="space-y-4">
      <DashboardTitle>{copy.orders}</DashboardTitle>
      <OperationFilters section="orders" filters={filters} />
      <OperationsResults
        section="orders"
        filters={filters}
        isPending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
        meta={query.data?.meta}
      >
        <OperationsTable
          title={copy.orders}
          items={query.data?.data ?? []}
          columns={[
            {
              label: copy.orderSearch,
              width: 'xl:w-1/5',
              render: (row) => (
                <bdi className="font-bold">{row.orderNumber}</bdi>
              ),
            },
            {
              label: copy.customer,
              width: 'xl:w-1/5',
              render: (row) => <bdi>{row.customerName ?? row.customerId}</bdi>,
            },
            {
              label: orderCopy.createdAt,
              render: (row) => (
                <time dateTime={row.createdAt}>
                  {formatDate(row.createdAt)}
                </time>
              ),
            },
            {
              label: checkoutCopy.total,
              render: (row) => <bdi>{toman(row.totalToman)}</bdi>,
            },
            {
              label: adminCopy.status,
              render: (row) => (
                <OperationStatus
                  status={row.status}
                  label={orderCopy.statuses[row.status]}
                />
              ),
            },
            {
              label: adminCopy.action,
              render: (row) => (
                <ButtonLink
                  variant="secondary"
                  href={`/admin/orders/${row.id}?${new URLSearchParams(filters)}`}
                  aria-label={orderCopy.view(row.orderNumber)}
                >
                  {copy.orderDetails}
                </ButtonLink>
              ),
            },
          ]}
        />
      </OperationsResults>
    </div>
  );
}
function OrderTransitionDialog({
  order,
  onClose,
  onSaved,
}: {
  order: AdminOrderDetails;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { api } = useAdmin();
  const [status, setStatus] = useState<OrderStatus>(
    order.allowedTransitions[0]!,
  );
  const [reason, setReason] = useState('');
  const required = ['cancelled', 'return_requested', 'returned'].includes(
    status,
  );
  const mutation = useMutation({
    mutationFn: () =>
      api.setOrderStatus(order.id, {
        previousStatus: order.status,
        status,
        reason: reason.trim(),
      }),
    onSuccess: onSaved,
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!required || reason.trim()) mutation.mutate();
  }
  return (
    <Dialog
      isOpen
      title={copy.changeStatus}
      description={<bdi className="font-bold">{order.orderNumber}</bdi>}
      onClose={onClose}
      isCloseDisabled={mutation.isPending}
    >
      <form className="space-y-3" onSubmit={submit}>
        <label className="ui-field">
          {copy.nextStatus}
          <select
            className="ui-input"
            value={status}
            disabled={mutation.isPending}
            onChange={(e) => setStatus(e.target.value as OrderStatus)}
          >
            {order.allowedTransitions.map((value) => (
              <option key={value} value={value}>
                {orderCopy.statuses[value]}
              </option>
            ))}
          </select>
        </label>
        <p>{copy.orderTransition(orderCopy.statuses[status])}</p>
        {['cancelled', 'returned'].includes(status) && (
          <p className="rounded-xl bg-surface-muted p-3">
            {copy.orderRestoreStock}
          </p>
        )}
        <label className="ui-field">
          <span>
            {copy.reason}
            {required && (
              <span aria-hidden="true" className="ui-field-hint">
                {' '}
                ({uiCopy.required})
              </span>
            )}
          </span>
          <textarea
            className="ui-input"
            dir="auto"
            rows={3}
            maxLength={2000}
            required={required}
            aria-describedby={required ? 'reason-required-hint' : undefined}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={mutation.isPending}
          />
        </label>
        {required && (
          <p id="reason-required-hint" className="text-sm text-text-secondary">
            {copy.reasonRequired}
          </p>
        )}
        {mutation.error && (
          <p role="alert" className="text-danger">
            {operationError(mutation.error) ?? feedbackCopy.error.description}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            disabled={
              mutation.isPending ||
              (required && !reason.trim()) ||
              (mutation.error instanceof ApiError &&
                mutation.error.status === 409)
            }
          >
            {mutation.isPending ? adminCopy.submitting : copy.changeStatus}
          </Button>
          <Button
            variant="secondary"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            {uiCopy.cancel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
export function AdminOrderDetailsPanel({
  id,
  filters,
}: {
  id: string;
  filters: OperationsFilters;
}) {
  const { api, userId, client } = useAdmin();
  const query = useQuery({
    queryKey: [...adminKey(userId), 'order', id],
    queryFn: ({ signal }) => api.order(id, signal),
  });
  const [isOpen, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const order = query.data;
  return (
    <div className="space-y-4">
      <ButtonLink variant="quiet" href={operationsHref('orders', filters)}>
        {customerCopy.backToList}
      </ButtonLink>
      <DashboardTitle>{copy.orderDetails}</DashboardTitle>
      <OperationNotice notice={notice} />
      {query.isPending ? (
        <CustomerLoading />
      ) : query.isError ? (
        <CustomerError error={query.error} retry={() => void query.refetch()} />
      ) : (
        order && (
          <>
            <Card className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 wrap-anywhere">
                  <h2 className="font-bold">
                    <bdi>{order.orderNumber}</bdi>
                  </h2>
                  <time
                    className="text-sm text-text-secondary"
                    dateTime={order.createdAt}
                  >
                    {formatDate(order.createdAt)}
                  </time>
                  <p className="text-sm">
                    <bdi>{order.customerId}</bdi>
                  </p>
                </div>
                <OperationStatus
                  status={order.status}
                  label={orderCopy.statuses[order.status]}
                />
              </div>
              {order.allowedTransitions.length ? (
                <Button
                  onClick={() => {
                    setNotice('');
                    setOpen(true);
                  }}
                >
                  {copy.changeStatus}
                </Button>
              ) : (
                <p className="text-sm text-text-secondary">
                  {copy.terminalOrder}
                </p>
              )}
            </Card>
            <div className="grid gap-3 md:grid-cols-2">
              <Card className="space-y-3 p-4">
                <h2 className="font-bold">{checkoutCopy.address}</h2>
                <DeliveryAddress address={order.address} />
              </Card>
              <Card className="space-y-3 p-4">
                <h2 className="font-bold">{checkoutCopy.total}</h2>
                <AmountSummary {...order} />
              </Card>
            </div>
            <Card className="space-y-3 p-4">
              <h2 className="font-bold">{orderCopy.items}</h2>
              <ul className="divide-y divide-border-muted">
                {order.items.map((item) => (
                  <li
                    key={item.productId}
                    className="flex flex-wrap items-start justify-between gap-2 py-3 wrap-anywhere"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">
                        <bdi>{item.title}</bdi>
                      </p>
                      <p className="text-sm text-text-secondary">
                        {feedbackNumber.format(item.quantity)} ×{' '}
                        <bdi>{toman(item.unitPriceToman)}</bdi>
                      </p>
                    </div>
                    <bdi>{toman(item.lineTotalToman)}</bdi>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="space-y-3 p-4">
              <h2 className="font-bold">{orderCopy.history}</h2>
              <ol className="divide-y divide-border-muted">
                {order.history.map((entry) => (
                  <li key={entry.id} className="space-y-2 py-3 wrap-anywhere">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <OperationStatus
                        status={entry.status}
                        label={orderCopy.statuses[entry.status]}
                      />
                      <time
                        className="text-sm text-text-secondary"
                        dateTime={entry.createdAt}
                      >
                        {formatDateTime(entry.createdAt)}
                      </time>
                    </div>
                    {entry.actorId && (
                      <p className="text-sm">
                        {copy.actor}: <bdi>{entry.actorId}</bdi>
                      </p>
                    )}
                    {entry.reason && <p dir="auto">{entry.reason}</p>}
                  </li>
                ))}
              </ol>
            </Card>
            {isOpen && (
              <OrderTransitionDialog
                order={order}
                onClose={() => {
                  setOpen(false);
                  void query.refetch();
                }}
                onSaved={() => {
                  setOpen(false);
                  setNotice(copy.saved);
                  void client.invalidateQueries({ queryKey: adminKey(userId) });
                }}
              />
            )}
          </>
        )
      )}
    </div>
  );
}
