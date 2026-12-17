import { authCopy } from '../../../content/fa';
import { ProtectedAccount } from '../../../features/auth/protected-account';

export const metadata = {
  title: authCopy.account.admin,
  robots: { index: false },
};

export default function AdminPage() {
  return <ProtectedAccount path="/admin" />;
}
