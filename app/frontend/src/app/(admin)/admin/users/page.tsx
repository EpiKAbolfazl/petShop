import { adminOperationsCopy } from '../../../../content/fa';
import { CustomerAdminPanel } from '../../../../features/admin/customer-admin-panel';
import { operationsFilters } from '../../../../features/admin/operations-filters';
export const metadata = { title: adminOperationsCopy['users'] };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <CustomerAdminPanel
      filters={operationsFilters('users', await searchParams)}
    />
  );
}
