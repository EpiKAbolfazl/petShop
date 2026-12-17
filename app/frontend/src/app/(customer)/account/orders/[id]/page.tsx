import { notFound } from 'next/navigation';
import { orderCopy } from '../../../../../content/fa';
import { OrderPanel } from '../../../../../features/commerce/orders-panel';
import { dashboardPage } from '../../../../../features/customer/dashboard-feedback';

export const metadata = { title: orderCopy.details };

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    placed?: string | string[];
    page?: string | string[];
  }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  return (
    <OrderPanel
      key={id}
      orderId={id}
      isNew={query.placed === '1'}
      listPage={dashboardPage(query.page)}
    />
  );
}
