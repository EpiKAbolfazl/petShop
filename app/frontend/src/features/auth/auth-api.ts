import type {
  AuthenticationData,
  ForgotPasswordRequest,
  LoginRequest,
  LogoutData,
  MobileVerificationData,
  OtpDispatchData,
  PasswordResetData,
  RegistrationData,
  RegistrationRequest,
  ResendOtpRequest,
  ResetPasswordRequest,
  VerifyMobileRequest,
} from '@petshop/contracts';
import { ApiError, apiRequest } from '../../lib/api/client';

async function postAuth<TData, TBody = never>(
  action: string,
  body?: TBody,
): Promise<TData> {
  const { data } = await apiRequest<TData, TBody>(`/auth/${action}`, {
    method: 'POST',
    cache: 'no-store',
    ...(body === undefined ? {} : { body }),
  });
  return data;
}

// The API treats concurrent uses of the same refresh token as token reuse.
async function withSessionLock<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? navigator.locks.request('petshop-auth-cookie', action)
    : action();
}

export const sessionQueryKey = ['auth', 'session'] as const;

export const authApi = {
  register: (body: RegistrationRequest) =>
    postAuth<RegistrationData, RegistrationRequest>('register', body),
  verifyMobile: (body: VerifyMobileRequest) =>
    postAuth<MobileVerificationData, VerifyMobileRequest>(
      'verify-mobile',
      body,
    ),
  resendOtp: (body: ResendOtpRequest) =>
    postAuth<OtpDispatchData, ResendOtpRequest>('resend-otp', body),
  login: (body: LoginRequest) =>
    withSessionLock(() =>
      postAuth<AuthenticationData, LoginRequest>('login', body),
    ),
  refresh: () =>
    withSessionLock(async () => {
      try {
        return await postAuth<AuthenticationData>('refresh');
      } catch (error) {
        if (error instanceof ApiError && error.code === 'INVALID_SESSION')
          return null;
        throw error;
      }
    }),
  logout: () => withSessionLock(() => postAuth<LogoutData>('logout')),
  forgotPassword: (body: ForgotPasswordRequest) =>
    postAuth<OtpDispatchData, ForgotPasswordRequest>('forgot-password', body),
  resetPassword: (body: ResetPasswordRequest) =>
    withSessionLock(() =>
      postAuth<PasswordResetData, ResetPasswordRequest>('reset-password', body),
    ),
};
