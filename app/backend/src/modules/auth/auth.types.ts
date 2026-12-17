import type { AuthUser, UserRole } from '@petshop/contracts';
import type { OtpPurpose } from '../../shared/security/auth-hash.ts';

export type UserStatus = 'active' | 'suspended' | 'deleted';

export interface UserRecord {
  id: string;
  username: string | null;
  email: string | null;
  mobile: string;
  passwordHash: string;
  role: UserRole;
  mobileVerifiedAt: Date | null;
  status: UserStatus;
}

export interface OtpRecord {
  id: string;
  userId: string;
  purpose: OtpPurpose;
  codeHash: string;
  attemptCount: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  replacedByTokenId: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
}

export function toAuthUser(user: UserRecord): AuthUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    isMobileVerified: user.mobileVerifiedAt !== null,
  };
}
