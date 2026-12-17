import { customerCopy } from '../../../../content/fa';
import { AddressesPanel } from '../../../../features/customer/addresses-panel';
import { dashboardPage } from '../../../../features/customer/dashboard-feedback';

export const metadata = { title: customerCopy.addresses.title };

export default async function AddressesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { page } = await searchParams;
  return <AddressesPanel page={dashboardPage(page)} />;
}
