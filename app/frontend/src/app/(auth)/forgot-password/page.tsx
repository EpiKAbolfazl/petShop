import { authCopy } from '../../../content/fa';
import { safeReturnPath } from '../../../features/auth/auth-form-data';
import { MobileChallengeFlow } from '../../../features/auth/otp-flow';

export const metadata = { title: authCopy.recover.title };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  return (
    <MobileChallengeFlow mode="recovery" returnTo={safeReturnPath(returnTo)} />
  );
}
