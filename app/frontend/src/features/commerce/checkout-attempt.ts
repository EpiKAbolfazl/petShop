import type { CheckoutRequest } from '@petshop/contracts';
import { ApiError } from '../../lib/api/client';

export interface CheckoutAttempt {
  key: string;
  body: CheckoutRequest;
}

const storageKey = (userId: string) => `petshop.checkout.${userId}`;
const uuidFormat = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function storedCheckout(userId: string): CheckoutAttempt | null {
  try {
    const raw = sessionStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<CheckoutAttempt> | null;
    if (
      typeof value?.key === 'string' &&
      uuidFormat.test(value.key) &&
      typeof value.body?.addressId === 'string' &&
      uuidFormat.test(value.body.addressId) &&
      typeof value.body.cartVersion === 'string' &&
      /^[a-f0-9]{64}$/.test(value.body.cartVersion)
    ) {
      return {
        key: value.key,
        body: {
          addressId: value.body.addressId,
          cartVersion: value.body.cartVersion,
        },
      };
    }
  } catch {
    // The mounted checkout can still retry with its in-memory attempt.
  }
  return null;
}

export function storeCheckout(userId: string, attempt: CheckoutAttempt | null) {
  try {
    if (attempt)
      sessionStorage.setItem(storageKey(userId), JSON.stringify(attempt));
    else sessionStorage.removeItem(storageKey(userId));
  } catch {
    // Storage can be disabled. Keep the attempt in component state.
  }
}

/** Only an explicit checkout rejection proves that the attempt created no order. */
export function isRejectedCheckout(error: unknown) {
  return (
    error instanceof ApiError &&
    [
      'INSUFFICIENT_STOCK',
      'PRODUCT_UNAVAILABLE',
      'ADDRESS_NOT_FOUND',
      'CART_EMPTY',
      'CART_CHANGED',
      'ORDER_TOTAL_TOO_LARGE',
    ].includes(error.code)
  );
}
