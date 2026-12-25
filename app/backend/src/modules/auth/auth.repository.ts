import type { Pool } from 'pg';
import type { UserRole } from '@petshop/contracts';
import {
  queryDatabase,
  type DatabaseClient,
  withTransaction,
} from '../../shared/database/database.ts';
import type { OtpPurpose } from '../../shared/security/auth-hash.ts';
import type {
  OtpRecord,
  RefreshTokenRecord,
  UserRecord,
} from './auth.types.ts';

interface UserRow {
  id: string;
  username: string | null;
  email: string | null;
  mobile: string;
  password_hash: string;
  role: UserRole;
  mobile_verified_at: Date | null;
  status: 'active' | 'suspended' | 'deleted';
}

interface OtpRow {
  id: string;
  user_id: string;
  purpose: OtpPurpose;
  code_hash: string;
  attempt_count: number;
  max_attempts: number;
  expires_at: Date;
  consumed_at: Date | null;
  created_at: Date;
}

interface RefreshTokenRow {
  id: string;
  user_id: string;
  family_id: string;
  token_hash: string;
  replaced_by_token_id: string | null;
  expires_at: Date;
  revoked_at: Date | null;
}

function mapUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    mobile: row.mobile,
    passwordHash: row.password_hash,
    role: row.role,
    mobileVerifiedAt: row.mobile_verified_at,
    status: row.status,
  };
}

function mapOtp(row: OtpRow): OtpRecord {
  return {
    id: row.id,
    userId: row.user_id,
    purpose: row.purpose,
    codeHash: row.code_hash,
    attemptCount: row.attempt_count,
    maxAttempts: row.max_attempts,
    expiresAt: row.expires_at,
    consumedAt: row.consumed_at,
    createdAt: row.created_at,
  };
}

