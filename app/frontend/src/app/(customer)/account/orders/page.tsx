import { orderCopy } from '../../../../content/fa';
import { OrdersPanel } from '../../../../features/commerce/orders-panel';
import { dashboardPage } from '../../../../features/customer/dashboard-feedback';

export const metadata = { title: orderCopy.title };

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const query = await searchParams;
  return <OrdersPanel page={dashboardPage(query.page)} />;
}
