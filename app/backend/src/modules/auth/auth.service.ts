import { randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  AuthenticationData,
  LogoutData,
  MobileVerificationData,
  OtpDispatchData,
  OtpTiming,
  PasswordResetData,
  RegistrationData,
} from '@petshop/contracts';
import type { Environment } from '../../config/environment.ts';
import type { DatabaseClient } from '../../shared/database/database.ts';
import { DatabaseError } from '../../shared/database/database.error.ts';
import { ApplicationError } from '../../shared/errors/application.error.ts';
import {
  createAuthHasher,
  generateOtp,
  type OtpPurpose,
} from '../../shared/security/auth-hash.ts';
import {
  getPasswordPolicyErrors,
  hashPassword,
  verifyPassword,
} from '../../shared/security/password.ts';
import type { TokenService } from '../../shared/security/tokens.ts';
import type { SmsProvider } from '../../shared/sms/sms-provider.ts';
import { AuthRepository } from './auth.repository.ts';
import { toAuthUser, type OtpRecord, type UserRecord } from './auth.types.ts';
import {
  normalizeIdentifier,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterInput,
  type ResendOtpInput,
  type ResetPasswordInput,
  type VerifyMobileInput,
} from './auth.validation.ts';

const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$MDEyMzQ1Njc4OWFiY2RlZg$UZwb_YlpwDzaj4XHVjcPfvgGElA4IDUqM1boC2EYulI';
const INVALID_CREDENTIALS = new ApplicationError(
  401,
  'INVALID_CREDENTIALS',
  'The identifier or password is invalid.',
);
const INVALID_OTP = new ApplicationError(
  400,
  'INVALID_OTP',
  'The verification code is invalid or expired.',
);

interface SessionResult extends AuthenticationData {
  refreshToken: string;
}

type OtpCheckResult = 'valid' | 'invalid' | 'expired' | 'exhausted' | 'missing';

function hashesMatch(actual: string, expected: string): boolean {
  const first = Buffer.from(actual);
  const second = Buffer.from(expected);
  return first.length === second.length && timingSafeEqual(first, second);
}

export class AuthService {
  private readonly authHasher;
  private readonly config: Environment;
  private readonly repository: AuthRepository;
  private readonly tokenService: TokenService;
  private readonly smsProvider: SmsProvider;
  private readonly generateOtpCode: () => string;

  constructor(
    config: Environment,
    repository: AuthRepository,
    tokenService: TokenService,
    smsProvider: SmsProvider,
    otpSecret: Uint8Array,
    generateOtpCode: () => string = generateOtp,
  ) {
    this.config = config;
    this.repository = repository;
    this.tokenService = tokenService;
    this.smsProvider = smsProvider;
    this.generateOtpCode = generateOtpCode;
    this.authHasher = createAuthHasher(otpSecret);
  }

  async register(
    input: RegisterInput,
    requestId: string,
  ): Promise<RegistrationData> {
    this.enforcePasswordPolicy(input.password, [
      input.mobile,
      input.email,
      input.username,
    ]);
    const conflicts = await this.repository.findConflictingIdentifiers({
      mobile: input.mobile,
      ...(input.email ? { email: input.email } : {}),
      ...(input.username ? { username: input.username } : {}),
    });
    if (conflicts.length > 0) this.throwIdentifierConflict(conflicts);
    const passwordHash = await hashPassword(input.password);
    const code = this.generateOtpCode();
    let user: UserRecord;
    try {
      user = await this.repository.transaction(async (client) => {
        const created = await this.repository.insertUser(client, {
          mobile: input.mobile,
          ...(input.username ? { username: input.username } : {}),
          ...(input.email ? { email: input.email } : {}),
          passwordHash,
        });
        await this.repository.insertOtp(client, {
          userId: created.id,
          purpose: 'mobile_verification',
          codeHash: this.authHasher.hashOtp(
            created.id,
            'mobile_verification',
            code,
          ),
          maxAttempts: this.config.OTP_MAX_ATTEMPTS,
          ttlSeconds: this.config.OTP_TTL_SECONDS,
        });
        await this.repository.addAuditLog(client, {
          actorUserId: created.id,
          action: 'auth.registration.created',
          resourceType: 'user',
          resourceId: created.id,
          requestId,
        });
        return created;
      });
    } catch (error) {
      if (error instanceof DatabaseError && error.kind === 'constraint')
        this.throwIdentifierConflict(['mobile', 'email', 'username']);
      throw error;
    }
    await this.smsProvider.sendOtp({
      mobile: user.mobile,
      code,
      purpose: 'mobile_verification',
    });
    return {
      user: toAuthUser(user),
      verificationRequired: true,
      otp: this.otpTiming(),
    };
  }

