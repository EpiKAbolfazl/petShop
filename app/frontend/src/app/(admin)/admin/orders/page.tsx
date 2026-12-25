import { adminOperationsCopy } from '../../../../content/fa';
import { OrderAdminPanel } from '../../../../features/admin/order-admin-panel';
import { operationsFilters } from '../../../../features/admin/operations-filters';
export const metadata = { title: adminOperationsCopy['orders'] };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <OrderAdminPanel
      filters={operationsFilters('orders', await searchParams)}
    />
  );
}
