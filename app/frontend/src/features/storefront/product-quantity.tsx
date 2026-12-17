'use client';

import { useId } from 'react';
import { Button } from '../../components/ui/button';
import { productCopy } from '../../content/fa';
import { StorefrontIcon } from './storefront-icon';

const quantityFormat = new Intl.NumberFormat('fa-IR', { useGrouping: false });

export function ProductQuantity({
  isInStock,
  quantity,
  maxQuantity,
  onChange,
}: {
  isInStock: boolean;
  quantity: number;
  maxQuantity: number;
  onChange: (value: number) => void;
}) {
  const labelId = useId();

  return (
    <>
      <span id={labelId} className="storefront-quantity-label">
        {productCopy.quantity}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="storefront-quantity"
      >
        <Button
          variant="quiet"
          aria-label={productCopy.increaseQuantity}
          disabled={!isInStock || quantity >= maxQuantity}
          onClick={() => onChange(quantity + 1)}
        >
          <StorefrontIcon name="plus" className="size-5" />
        </Button>
        <output aria-labelledby={labelId} aria-atomic="true">
          {quantityFormat.format(quantity)}
        </output>
        <Button
          variant="quiet"
          aria-label={productCopy.decreaseQuantity}
          disabled={!isInStock || quantity === 1}
          onClick={() => onChange(quantity - 1)}
        >
          <StorefrontIcon name="minus" className="size-5" />
        </Button>
      </div>
    </>
  );
}
