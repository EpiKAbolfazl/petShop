import { notFound } from 'next/navigation';
import { adminOperationsCopy } from '../../../../../content/fa';
import { AdminOrderDetailsPanel } from '../../../../../features/admin/order-admin-panel';
import { operationsFilters } from '../../../../../features/admin/operations-filters';
export const metadata = { title: adminOperationsCopy.orderDetails };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  return (
    <AdminOrderDetailsPanel
      id={id}
      filters={operationsFilters('orders', await searchParams)}
    />
  );
}
