'use client';

import type { OrderDetails, OrderStatus } from '@petshop/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Dialog } from '../../components/ui/modal';
import { Badge, Card } from '../../components/ui/surfaces';
import { cartCopy, checkoutCopy, orderCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import {
  CustomerLoading,
  dashboardPageHref,
  DashboardPagination,
  DashboardTitle,
} from '../customer/dashboard-feedback';
import { useCustomer } from '../customer/dashboard-shell';
import { AmountSummary } from './amount-summary';
import {
  cartKey,
  commerceApi,
  orderDetailsKey,
  orderKey,
} from './commerce-api';
import { CommerceError, commerceNumber, toman } from './commerce-feedback';
import { DeliveryAddress } from './delivery-address';

const ordersPath = '/account/orders';
const orderDate = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function OrdersPanel({ page }: { page: number }) {
  const { client, userId } = useCustomer();
  const api = commerceApi(client, userId);
  const query = useQuery({
    queryKey: [...orderKey(userId), 'page', page],
    queryFn: () => api.orders(page),
  });

  return (
    <div className="space-y-4">
      <DashboardTitle>{orderCopy.title}</DashboardTitle>
      {query.isPending && <CustomerLoading />}
      {query.isError && (
        <CommerceError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.data?.meta?.totalItems === 0 && (
        <Card className="space-y-3 p-5">
          <p>{orderCopy.empty}</p>
          <ButtonLink href="/products">{cartCopy.continueShopping}</ButtonLink>
        </Card>
      )}
      {query.data && query.data.data.length > 0 && (
        <ul className="space-y-3">
          {query.data.data.map((order) => (
            <li key={order.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                <div className="w-full min-w-0 space-y-2 sm:w-auto">
                  <OrderNumber number={order.orderNumber} isHeading />
                  <p className="text-sm text-text-secondary">
                    <OrderDate value={order.createdAt} />
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Status status={order.status} />
                  <bdi className="font-bold">{toman(order.totalToman)}</bdi>
                  <ButtonLink
                    href={dashboardPageHref(`${ordersPath}/${order.id}`, page)}
                    variant="secondary"
                    aria-label={orderCopy.view(order.orderNumber)}
                  >
                    {orderCopy.details}
                  </ButtonLink>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {query.data?.meta && (
        <DashboardPagination
          page={page}
          totalPages={query.data.meta.totalPages}
          path={ordersPath}
        />
      )}
    </div>
  );
}

export function OrderPanel({
  orderId,
  isNew,
  listPage,
}: {
  orderId: string;
  isNew: boolean;
  listPage: number;
}) {
  const { client, userId } = useCustomer();
  const api = commerceApi(client, userId);
  const queryKey = orderDetailsKey(userId, orderId);
  const order = useQuery({ queryKey, queryFn: () => api.order(orderId) });
  const [isConfirming, setIsConfirming] = useState(false);
  const cancelStatus = useRef<HTMLParagraphElement>(null);
  const cancel = useMutation({
    mutationFn: () => api.cancel(orderId),
    async onSuccess(result) {
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, result);
      setIsConfirming(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: orderKey(userId) }),
        client.invalidateQueries({ queryKey: cartKey(userId) }),
      ]);
    },
    async onError(error) {
      await order.refetch();
      if (error instanceof ApiError && error.status === 409)
        setIsConfirming(false);
    },
  });

  useEffect(() => {
    if (cancel.isSuccess) cancelStatus.current?.focus();
  }, [cancel.isSuccess]);

  const listHref = dashboardPageHref(ordersPath, listPage);
  if (order.isPending) return <CustomerLoading />;
  if (!order.data) {
    return (
      <div className="space-y-3">
        <DashboardTitle>{orderCopy.details}</DashboardTitle>
        <CommerceError
          error={order.error}
          onRetry={
            order.error instanceof ApiError && order.error.status === 404
              ? undefined
              : () => void order.refetch()
          }
        />
        <ButtonLink variant="quiet" href={listHref}>
          {orderCopy.title}
        </ButtonLink>
      </div>
    );
  }

  const details = order.data;
  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-2">
        <ButtonLink variant="quiet" href={listHref}>
          {orderCopy.title}
        </ButtonLink>
        <DashboardTitle>{orderCopy.details}</DashboardTitle>
      </div>
      {isNew && details.status !== 'cancelled' && (
        <Card role="status" className="space-y-1 p-4">
          <p className="font-bold text-success">{orderCopy.confirmed}</p>
          <p className="text-sm">{orderCopy.confirmedNext}</p>
        </Card>
      )}
      {cancel.isSuccess && (
        <p
          ref={cancelStatus}
          role="status"
          tabIndex={-1}
          className="font-semibold text-success"
        >
          {orderCopy.cancelled}
        </p>
      )}
      {cancel.error && !isConfirming && <CommerceError error={cancel.error} />}
      <Card className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
        <dl className="w-full min-w-0 space-y-1 sm:w-auto">
          <dt className="text-sm text-text-secondary">{orderCopy.number}</dt>
          <dd>
            <OrderNumber number={details.orderNumber} />
          </dd>
          <dt className="text-sm text-text-secondary">{orderCopy.createdAt}</dt>
          <dd>
            <OrderDate value={details.createdAt} />
          </dd>
        </dl>
        <div className="space-y-2">
          <p className="text-sm text-text-secondary">{orderCopy.status}</p>
          <Status status={details.status} />
        </div>
        {details.canCancel && (
          <Button
            variant="secondary"
            disabled={cancel.isPending}
            onClick={() => {
              cancel.reset();
              setIsConfirming(true);
            }}
          >
            {orderCopy.cancel}
          </Button>
        )}
      </Card>
      <div className="grid gap-3 xl:grid-cols-2">
        <section aria-labelledby="order-items">
          <Card className="space-y-3 p-4 sm:p-5">
            <h2 className="font-bold" id="order-items">
              {orderCopy.items}
            </h2>
            <ul className="divide-y divide-border">
              {details.items.map((item) => (
                <li
                  className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm wrap-anywhere"
                  key={item.productId}
                >
                  <span>
                    <bdi>{item.title}</bdi> ×{' '}
                    {commerceNumber.format(item.quantity)}
                  </span>
                  <bdi>{toman(item.lineTotalToman)}</bdi>
                </li>
              ))}
            </ul>
            <AmountSummary {...details} />
          </Card>
        </section>
        <div className="space-y-3">
          <section aria-labelledby="delivery-snapshot">
            <Card className="space-y-2 p-4 sm:p-5">
              <h2 id="delivery-snapshot" className="font-bold">
                {checkoutCopy.address}
              </h2>
              <DeliveryAddress address={details.address} />
            </Card>
          </section>
          <OrderHistory history={details.history} />
        </div>
      </div>
      <Dialog
        isOpen={isConfirming}
        onClose={() => setIsConfirming(false)}
        title={orderCopy.cancel}
        description={orderCopy.confirmCancel}
      >
        <Button onClick={() => cancel.mutate()} disabled={cancel.isPending}>
          {cancel.isPending ? orderCopy.cancelPending : orderCopy.cancel}
        </Button>
        {cancel.error && <CommerceError error={cancel.error} />}
      </Dialog>
    </div>
  );
}

function OrderNumber({
  number,
  isHeading = false,
}: {
  number: string;
  isHeading?: boolean;
}) {
  const [notice, setNotice] = useState('');
  const reference = (
    <bdi
      dir="ltr"
      className="block min-w-0 font-bold break-all select-text tabular-nums"
    >
      {number}
    </bdi>
  );

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(number);
      setNotice(orderCopy.numberCopied);
    } catch {
      setNotice(orderCopy.numberCopyError);
    }
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3">
      {isHeading ? <h2 className="min-w-0">{reference}</h2> : reference}
      <Button
        variant="quiet"
        className="text-sm"
        onClick={() => void handleCopy()}
      >
        {orderCopy.copyNumber}
      </Button>
      <p role="status" className="basis-full text-sm">
        {notice}
      </p>
    </div>
  );
}

function OrderHistory({ history }: { history: OrderDetails['history'] }) {
  return (
    <section aria-labelledby="order-history">
      <Card className="space-y-2 p-4 sm:p-5">
        <h2 id="order-history" className="font-bold">
          {orderCopy.history}
        </h2>
        <ol className="space-y-2">
          {history.map((event) => (
            <li
              key={event.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-s-2 border-border ps-3"
            >
              <span className="font-semibold">
                {orderCopy.statuses[event.status]}
              </span>
              <span className="text-sm text-text-secondary">
                <OrderDate value={event.createdAt} />
              </span>
            </li>
          ))}
        </ol>
      </Card>
    </section>
  );
}

function Status({ status }: { status: OrderStatus }) {
  return <Badge>{orderCopy.statuses[status]}</Badge>;
}

function OrderDate({ value }: { value: string }) {
  return <time dateTime={value}>{orderDate.format(new Date(value))}</time>;
}