  async resendVerification(input: ResendOtpInput): Promise<OtpDispatchData> {
    const user = await this.repository.findUserByMobile(input.mobile);
    if (user && !user.mobileVerifiedAt && user.status === 'active')
      await this.createAndSendOtp(user, 'mobile_verification', true);
    return { accepted: true, otp: this.otpTiming() };
  }

  async verifyMobile(
    input: VerifyMobileInput,
  ): Promise<MobileVerificationData> {
    const user = await this.repository.findUserByMobile(input.mobile);
    if (!user) throw INVALID_OTP;
    if (user.mobileVerifiedAt) return { verified: true };
    const result = await this.checkOtp(
      user,
      'mobile_verification',
      input.code,
      async (client, otp) => {
        await this.repository.consumeOtp(client, otp.id);
        await this.repository.markMobileVerified(client, user.id);
      },
    );
    if (result !== 'valid') throw INVALID_OTP;
    return { verified: true };
  }

  async login(input: LoginInput): Promise<SessionResult> {
    const identifier = normalizeIdentifier(input.identifier);
    const keyHash = this.authHasher.hashRateLimitKey(
      'login-identifier',
      identifier,
    );
    const limit = await this.repository.getRateLimitStatus(
      'login-identifier',
      keyHash,
    );
    if (limit.blocked) throw this.throttledError(limit.retryAfterSeconds);
    const user = await this.repository.findUserByIdentifier(identifier);
    const passwordMatches = await verifyPassword(
      input.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!user || !passwordMatches) {
      const attempt = await this.repository.consumeRateLimit({
        scope: 'login-identifier',
        keyHash,
        blockAt: 5,
        windowSeconds: this.config.LOGIN_ATTEMPT_WINDOW_SECONDS,
        blockSeconds: this.config.LOGIN_LOCK_SECONDS,
      });
      if (!attempt.allowed)
        throw this.throttledError(attempt.retryAfterSeconds);
      throw INVALID_CREDENTIALS;
    }
    await this.repository.resetRateLimit('login-identifier', keyHash);
    if (user.status === 'suspended')
      throw new ApplicationError(
        403,
        'ACCOUNT_SUSPENDED',
        'This account is suspended.',
      );
    if (!user.mobileVerifiedAt)
      throw new ApplicationError(
        403,
        'MOBILE_NOT_VERIFIED',
        'Mobile verification is required.',
      );
    return this.issueSession(user);
  }

  async refresh(rawToken: string | undefined, requestId: string) {
    const parsed = rawToken
      ? this.tokenService.parseRefreshToken(rawToken)
      : null;
    if (!parsed) throw this.invalidSession();
    const next = this.tokenService.createRefreshToken();
    const result = await this.repository.transaction(async (client) => {
      // Serialize rotation with administrator suspension and session issuance.
      await this.repository.lockRefreshTokenOwner(client, parsed.id);
      const current = await this.repository.findRefreshTokenForUpdate(
        client,
        parsed.id,
      );
      if (!current || !hashesMatch(parsed.hash, current.tokenHash))
        return { status: 'invalid' as const };
      if (current.revokedAt || current.replacedByTokenId) {
        await this.repository.revokeTokenFamily(client, current.familyId);
        await this.repository.addAuditLog(client, {
          actorUserId: current.userId,
          action: 'auth.refresh_token.reuse_detected',
          resourceType: 'refresh_token_family',
          resourceId: current.familyId,
          requestId,
        });
        return { status: 'reuse' as const };
      }
      if (current.expiresAt <= new Date())
        return { status: 'invalid' as const };
      const user = await this.repository.findUserById(current.userId, client);
      if (!user || user.status !== 'active' || !user.mobileVerifiedAt)
        return { status: 'invalid' as const };
      await this.repository.insertRefreshToken(client, {
        id: next.id,
        userId: user.id,
        familyId: current.familyId,
        tokenHash: next.hash,
        ttlSeconds: this.config.REFRESH_TOKEN_TTL,
      });
      await this.repository.rotateRefreshToken(client, current.id, next.id);
      return { status: 'valid' as const, user };
    });
    if (result.status !== 'valid') throw this.invalidSession();
    const accessToken = await this.tokenService.createAccessToken({
      userId: result.user.id,
      role: result.user.role,
    });
    return {
      user: toAuthUser(result.user),
      accessToken,
      expiresIn: this.config.ACCESS_TOKEN_TTL,
      refreshToken: next.token,
    } satisfies SessionResult;
  }

