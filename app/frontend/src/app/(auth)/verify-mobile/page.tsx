import { authCopy } from '../../../content/fa';
import { safeReturnPath } from '../../../features/auth/auth-form-data';
import { MobileChallengeFlow } from '../../../features/auth/otp-flow';

export const metadata = { title: authCopy.verify.title };

export default async function VerifyMobilePage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  return (
    <MobileChallengeFlow
      mode="verification"
      returnTo={safeReturnPath(returnTo)}
    />
  );
}
