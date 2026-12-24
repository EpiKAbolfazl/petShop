import { adminProductCopy } from '../../../../content/fa';
import { AdminProductPanel } from '../../../../features/admin/admin-product-panel';
import { adminProductFilters } from '../../../../features/admin/product-filters';

export const metadata = { title: adminProductCopy.title };

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <AdminProductPanel filters={adminProductFilters(await searchParams)} />
  );
}
