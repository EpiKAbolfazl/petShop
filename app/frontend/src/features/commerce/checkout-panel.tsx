'use client';

import type { CustomerAddress } from '@petshop/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Card } from '../../components/ui/surfaces';
import {
  cartCopy,
  checkoutCopy,
  customerCopy,
  homeCopy,
  orderCopy,
  uiCopy,
} from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import { AddressForm } from '../customer/address-form';
import { addressesKey, customerApi } from '../customer/customer-api';
import { CustomerLoading } from '../customer/dashboard-feedback';
import { AmountSummary } from './amount-summary';
import {
  isRejectedCheckout,
  storedCheckout,
  storeCheckout,
  type CheckoutAttempt,
} from './checkout-attempt';
import { CommerceAccess } from './commerce-access';
import {
  cartKey,
  commerceApi,
  orderDetailsKey,
  orderKey,
  useCart,
} from './commerce-api';
import {
  cartItemIssue,
  CommerceError,
  commerceNumber,
  toman,
} from './commerce-feedback';
import { DeliveryAddress } from './delivery-address';

export function CheckoutPanel() {
  return (
    <CommerceAccess
      path="/checkout"
      render={(userId) => <CustomerCheckout userId={userId} />}
    />
  );
}

function CustomerCheckout({ userId }: { userId: string }) {
  const client = useQueryClient();
  const router = useRouter();
  const cart = useCart(userId);
  const api = customerApi(client, userId);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<CustomerAddress>();
  const [isAddingAddress, setIsAddingAddress] = useState(false);
  const [attempt, setAttempt] = useState<CheckoutAttempt | null>();
  const [isAddressSaved, setIsAddressSaved] = useState(false);
  const addAddressButton = useRef<HTMLButtonElement>(null);
  const addressHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => setAttempt(storedCheckout(userId)), [userId]);

  const addressQuery = useQuery({
    queryKey: [...addressesKey(userId), page],
    queryFn: () => api.listAddresses(page),
  });
  const addresses = addressQuery.data?.data ?? [];
  const address =
    selected ??
    addresses.find(({ id }) => id === attempt?.body.addressId) ??
    addresses.find(({ isDefault }) => isDefault) ??
    addresses[0];

  const addAddress = useMutation({
    mutationFn: api.createAddress,
    async onSuccess(result) {
      setSelected(result.data);
      setIsAddingAddress(false);
      setIsAddressSaved(true);
      await client.invalidateQueries({ queryKey: addressesKey(userId) });
      addAddressButton.current?.focus();
    },
  });
  const place = useMutation({
    mutationFn: ({ body, key }: CheckoutAttempt) =>
      commerceApi(client, userId).checkout(body, key),
    async onSuccess(order) {
      client.setQueryData(orderDetailsKey(userId, order.id), order);
      await Promise.all([
        client.invalidateQueries({ queryKey: cartKey(userId) }),
        client.invalidateQueries({ queryKey: orderKey(userId) }),
      ]);
      storeCheckout(userId, null);
      router.replace(`/account/orders/${order.id}?placed=1`);
    },
    async onError(error) {
      if (!isRejectedCheckout(error)) {
        await client.invalidateQueries({ queryKey: cartKey(userId) });
        return;
      }
      storeCheckout(userId, null);
      setAttempt(null);
      if (error instanceof ApiError && error.code === 'ADDRESS_NOT_FOUND')
        setSelected(undefined);
      await Promise.all([
        client.invalidateQueries({ queryKey: cartKey(userId) }),
        client.invalidateQueries({ queryKey: addressesKey(userId) }),
      ]);
    },
  });

  const hasKeyConflict =
    place.error instanceof ApiError &&
    place.error.code === 'IDEMPOTENCY_CONFLICT';

  function handlePlace() {
    if (!address || !cart.data || place.isPending || hasKeyConflict) return;
    const request = {
      // Reusing the key prevents a second order if the first response was lost.
      key: attempt?.key ?? crypto.randomUUID(),
      body: { addressId: address.id, cartVersion: cart.data.version },
    };
    storeCheckout(userId, request);
    setAttempt(request);
    place.mutate(request);
  }

  function handleStartNewOrder() {
    storeCheckout(userId, null);
    setSelected(address);
    setAttempt(null);
    place.reset();
    requestAnimationFrame(() => addressHeading.current?.focus());
  }

  if (attempt === undefined || place.isSuccess) return <CustomerLoading />;
  if (cart.isPending) return <CustomerLoading />;
  if (!cart.data)
    return (
      <CommerceError error={cart.error} onRetry={() => void cart.refetch()} />
    );

  const conflictNotice = hasKeyConflict && (
    <div className="space-y-2">
      <p role="alert">{checkoutCopy.alreadyPlaced}</p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink variant="secondary" href="/account/orders">
          {orderCopy.title}
        </ButtonLink>
        {cart.data.items.length > 0 && (
          <Button variant="secondary" onClick={handleStartNewOrder}>
            {checkoutCopy.startNewOrder}
          </Button>
        )}
      </div>
    </div>
  );
  if (!cart.data.items.length) {
    if (conflictNotice) return <Card className="p-5">{conflictNotice}</Card>;
    if (attempt) {
      return (
        <Card className="space-y-3 p-5">
          {place.isPending ? (
            <p role="status">{checkoutCopy.placing}</p>
          ) : (
            <>
              <p role="alert">{checkoutCopy.unresolved}</p>
              <Button onClick={() => place.mutate(attempt)}>
                {checkoutCopy.retry}
              </Button>
            </>
          )}
        </Card>
      );
    }
    return (
      <Card className="space-y-3 p-5">
        <p>{homeCopy.cartEmpty}</p>
        <ButtonLink href="/products">{cartCopy.continueShopping}</ButtonLink>
      </Card>
    );
  }

  const hasIssues = cart.data.items.some(cartItemIssue);
  const isEditingBlocked = isAddingAddress || place.isPending;
  const canPlace = Boolean(
    address &&
    !isAddingAddress &&
    !addAddress.isPending &&
    !hasIssues &&
    !addressQuery.isError &&
    !place.isPending &&
    !hasKeyConflict,
  );
  const totalPages = addressQuery.data?.meta?.totalPages ?? 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <section className="space-y-3" aria-labelledby="checkout-address">
        <Card className="space-y-3 p-4 sm:p-5">
          <h2
            id="checkout-address"
            ref={addressHeading}
            tabIndex={-1}
            className="text-xl font-bold"
          >
            {checkoutCopy.address}
          </h2>
          {addressQuery.isPending && <CustomerLoading />}
          {addressQuery.isError && (
            <CommerceError
              error={addressQuery.error}
              onRetry={() => void addressQuery.refetch()}
            />
          )}
          {addressQuery.isSuccess && !addresses.length && (
            <p>{checkoutCopy.noAddress}</p>
          )}
          {addresses.length > 0 && (
            <fieldset className="min-w-0 space-y-2" disabled={isEditingBlocked}>
              <legend className="mb-2 text-sm">
                {checkoutCopy.chooseAddress}
              </legend>
              {addresses.map((item) => (
                <label
                  key={item.id}
                  className="flex min-h-11 gap-3 rounded-xl border border-border p-3 has-checked:border-warning has-checked:bg-surface-muted has-[:enabled]:cursor-pointer"
                >
                  <input
                    type="radio"
                    name="delivery-address"
                    className="mt-1 size-4 shrink-0 self-start accent-warning"
                    checked={address?.id === item.id}
                    onChange={() => {
                      setSelected(item);
                      if (!hasKeyConflict) place.reset();
                    }}
                  />
                  <div className="min-w-0">
                    {item.label && (
                      <span className="font-bold wrap-anywhere">
                        {item.label}
                      </span>
                    )}
                    <DeliveryAddress address={item} />
                  </div>
                </label>
              ))}
            </fieldset>
          )}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                disabled={page === 1 || isEditingBlocked}
                onClick={() => {
                  setSelected(address);
                  setPage((value) => value - 1);
                }}
              >
                {uiCopy.previousPage}
              </Button>
              <span>{uiCopy.page(commerceNumber.format(page))}</span>
              <Button
                variant="secondary"
                disabled={page >= totalPages || isEditingBlocked}
                onClick={() => {
                  setSelected(address);
                  setPage((value) => value + 1);
                }}
              >
                {uiCopy.nextPage}
              </Button>
            </div>
          )}
          {address && !addresses.some(({ id }) => id === address.id) && (
            <div className="space-y-1 rounded-xl border border-border p-3">
              <h3 className="font-bold">{checkoutCopy.selectedAddress}</h3>
              <DeliveryAddress address={address} />
            </div>
          )}
          <Button
            ref={addAddressButton}
            variant={
              addressQuery.isSuccess && !addresses.length
                ? 'primary'
                : 'secondary'
            }
            disabled={isEditingBlocked}
            onClick={() => {
              addAddress.reset();
              setIsAddressSaved(false);
              setIsAddingAddress(true);
            }}
          >
            {customerCopy.addresses.add}
          </Button>
          {isAddressSaved && (
            <p role="status" className="text-sm text-success">
              {checkoutCopy.addressSaved}
            </p>
          )}
        </Card>
        {isAddingAddress && (
          <AddressForm
            address={null}
            error={addAddress.error}
            isPending={addAddress.isPending}
            onCancel={() => {
              setIsAddingAddress(false);
              requestAnimationFrame(() => addAddressButton.current?.focus());
            }}
            onSave={(input) => addAddress.mutate(input)}
          />
        )}
      </section>
      <Card className="space-y-4 bg-page-background p-4 sm:p-5">
        <h2 className="text-xl font-bold">{checkoutCopy.summary}</h2>
        <ul className="divide-y divide-border-muted border-y border-border-muted">
          {cart.data.items.map((item) => (
            <li
              className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm wrap-anywhere"
              key={item.productId}
            >
              <span>
                <bdi>{item.title}</bdi> × {commerceNumber.format(item.quantity)}
              </span>
              <bdi>{toman(item.lineTotalToman)}</bdi>
            </li>
          ))}
        </ul>
        <AmountSummary {...cart.data} />
        <p className="text-sm text-text-secondary">{checkoutCopy.payment}</p>
        {hasIssues && (
          <p className="text-sm font-semibold text-danger">
            {checkoutCopy.unavailable}
          </p>
        )}
        {conflictNotice}
        {attempt && !place.isPending && !hasKeyConflict && (
          <p role="status" className="text-sm">
            {checkoutCopy.resume}
          </p>
        )}
        {place.error && !hasKeyConflict && (
          <CommerceError error={place.error} />
        )}
        <Button className="w-full" disabled={!canPlace} onClick={handlePlace}>
          {place.isPending ? checkoutCopy.placing : checkoutCopy.place}
        </Button>
        <ButtonLink variant="quiet" href="/cart">
          {checkoutCopy.back}
        </ButtonLink>
      </Card>
    </div>
  );
}
