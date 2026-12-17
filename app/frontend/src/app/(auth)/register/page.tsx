import { authCopy } from '../../../content/fa';
import { safeReturnPath } from '../../../features/auth/auth-form-data';
import { RegistrationForm } from '../../../features/auth/registration-form';

export const metadata = { title: authCopy.register.title };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  return <RegistrationForm returnTo={safeReturnPath(returnTo)} />;
}
