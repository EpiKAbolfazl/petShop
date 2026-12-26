import { cartCopy, checkoutCopy } from '../../content/fa';
import { toman } from './commerce-feedback';

export function AmountSummary({
  subtotalToman,
  deliveryToman,
  discountToman = '0',
  totalToman,
}: {
  subtotalToman: string;
  deliveryToman: string;
  discountToman?: string;
  totalToman: string;
}) {
  return (
    <dl className="space-y-2">
      <Amount label={cartCopy.subtotal} value={subtotalToman} />
      <Amount label={checkoutCopy.delivery} value={deliveryToman} />
      {discountToman !== '0' && (
        <Amount label={checkoutCopy.discount} value={discountToman} />
      )}
      <Amount label={checkoutCopy.total} value={totalToman} isTotal />
    </dl>
  );
}

function Amount({
  label,
  value,
  isTotal = false,
}: {
  label: string;
  value: string;
  isTotal?: boolean;
}) {
  return (
    <div
      className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 ${isTotal ? 'rounded-xl bg-surface-muted px-3 py-2 text-lg font-extrabold' : ''}`}
    >
      <dt>{label}</dt>
      <dd>
        <bdi>{toman(value)}</bdi>
      </dd>
    </div>
  );
}
