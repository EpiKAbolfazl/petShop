import type { CartItem } from '@petshop/contracts';
import { Button } from '../../components/ui/button';
import {
  cartCopy,
  checkoutCopy,
  customerCopy,
  feedbackCopy,
  homeCopy,
  orderCopy,
} from '../../content/fa';
import { ApiError } from '../../lib/api/client';

export const commerceNumber = new Intl.NumberFormat('fa-IR');
export function toman(value: string) {
  return `${commerceNumber.format(BigInt(value))} ${homeCopy.toman}`;
}

export function cartItemIssue(item: CartItem) {
  if (!item.isAvailable) return cartCopy.unavailable;
  if (item.availableQuantity === 0) return cartCopy.outOfStock;
  if (item.availableQuantity < item.quantity)
    return cartCopy.stockConflict(
      commerceNumber.format(item.availableQuantity),
    );
}

export function commerceError(error: unknown) {
  if (!(error instanceof ApiError)) return feedbackCopy.error.description;

  if (error.code === 'INSUFFICIENT_STOCK') {
    const quantity = Number(error.fields?.availableQuantity?.[0]);
    if (quantity === 0) return cartCopy.stockConflict(commerceNumber.format(0));
    if (Number.isSafeInteger(quantity) && quantity > 0)
      return cartCopy.stockConflict(commerceNumber.format(quantity));
    return checkoutCopy.unavailable;
  }
  if (error.code === 'CART_QUANTITY_LIMIT') {
    return cartCopy.limit(
      commerceNumber.format(Number(error.fields?.maxQuantity?.[0])),
    );
  }

  switch (error.code) {
    case 'CART_CHANGED':
      return checkoutCopy.cartChanged;
    case 'CART_EMPTY':
      return homeCopy.cartEmpty;
    case 'PRODUCT_UNAVAILABLE':
    case 'CART_PRODUCT_NOT_FOUND':
      return cartCopy.cannotBuy;
    case 'ADDRESS_NOT_FOUND':
      return customerCopy.errors.addressMissing;
    case 'ORDER_NOT_FOUND':
      return orderCopy.notFound;
    case 'ORDER_CANCELLATION_UNAVAILABLE':
      return orderCopy.cancellationUnavailable;
    case 'ORDER_TOTAL_TOO_LARGE':
      return checkoutCopy.amountLimit;
    default:
      return feedbackCopy.error.description;
  }
}

export function CommerceError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: (() => void) | undefined;
}) {
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm font-semibold text-danger">
        {commerceError(error)}
      </p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {feedbackCopy.error.retry}
        </Button>
      )}
    </div>
  );
}
