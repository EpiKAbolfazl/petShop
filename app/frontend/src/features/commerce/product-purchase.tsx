'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { cartCopy, feedbackCopy, productCopy } from '../../content/fa';
import { authHref } from '../auth/auth-form-data';
import { useSession } from '../auth/auth-session';
import { productPath } from '../storefront/catalog-paths';
import { ProductQuantity } from '../storefront/product-quantity';
import { cartKey, commerceApi, receiveCart, useCart } from './commerce-api';
import { commerceError } from './commerce-feedback';

export function ProductPurchase({
  productId,
  slug,
  purchaseLimit,
  initialQuantity,
  children,
}: {
  productId: string;
  slug: string;
  purchaseLimit: number;
  initialQuantity: number;
  children: ReactNode;
}) {
  const { data: session, isError, refetch } = useSession();
  const userId =
    session?.user.role === 'customer' ? session.user.id : undefined;
  const client = useQueryClient();
  const cart = useCart(userId);
  const [desiredQuantity, setQuantity] = useState(initialQuantity);
  const change = useMutation({
    mutationFn: (quantity: number) =>
      commerceApi(client, userId!).add({ productId, quantity }),
    onSuccess: async (updated) => {
      await receiveCart(client, userId!, updated);
      setQuantity(1);
    },
    onError: () => client.invalidateQueries({ queryKey: cartKey(userId) }),
  });

  const existing = cart.data?.items.find(
    (item) => item.productId === productId,
  );
  const maxQuantity =
    existing && cart.data
      ? Math.min(existing.availableQuantity, cart.data.maxItemQuantity) -
        existing.quantity
      : purchaseLimit;
  const quantity = Math.min(desiredQuantity, Math.max(1, maxQuantity));
  const canChooseQuantity = maxQuantity > 0 && !change.isPending;

  return (
    <>
      <ProductQuantity
        isInStock={canChooseQuantity}
        quantity={quantity}
        maxQuantity={maxQuantity}
        onChange={(value) => {
          change.reset();
          setQuantity(value);
        }}
      />
      {isError && maxQuantity > 0 ? (
        <Button onClick={() => void refetch()}>
          {feedbackCopy.error.retry}
        </Button>
      ) : session === null && maxQuantity > 0 ? (
        <ButtonLink href={authHref('/login', productPath(slug, quantity))}>
          {productCopy.addToCart}
        </ButtonLink>
      ) : (
        <Button
          disabled={!userId || !canChooseQuantity}
          onClick={() => change.mutate(quantity)}
        >
          {change.isPending ? cartCopy.adding : productCopy.addToCart}
        </Button>
      )}
      {children}
      {session?.user.role === 'admin' && (
        <p role="status">{cartCopy.customerOnly}</p>
      )}
      {change.error && (
        <p role="alert" className="text-sm text-danger">
          {commerceError(change.error)}
        </p>
      )}
      {change.isSuccess && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-x-3 text-sm text-success"
        >
          {cartCopy.added}
          <ButtonLink variant="quiet" href="/cart">
            {cartCopy.view}
          </ButtonLink>
        </p>
      )}
      {userId &&
        purchaseLimit > 0 &&
        maxQuantity <= 0 &&
        !change.error &&
        !change.isSuccess && (
          <p role="status">
            <ButtonLink variant="quiet" href="/cart">
              {cartCopy.view}
            </ButtonLink>
          </p>
        )}
    </>
  );
}