  async logout(rawToken: string | undefined): Promise<LogoutData> {
    const parsed = rawToken
      ? this.tokenService.parseRefreshToken(rawToken)
      : null;
    if (parsed)
      await this.repository.revokeRefreshToken(parsed.id, parsed.hash);
    return { loggedOut: true };
  }

  async forgotPassword(
    input: ForgotPasswordInput,
    reportSmsFailure: () => void,
  ): Promise<OtpDispatchData> {
    const user = await this.repository.findUserByMobile(input.mobile);
    if (user?.mobileVerifiedAt && user.status === 'active') {
      try {
        await this.createAndSendOtp(user, 'password_recovery', false);
      } catch (error) {
        if (
          !(error instanceof ApplicationError) ||
          error.code !== 'SMS_PROVIDER_UNAVAILABLE'
        ) {
          throw error;
        }
        // Keep the public response neutral during a delivery outage.
        reportSmsFailure();
      }
    }
    return { accepted: true, otp: this.otpTiming() };
  }

  private otpTiming(): OtpTiming {
    return {
      expiresIn: this.config.OTP_TTL_SECONDS,
      resendAfter: this.config.OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  async resetPassword(
    input: ResetPasswordInput,
    requestId: string,
  ): Promise<PasswordResetData> {
    this.enforcePasswordPolicy(input.password, [input.mobile]);
    const user = await this.repository.findUserByMobile(input.mobile);
    const passwordHash = await hashPassword(input.password);
    if (!user || !user.mobileVerifiedAt || user.status !== 'active')
      throw INVALID_OTP;
    const result = await this.checkOtp(
      user,
      'password_recovery',
      input.code,
      async (client, otp) => {
        await this.repository.consumeOtp(client, otp.id);
        await this.repository.updatePassword(client, user.id, passwordHash);
        await this.repository.revokeUserTokens(client, user.id);
        await this.repository.addAuditLog(client, {
          actorUserId: user.id,
          action: 'auth.password.reset',
          resourceType: 'user',
          resourceId: user.id,
          requestId,
        });
      },
    );
    if (result !== 'valid') throw INVALID_OTP;
    return { reset: true };
  }

  private async issueSession(user: UserRecord): Promise<SessionResult> {
    const refresh = this.tokenService.createRefreshToken();
    const familyId = randomUUID();
    const currentUser = await this.repository.transaction(async (client) => {
      await this.repository.lockUser(client, user.id);
      const current = await this.repository.findUserById(user.id, client);
      if (!current || current.passwordHash !== user.passwordHash)
        throw INVALID_CREDENTIALS;
      if (current.status !== 'active')
        throw new ApplicationError(
          403,
          'ACCOUNT_SUSPENDED',
          'This account is suspended.',
        );
      if (!current.mobileVerifiedAt)
        throw new ApplicationError(
          403,
          'MOBILE_NOT_VERIFIED',
          'Mobile verification is required.',
        );
      await this.repository.insertRefreshToken(client, {
        id: refresh.id,
        userId: current.id,
        familyId,
        tokenHash: refresh.hash,
        ttlSeconds: this.config.REFRESH_TOKEN_TTL,
      });
      return current;
    });
    const accessToken = await this.tokenService.createAccessToken({
      userId: currentUser.id,
      role: currentUser.role,
    });
    return {
      user: toAuthUser(currentUser),
      accessToken,
      expiresIn: this.config.ACCESS_TOKEN_TTL,
      refreshToken: refresh.token,
    };
  }

  private async createAndSendOtp(
    user: UserRecord,
    purpose: OtpPurpose,
    exposeThrottling: boolean,
  ): Promise<void> {
    const code = this.generateOtpCode();
    const result = await this.repository.transaction(async (client) => {
      await this.repository.lockUser(client, user.id);
      const state = await this.repository.getOtpSendState(
        user.id,
        purpose,
        client,
      );
      const cooldownRemaining = state.latestCreatedAt
        ? this.config.OTP_RESEND_COOLDOWN_SECONDS -
          Math.floor((Date.now() - state.latestCreatedAt.getTime()) / 1000)
        : 0;
      if (state.dailyCount >= this.config.OTP_DAILY_SEND_LIMIT)
        return { status: 'daily-limit' as const, retryAfterSeconds: 86400 };
      if (cooldownRemaining > 0)
        return {
          status: 'cooldown' as const,
          retryAfterSeconds: cooldownRemaining,
        };
      await this.repository.invalidateOpenOtps(client, user.id, purpose);
      await this.repository.insertOtp(client, {
        userId: user.id,
        purpose,
        codeHash: this.authHasher.hashOtp(user.id, purpose, code),
        maxAttempts: this.config.OTP_MAX_ATTEMPTS,
        ttlSeconds: this.config.OTP_TTL_SECONDS,
      });
      return { status: 'created' as const, retryAfterSeconds: 0 };
    });
    if (result.status !== 'created') {
      if (exposeThrottling) throw this.throttledError(result.retryAfterSeconds);
      return;
    }
    await this.smsProvider.sendOtp({ mobile: user.mobile, code, purpose });
  }

  private async checkOtp(
    user: UserRecord,
    purpose: OtpPurpose,
    code: string,
    onValid: (client: DatabaseClient, otp: OtpRecord) => Promise<void>,
  ): Promise<OtpCheckResult> {
    return this.repository.transaction(async (client) => {
      const otp = await this.repository.findOpenOtpForUpdate(
        client,
        user.id,
        purpose,
      );
      if (!otp) return 'missing';
      if (otp.expiresAt <= new Date()) {
        await this.repository.consumeOtp(client, otp.id);
        return 'expired';
      }
      if (otp.attemptCount >= otp.maxAttempts) return 'exhausted';
      const actualHash = this.authHasher.hashOtp(user.id, purpose, code);
      if (!hashesMatch(actualHash, otp.codeHash)) {
        await this.repository.recordOtpFailure(client, otp.id);
        return 'invalid';
      }
      await onValid(client, otp);
      return 'valid';
    });
  }

  private enforcePasswordPolicy(
    password: string,
    identifiers: readonly (string | null | undefined)[],
  ): void {
    const errors = getPasswordPolicyErrors(password, identifiers);
    if (errors.length > 0)
      throw new ApplicationError(
        400,
        'PASSWORD_POLICY_VIOLATION',
        'Password does not meet the security requirements.',
        { password: errors },
      );
  }

  private throwIdentifierConflict(
    conflicts: readonly ('mobile' | 'email' | 'username')[],
  ): never {
    throw new ApplicationError(
      409,
      'IDENTIFIER_CONFLICT',
      'One or more account identifiers are already in use.',
      Object.fromEntries(
        conflicts.map((field) => [field, ['This value is already in use.']]),
      ),
    );
  }

  private throttledError(retryAfterSeconds: number): ApplicationError {
    return new ApplicationError(
      429,
      'AUTH_THROTTLED',
      'Too many attempts. Please try again later.',
      { retryAfterSeconds: [String(retryAfterSeconds)] },
    );
  }

  private invalidSession(): ApplicationError {
    return new ApplicationError(
      401,
      'INVALID_SESSION',
      'The session is invalid or expired.',
    );
  }
}