function mapRefreshToken(row: RefreshTokenRow): RefreshTokenRecord {
  return {
    id: row.id,
    userId: row.user_id,
    familyId: row.family_id,
    tokenHash: row.token_hash,
    replacedByTokenId: row.replaced_by_token_id,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

export class AuthRepository {
  private readonly pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  transaction<Result>(operation: (client: DatabaseClient) => Promise<Result>) {
    return withTransaction(this.pool, operation);
  }

  async findUserByMobile(
    mobile: string,
    client: DatabaseClient = this.pool,
  ): Promise<UserRecord | null> {
    const result = await queryDatabase<UserRow>(
      client,
      `SELECT id, username, email, mobile, password_hash, role,
              mobile_verified_at, status
       FROM users WHERE mobile = $1 AND status <> 'deleted'`,
      [mobile],
    );
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  }

  async findUserById(
    id: string,
    client: DatabaseClient = this.pool,
  ): Promise<UserRecord | null> {
    const result = await queryDatabase<UserRow>(
      client,
      `SELECT id, username, email, mobile, password_hash, role,
              mobile_verified_at, status
       FROM users WHERE id = $1 AND status <> 'deleted'`,
      [id],
    );
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  }

  async findUserByIdentifier(identifier: string): Promise<UserRecord | null> {
    const result = await queryDatabase<UserRow>(
      this.pool,
      `SELECT id, username, email, mobile, password_hash, role,
              mobile_verified_at, status
       FROM users
       WHERE status <> 'deleted'
         AND (mobile = $1 OR lower(email) = $1 OR lower(username) = $1)
       LIMIT 1`,
      [identifier],
    );
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  }

  async findConflictingIdentifiers(input: {
    mobile: string;
    email?: string;
    username?: string;
  }): Promise<Array<'mobile' | 'email' | 'username'>> {
    const result = await queryDatabase<{
      has_mobile: boolean;
      has_email: boolean;
      has_username: boolean;
    }>(
      this.pool,
      `SELECT
         EXISTS (SELECT 1 FROM users WHERE mobile = $1) AS has_mobile,
         EXISTS (SELECT 1 FROM users WHERE $2::text IS NOT NULL AND lower(email) = lower($2)) AS has_email,
         EXISTS (SELECT 1 FROM users WHERE $3::text IS NOT NULL AND lower(username) = lower($3)) AS has_username`,
      [input.mobile, input.email ?? null, input.username ?? null],
    );
    const row = result.rows[0]!;
    return [
      ...(row.has_mobile ? (['mobile'] as const) : []),
      ...(row.has_email ? (['email'] as const) : []),
      ...(row.has_username ? (['username'] as const) : []),
    ];
  }

  async insertUser(
    client: DatabaseClient,
    input: {
      mobile: string;
      username?: string;
      email?: string;
      passwordHash: string;
    },
  ): Promise<UserRecord> {
    const result = await queryDatabase<UserRow>(
      client,
      `INSERT INTO users (mobile, username, email, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email, mobile, password_hash, role,
                 mobile_verified_at, status`,
      [
        input.mobile,
        input.username ?? null,
        input.email ?? null,
        input.passwordHash,
      ],
    );
    return mapUser(result.rows[0]!);
  }

  async invalidateOpenOtps(
    client: DatabaseClient,
    userId: string,
    purpose: OtpPurpose,
  ): Promise<void> {
    await queryDatabase(
      client,
      `UPDATE otp_codes SET consumed_at = now()
       WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL`,
      [userId, purpose],
    );
  }

  async insertOtp(
    client: DatabaseClient,
    input: {
      userId: string;
      purpose: OtpPurpose;
      codeHash: string;
      maxAttempts: number;
      ttlSeconds: number;
    },
  ): Promise<OtpRecord> {
    const result = await queryDatabase<OtpRow>(
      client,
      `INSERT INTO otp_codes (
         user_id, purpose, code_hash, max_attempts, expires_at
       ) VALUES ($1, $2, $3, $4, now() + ($5 * interval '1 second'))
       RETURNING id, user_id, purpose, code_hash, attempt_count,
                 max_attempts, expires_at, consumed_at, created_at`,
      [
        input.userId,
        input.purpose,
        input.codeHash,
        input.maxAttempts,
        input.ttlSeconds,
      ],
    );
    return mapOtp(result.rows[0]!);
  }

  async getOtpSendState(
    userId: string,
    purpose: OtpPurpose,
    client: DatabaseClient = this.pool,
  ): Promise<{ dailyCount: number; latestCreatedAt: Date | null }> {
    const result = await queryDatabase<{
      daily_count: number;
      latest_created_at: Date | null;
    }>(
      client,
      `SELECT count(*)::int AS daily_count, max(created_at) AS latest_created_at
       FROM otp_codes
       WHERE user_id = $1 AND purpose = $2
         AND created_at >= now() - interval '24 hours'`,
      [userId, purpose],
    );
    return {
      dailyCount: result.rows[0]?.daily_count ?? 0,
      latestCreatedAt: result.rows[0]?.latest_created_at ?? null,
    };
  }

  async lockUser(client: DatabaseClient, userId: string): Promise<void> {
    await queryDatabase(
      client,
      'SELECT id FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );
  }

  async findOpenOtpForUpdate(
    client: DatabaseClient,
    userId: string,
    purpose: OtpPurpose,
  ): Promise<OtpRecord | null> {
    const result = await queryDatabase<OtpRow>(
      client,
      `SELECT id, user_id, purpose, code_hash, attempt_count,
              max_attempts, expires_at, consumed_at, created_at
       FROM otp_codes
       WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [userId, purpose],
    );
    return result.rows[0] ? mapOtp(result.rows[0]) : null;
  }

  async recordOtpFailure(client: DatabaseClient, otpId: string): Promise<void> {
    await queryDatabase(
      client,
      `UPDATE otp_codes
       SET attempt_count = LEAST(attempt_count + 1, max_attempts)
       WHERE id = $1`,
      [otpId],
    );
  }

  async consumeOtp(client: DatabaseClient, otpId: string): Promise<void> {
    await queryDatabase(
      client,
      'UPDATE otp_codes SET consumed_at = now() WHERE id = $1',
      [otpId],
    );
  }

  async markMobileVerified(
    client: DatabaseClient,
    userId: string,
  ): Promise<void> {
    await queryDatabase(
      client,
      `UPDATE users SET mobile_verified_at = COALESCE(mobile_verified_at, now())
       WHERE id = $1`,
      [userId],
    );
  }

  async updatePassword(
    client: DatabaseClient,
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await queryDatabase(
      client,
      'UPDATE users SET password_hash = $2 WHERE id = $1',
      [userId, passwordHash],
    );
  }

  async insertRefreshToken(
    client: DatabaseClient,
    input: {
      id: string;
      userId: string;
      familyId: string;
      tokenHash: string;
      ttlSeconds: number;
    },
  ): Promise<void> {
    await queryDatabase(
      client,
      `INSERT INTO refresh_tokens (
         id, user_id, family_id, token_hash, expires_at
       ) VALUES ($1, $2, $3, $4, now() + ($5 * interval '1 second'))`,
      [
        input.id,
        input.userId,
        input.familyId,
        input.tokenHash,
        input.ttlSeconds,
      ],
    );
  }

  async lockRefreshTokenOwner(
    client: DatabaseClient,
    id: string,
  ): Promise<void> {
    await queryDatabase(
      client,
      `SELECT u.id FROM users u JOIN refresh_tokens t ON t.user_id = u.id WHERE t.id = $1 FOR UPDATE OF u`,
      [id],
    );
  }

  async findRefreshTokenForUpdate(
    client: DatabaseClient,
    id: string,
  ): Promise<RefreshTokenRecord | null> {
    const result = await queryDatabase<RefreshTokenRow>(
      client,
      `SELECT id, user_id, family_id, token_hash, replaced_by_token_id,
              expires_at, revoked_at
       FROM refresh_tokens WHERE id = $1 FOR UPDATE`,
      [id],
    );
    return result.rows[0] ? mapRefreshToken(result.rows[0]) : null;
  }

  async rotateRefreshToken(
    client: DatabaseClient,
    oldId: string,
    newId: string,
  ): Promise<void> {
    await queryDatabase(
      client,
      `UPDATE refresh_tokens
       SET revoked_at = now(), last_used_at = now(), replaced_by_token_id = $2
       WHERE id = $1`,
      [oldId, newId],
    );
  }

  async revokeRefreshToken(id: string, tokenHash: string): Promise<void> {
    await queryDatabase(
      this.pool,
      `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, now())
       WHERE id = $1 AND token_hash = $2`,
      [id, tokenHash],
    );
  }

  async revokeTokenFamily(
    client: DatabaseClient,
    familyId: string,
  ): Promise<void> {
    await queryDatabase(
      client,
      `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, now())
       WHERE family_id = $1`,
      [familyId],
    );
  }

  async revokeUserTokens(
    client: DatabaseClient,
    userId: string,
  ): Promise<void> {
    await queryDatabase(
      client,
      `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, now())
       WHERE user_id = $1`,
      [userId],
    );
  }

  async addAuditLog(
    client: DatabaseClient,
    input: {
      actorUserId: string | null;
      action: string;
      resourceType: string;
      resourceId: string | null;
      requestId: string | null;
    },
  ): Promise<void> {
    await queryDatabase(
      client,
      `INSERT INTO audit_logs (
         actor_user_id, action, resource_type, resource_id, request_id
       ) VALUES ($1, $2, $3, $4, $5)`,
      [
        input.actorUserId,
        input.action,
        input.resourceType,
        input.resourceId,
        input.requestId,
      ],
    );
  }

  async consumeRateLimit(input: {
    scope: string;
    keyHash: string;
    blockAt: number;
    windowSeconds: number;
    blockSeconds: number;
  }): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    return this.transaction(async (client) => {
      const result = await queryDatabase<{
        attempt_count: number;
        window_started_at: Date;
        blocked_until: Date | null;
        database_now: Date;
      }>(
        client,
        `SELECT attempt_count, window_started_at, blocked_until, now() AS database_now
         FROM auth_rate_limits WHERE scope = $1 AND key_hash = $2
         FOR UPDATE`,
        [input.scope, input.keyHash],
      );
      const row = result.rows[0];
      const now = row?.database_now ?? new Date();
      if (row?.blocked_until && row.blocked_until > now) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(
            1,
            Math.ceil((row.blocked_until.getTime() - now.getTime()) / 1000),
          ),
        };
      }
      const windowExpired =
        !row ||
        now.getTime() - row.window_started_at.getTime() >=
          input.windowSeconds * 1000;
      const attemptCount = windowExpired ? 1 : row.attempt_count + 1;
      const shouldBlock = attemptCount >= input.blockAt;
      const blockedUntil = shouldBlock
        ? new Date(now.getTime() + input.blockSeconds * 1000)
        : null;
      await queryDatabase(
        client,
        `INSERT INTO auth_rate_limits (
           scope, key_hash, attempt_count, window_started_at,
           blocked_until, updated_at
         ) VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (scope, key_hash) DO UPDATE SET
           attempt_count = EXCLUDED.attempt_count,
           window_started_at = EXCLUDED.window_started_at,
           blocked_until = EXCLUDED.blocked_until,
           updated_at = now()`,
        [
          input.scope,
          input.keyHash,
          attemptCount,
          windowExpired ? now : row!.window_started_at,
          blockedUntil,
        ],
      );
      return {
        allowed: !shouldBlock,
        retryAfterSeconds: shouldBlock ? input.blockSeconds : 0,
      };
    });
  }

  async resetRateLimit(scope: string, keyHash: string): Promise<void> {
    await queryDatabase(
      this.pool,
      'DELETE FROM auth_rate_limits WHERE scope = $1 AND key_hash = $2',
      [scope, keyHash],
    );
  }

  async getRateLimitStatus(
    scope: string,
    keyHash: string,
  ): Promise<{ blocked: boolean; retryAfterSeconds: number }> {
    const result = await queryDatabase<{
      blocked_until: Date | null;
      database_now: Date;
    }>(
      this.pool,
      `SELECT blocked_until, now() AS database_now
       FROM auth_rate_limits WHERE scope = $1 AND key_hash = $2`,
      [scope, keyHash],
    );
    const row = result.rows[0];
    if (!row?.blocked_until || row.blocked_until <= row.database_now)
      return { blocked: false, retryAfterSeconds: 0 };
    return {
      blocked: true,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil(
          (row.blocked_until.getTime() - row.database_now.getTime()) / 1000,
        ),
      ),
    };
  }
}
