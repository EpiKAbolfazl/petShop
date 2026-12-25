import { adminOperationsCopy } from '../../../../content/fa';
import { AuditLogPanel } from '../../../../features/admin/audit-log-panel';
import { operationsFilters } from '../../../../features/admin/operations-filters';
export const metadata = { title: adminOperationsCopy['audit-logs'] };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <AuditLogPanel
      filters={operationsFilters('audit-logs', await searchParams)}
    />
  );
}
