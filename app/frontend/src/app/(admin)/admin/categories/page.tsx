import { adminOperationsCopy } from '../../../../content/fa';
import { CategoryPanel } from '../../../../features/admin/category-panel';
import { operationsFilters } from '../../../../features/admin/operations-filters';
export const metadata = { title: adminOperationsCopy['categories'] };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <CategoryPanel
      filters={operationsFilters('categories', await searchParams)}
    />
  );
}
