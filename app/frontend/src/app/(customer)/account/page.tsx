import { authCopy } from '../../../content/fa';
import { ProfilePanel } from '../../../features/customer/profile-panel';

export const metadata = { title: authCopy.account.title };

export default function CustomerPage() {
  return <ProfilePanel />;
}
