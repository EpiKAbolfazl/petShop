'use client';

import type { CartItem } from '@petshop/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Dialog } from '../../components/ui/modal';
import { Card } from '../../components/ui/surfaces';
import { cartCopy, feedbackCopy, homeCopy, uiCopy } from '../../content/fa';
import { CustomerLoading } from '../customer/dashboard-feedback';
import { productPath } from '../storefront/catalog-paths';
import { ProductQuantity } from '../storefront/product-quantity';
import { CommerceAccess } from './commerce-access';
import { cartKey, commerceApi, receiveCart, useCart } from './commerce-api';
import {
  cartItemIssue,
  CommerceError,
  commerceNumber,
  toman,
} from './commerce-feedback';

type CartChange =
  | { kind: 'quantity'; productId: string; value: number }
  | { kind: 'remove'; productId: string }
  | { kind: 'clear' };

export function CartPanel() {
  return (
    <CommerceAccess
      path="/cart"
      render={(userId) => <CustomerCart userId={userId} />}
    />
  );
}

function CustomerCart({ userId }: { userId: string }) {
  const client = useQueryClient();
  const api = commerceApi(client, userId);
  const cart = useCart(userId);
  const [isConfirming, setIsConfirming] = useState(false);
  const cartStatus = useRef<HTMLParagraphElement>(null);
  const change = useMutation({
    mutationFn: (action: CartChange) => {
      switch (action.kind) {
        case 'quantity':
          return api.setQuantity(action.productId, { quantity: action.value });
        case 'remove':
          return api.remove(action.productId);
        case 'clear':
          return api.clear();
      }
    },
    async onSuccess(updated) {
      await receiveCart(client, userId, updated);
      setIsConfirming(false);
    },
    onError: () => client.invalidateQueries({ queryKey: cartKey(userId) }),
  });

  const didRemoveItems =
    change.isSuccess && change.variables.kind !== 'quantity';
  useEffect(() => {
    if (didRemoveItems) cartStatus.current?.focus();
  }, [didRemoveItems]);

  if (cart.isPending) return <CustomerLoading />;
  if (!cart.data)
    return (
      <CommerceError error={cart.error} onRetry={() => void cart.refetch()} />
    );
  if (cart.data.items.length === 0) {
    return (
      <Card className="space-y-3 p-5">
        <p ref={cartStatus} role="status" tabIndex={-1}>
          {homeCopy.cartEmpty}
        </p>
        <ButtonLink href="/products">{cartCopy.continueShopping}</ButtonLink>
      </Card>
    );
  }

  const { items, subtotalToman, maxItemQuantity } = cart.data;
  const hasIssues = items.some(cartItemIssue);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <ul className="space-y-3">
          {items.map((item) => (
            <CartLine
              key={item.productId}
              item={item}
              maxItemQuantity={maxItemQuantity}
              isBusy={change.isPending}
              onChange={(value) =>
                change.mutate({
                  kind: 'quantity',
                  productId: item.productId,
                  value,
                })
              }
              onRemove={() =>
                change.mutate({ kind: 'remove', productId: item.productId })
              }
            />
          ))}
        </ul>
        <Card className="space-y-4 bg-page-background p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-lg font-extrabold">
            <h2>{cartCopy.subtotal}</h2>
            <bdi>{toman(subtotalToman)}</bdi>
          </div>
          <p className="text-sm text-text-secondary">{cartCopy.priceNote}</p>
          {hasIssues ? (
            <p className="text-sm font-semibold text-danger">
              {cartCopy.blocked}
            </p>
          ) : (
            <ButtonLink className="w-full" href="/checkout">
              {cartCopy.checkout}
            </ButtonLink>
          )}
          <div className="flex flex-wrap gap-2">
            <ButtonLink variant="quiet" href="/products">
              {cartCopy.continueShopping}
            </ButtonLink>
            <Button
              variant="quiet"
              className="enabled:text-danger"
              disabled={change.isPending}
              onClick={() => {
                change.reset();
                setIsConfirming(true);
              }}
            >
              {cartCopy.clear}
            </Button>
          </div>
          {change.isPending && <p role="status">{feedbackCopy.loading}</p>}
          {change.isSuccess && (
            <p
              ref={cartStatus}
              role="status"
              tabIndex={-1}
              className="text-success"
            >
              {cartCopy.changed}
            </p>
          )}
          {change.error && change.variables?.kind !== 'clear' && (
            <CommerceError error={change.error} />
          )}
          {cart.isError && (
            <CommerceError
              error={cart.error}
              onRetry={() => void cart.refetch()}
            />
          )}
        </Card>
      </div>
      <Dialog
        isOpen={isConfirming}
        isCloseDisabled={change.isPending}
        onClose={() => setIsConfirming(false)}
        title={cartCopy.clear}
        description={cartCopy.clearConfirm}
      >
        <Button
          disabled={change.isPending}
          className="me-2"
          onClick={() => change.mutate({ kind: 'clear' })}
        >
          {change.isPending ? feedbackCopy.loading : cartCopy.clear}
        </Button>
        <Button
          variant="secondary"
          disabled={change.isPending}
          onClick={() => setIsConfirming(false)}
        >
          {uiCopy.cancel}
        </Button>
        {change.error && <CommerceError error={change.error} />}
      </Dialog>
    </>
  );
}

function CartLine({
  item,
  maxItemQuantity,
  isBusy,
  onChange,
  onRemove,
}: {
  item: CartItem;
  maxItemQuantity: number;
  isBusy: boolean;
  onChange: (value: number) => void;
  onRemove: () => void;
}) {
  const issue = cartItemIssue(item);
  const available = Math.min(item.availableQuantity, maxItemQuantity);
  return (
    <li>
      <Card className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0 space-y-1">
          <h2 className="font-bold wrap-anywhere">
            {item.isAvailable ? (
              <Link className="underline" href={productPath(item.slug)}>
                {item.title}
              </Link>
            ) : (
              item.title
            )}
          </h2>
          <p className="text-sm text-text-secondary">
            {cartCopy.unitPrice} <bdi>{toman(item.unitPriceToman)}</bdi>
          </p>
          <p className="font-semibold">
            {cartCopy.lineTotal} <bdi>{toman(item.lineTotalToman)}</bdi>
          </p>
          {issue && (
            <p className="text-sm font-semibold text-danger">{issue}</p>
          )}
        </div>
        <div className="grid grid-cols-[minmax(8rem,1fr)_auto] items-end gap-2 sm:w-56">
          <ProductQuantity
            isInStock={!isBusy && !issue}
            quantity={item.quantity}
            maxQuantity={available}
            onChange={onChange}
          />
          <Button
            variant="quiet"
            aria-label={cartCopy.removeItem(item.title)}
            className="enabled:text-danger"
            disabled={isBusy}
            onClick={onRemove}
          >
            {cartCopy.remove}
          </Button>
          {available > 0 && item.quantity > available && (
            <Button
              className="col-span-full"
              variant="secondary"
              disabled={isBusy}
              onClick={() => onChange(available)}
            >
              {cartCopy.adjustStock(commerceNumber.format(available))}
            </Button>
          )}
        </div>
      </Card>
    </li>
  );
}
