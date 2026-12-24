import { adminCopy } from '../../../content/fa';
import { AdminOverviewPanel } from '../../../features/admin/admin-overview';

export const metadata = { title: adminCopy.title };

export default function AdminPage() {
  return <AdminOverviewPanel />;
}
