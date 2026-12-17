import { authCopy } from '../../../content/fa';
import { safeReturnPath } from '../../../features/auth/auth-form-data';
import { LoginForm } from '../../../features/auth/login-form';

export const metadata = { title: authCopy.login.title };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  return <LoginForm returnTo={safeReturnPath(returnTo)} />;
}
