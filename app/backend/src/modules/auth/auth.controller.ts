import type { CookieOptions, Request, Response } from 'express';
import { sendSuccess } from '../../shared/http/response.ts';
import type { Logger } from '../../shared/logging/logger.ts';
import type { AuthService } from './auth.service.ts';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendOtpInput,
  ResetPasswordInput,
  VerifyMobileInput,
} from './auth.validation.ts';

const REFRESH_COOKIE = 'petshop_refresh';

export class AuthController {
  private readonly service: AuthService;
  private readonly cookieOptions: CookieOptions;
  private readonly logger: Logger;

  constructor(
    service: AuthService,
    cookieOptions: CookieOptions,
    logger: Logger,
  ) {
    this.service = service;
    this.cookieOptions = cookieOptions;
    this.logger = logger;
  }

  register = async (_request: Request, response: Response) => {
    const data = await this.service.register(
      response.locals.validated.body as RegisterInput,
      String(response.locals.requestId),
    );
    sendSuccess(response, data, 201);
  };

  verifyMobile = async (_request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.verifyMobile(
        response.locals.validated.body as VerifyMobileInput,
      ),
    );
  };

  resendOtp = async (_request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.resendVerification(
        response.locals.validated.body as ResendOtpInput,
      ),
      202,
    );
  };

  login = async (_request: Request, response: Response) => {
    const session = await this.service.login(
      response.locals.validated.body as LoginInput,
    );
    this.setRefreshCookie(response, session.refreshToken);
    sendSuccess(response, {
      user: session.user,
      accessToken: session.accessToken,
      expiresIn: session.expiresIn,
    });
  };

  refresh = async (request: Request, response: Response) => {
    const session = await this.service.refresh(
      this.readRefreshCookie(request),
      String(response.locals.requestId),
    );
    this.setRefreshCookie(response, session.refreshToken);
    sendSuccess(response, {
      user: session.user,
      accessToken: session.accessToken,
      expiresIn: session.expiresIn,
    });
  };

  logout = async (request: Request, response: Response) => {
    const data = await this.service.logout(this.readRefreshCookie(request));
    response.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      secure: this.cookieOptions.secure,
      sameSite: this.cookieOptions.sameSite,
      path: this.cookieOptions.path,
    });
    sendSuccess(response, data);
  };

  forgotPassword = async (_request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.forgotPassword(
        response.locals.validated.body as ForgotPasswordInput,
        () =>
          this.logger.warn(
            { requestId: String(response.locals.requestId) },
            'Password recovery SMS delivery failed',
          ),
      ),
      202,
    );
  };

  resetPassword = async (_request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.resetPassword(
        response.locals.validated.body as ResetPasswordInput,
        String(response.locals.requestId),
      ),
    );
  };

  private setRefreshCookie(response: Response, token: string): void {
    response.cookie(REFRESH_COOKIE, token, this.cookieOptions);
  }

  private readRefreshCookie(request: Request): string | undefined {
    const value = request.signedCookies?.[REFRESH_COOKIE] as unknown;
    return typeof value === 'string' ? value : undefined;
  }
}
