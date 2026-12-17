import type { OrderDetails } from '@petshop/contracts';

export function DeliveryAddress({
  address,
}: {
  address: OrderDetails['address'];
}) {
  return (
    <div className="space-y-1 text-sm text-text-secondary wrap-anywhere">
      <p className="font-semibold text-text-primary">
        <bdi>{address.recipientName}</bdi>
      </p>
      <p>
        <bdi>{address.province}</bdi>، <bdi>{address.city}</bdi>،{' '}
        <bdi>{address.postalAddress}</bdi>
      </p>
      <p className="flex flex-wrap gap-x-3">
        <bdi dir="ltr">{address.postalCode}</bdi>
        <bdi dir="ltr">{address.mobile}</bdi>
      </p>
    </div>
  );
}
