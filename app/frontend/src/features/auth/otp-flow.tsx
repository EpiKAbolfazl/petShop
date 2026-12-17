'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { OtpTiming } from '@petshop/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { Button, ButtonLink } from '../../components/ui/button';
import { authCopy } from '../../content/fa';
import { authApi, sessionQueryKey } from './auth-api';
import { AuthCard } from './auth-card';
import {
  AuthForm,
  AuthSubmit,
  CodeInput,
  MobileInput,
  NewPasswordFields,
  useAuthAction,
} from './auth-fields';
import {
  authHref,
  authProblem,
  formatCountdown,
  formValue,
  isMobileValid,
  mobileValue,
  normalizeDigits,
  passwordProblems,
  type ReturnPath,
} from './auth-form-data';

type OtpMode = 'verification' | 'recovery';

export interface OtpChallenge {
  mobile: string;
  expiresAt?: number;
  canResendAt?: number;
}

export function otpChallenge(mobile: string, otp: OtpTiming): OtpChallenge {
  const now = Date.now();
  return {
    mobile,
    expiresAt: now + otp.expiresIn * 1000,
    canResendAt: now + otp.resendAfter * 1000,
  };
}

function secondsRemaining(deadline: number | undefined, now: number) {
  return Math.max(0, Math.ceil(((deadline ?? now) - now) / 1000));
}

function useOtpCountdown(initial: OtpChallenge) {
  const [challenge, setChallenge] = useState(initial);
  const [now, setNow] = useState(Date.now);
  const [resendAfter, setResendAfter] = useState(0);
  const resendAt = Math.max(challenge.canResendAt ?? 0, resendAfter);
  const until = Math.max(challenge.expiresAt ?? 0, resendAt);
  const isTicking = until > now;

  useEffect(() => {
    if (!isTicking) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [isTicking]);

  return {
    expiresIn: secondsRemaining(challenge.expiresAt, now),
    canResendIn: secondsRemaining(resendAt, now),
    isExpired: challenge.expiresAt !== undefined && challenge.expiresAt <= now,
    start(otp: OtpTiming) {
      setNow(Date.now());
      setResendAfter(0);
      setChallenge(otpChallenge(challenge.mobile, otp));
    },
    delayResend(seconds: number) {
      const current = Date.now();
      setNow(current);
      setResendAfter(current + seconds * 1000);
    },
  };
}

export function OtpForm({
  challenge,
  mode,
  returnTo,
  onChangeMobile,
}: {
  challenge: OtpChallenge;
  mode: OtpMode;
  returnTo: ReturnPath | undefined;
  onChangeMobile: () => void;
}) {
  const action = useAuthAction();
  const resend = useAuthAction();
  const queryClient = useQueryClient();
  const [isDone, setIsDone] = useState(false);
  const [hasSentCode, setHasSentCode] = useState(
    challenge.expiresAt !== undefined,
  );
  const codeStep = useRef<HTMLDivElement>(null);
  const countdown = useOtpCountdown(challenge);
  const { mobile } = challenge;
  const isRecovery = mode === 'recovery';
  const page = isRecovery ? authCopy.reset : authCopy.verify;
  const isBusy = action.isPending || resend.isPending;
  const resendProblem =
    resend.problem?.retryAfter && countdown.canResendIn === 0
      ? undefined
      : resend.problem;
  const problem = action.problem ?? resendProblem;

  useEffect(() => {
    const target = isDone ? '[role="status"]' : 'input[name="code"]';
    codeStep.current?.querySelector<HTMLElement>(target)?.focus();
  }, [isDone]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy || countdown.isExpired) return;
    resend.setProblem(undefined);
    const form = event.currentTarget;
    const data = new FormData(form);
    const code = normalizeDigits(formValue(data, 'code'));
    const password = formValue(data, 'password');
    const passwordConfirmation = formValue(data, 'passwordConfirmation');
    const fields = isRecovery
      ? passwordProblems(password, passwordConfirmation)
      : {};
    if (!/^\d{6}$/.test(code)) fields.code = authCopy.errors.code;
    if (Object.keys(fields).length) {
      action.setProblem({ fields });
      return;
    }

    void action.run(async () => {
      if (isRecovery) {
        try {
          await authApi.resetPassword({
            mobile,
            code,
            password,
            passwordConfirmation,
          });
        } finally {
          for (const name of ['password', 'passwordConfirmation']) {
            const field = form.elements.namedItem(name);
            if (field instanceof HTMLInputElement) field.value = '';
          }
        }
        // The API revokes sessions belonging to the account that was reset.
        const session =
          queryClient.getQueryData<Awaited<ReturnType<typeof authApi.refresh>>>(
            sessionQueryKey,
          );
        if (session?.user.mobile === mobile) {
          await queryClient.cancelQueries({ queryKey: sessionQueryKey });
          queryClient.setQueryData(sessionQueryKey, null);
        }
      } else {
        await authApi.verifyMobile({ mobile, code });
      }
      setIsDone(true);
    });
  }

  function handleResend() {
    if (isBusy || countdown.canResendIn > 0) return;
    action.setProblem(undefined);
    setHasSentCode(false);
    void resend.run(async () => {
      try {
        const { otp } = await (
          isRecovery ? authApi.forgotPassword : authApi.resendOtp
        )({ mobile });
        countdown.start(otp);
        setHasSentCode(true);
      } catch (error) {
        const { retryAfter } = authProblem(error);
        if (retryAfter) countdown.delayResend(retryAfter);
        throw error;
      }
    });
  }

  return (
    <AuthCard title={page.title}>
      <div ref={codeStep} className="space-y-4">
        {isDone ? (
          <>
            <p
              role="status"
              tabIndex={-1}
              className="rounded-lg bg-surface-muted p-3 text-success"
            >
              {isRecovery ? authCopy.resetComplete : authCopy.verified}
            </p>
            <ButtonLink className="w-full" href={authHref('/login', returnTo)}>
              {authCopy.login.title}
            </ButtonLink>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-1">
              <p>
                {authCopy.mobile}{' '}
                <bdi dir="ltr" className="font-bold">
                  {mobile}
                </bdi>
              </p>
              <Button
                variant="quiet"
                disabled={isBusy}
                onClick={onChangeMobile}
              >
                {authCopy.changeMobile}
              </Button>
            </div>
            {hasSentCode && (
              <p role="status" className="text-sm text-text-secondary">
                {isRecovery ? authCopy.recoverySent : authCopy.codeSent}
              </p>
            )}
            <AuthForm
              isPending={isBusy}
              problem={problem}
              onSubmit={handleSubmit}
            >
              <CodeInput error={problem?.fields?.code} />
              {isRecovery && <NewPasswordFields problem={problem} />}
              {countdown.isExpired ? (
                <p role="status" className="text-sm text-warning">
                  {authCopy.expired}
                </p>
              ) : countdown.expiresIn > 0 ? (
                <p className="text-sm text-text-secondary">
                  {authCopy.expiresIn(formatCountdown(countdown.expiresIn))}
                </p>
              ) : null}
              <AuthSubmit
                disabled={countdown.isExpired}
                isPending={action.isPending}
              >
                {page.submit}
              </AuthSubmit>
            </AuthForm>
            <div className="flex flex-wrap items-center gap-x-3">
              <Button
                variant="secondary"
                disabled={isBusy || countdown.canResendIn > 0}
                onClick={handleResend}
              >
                {resend.isPending ? authCopy.pending : authCopy.resend}
              </Button>
              {countdown.canResendIn > 0 && (
                <p className="text-sm text-text-secondary">
                  {authCopy.resendIn(formatCountdown(countdown.canResendIn))}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </AuthCard>
  );
}

export function MobileChallengeFlow({
  mode,
  returnTo,
}: {
  mode: OtpMode;
  returnTo: ReturnPath | undefined;
}) {
  const action = useAuthAction();
  const [mobile, setMobile] = useState('');
  const [challenge, setChallenge] = useState<OtpChallenge>();
  const isRecovery = mode === 'recovery';
  const page = isRecovery ? authCopy.recover : authCopy.verify;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(
      event.currentTarget,
      (event.nativeEvent as SubmitEvent).submitter,
    );
    const enteredMobile = mobileValue(data);
    if (!isMobileValid(enteredMobile)) {
      action.setProblem({ fields: { mobile: authCopy.errors.mobile } });
      return;
    }
    setMobile(enteredMobile);
    if (data.has('existingCode')) {
      action.setProblem(undefined);
      setChallenge({ mobile: enteredMobile });
      return;
    }

    void action.run(async () => {
      const { otp } = await (
        isRecovery ? authApi.forgotPassword : authApi.resendOtp
      )({
        mobile: enteredMobile,
      });
      setChallenge(otpChallenge(enteredMobile, otp));
    });
  }

  if (challenge) {
    return (
      <OtpForm
        challenge={challenge}
        mode={mode}
        returnTo={returnTo}
        onChangeMobile={() => setChallenge(undefined)}
      />
    );
  }

  return (
    <AuthCard title={page.title} description={page.description}>
      <AuthForm
        isPending={action.isPending}
        problem={action.problem}
        onSubmit={handleSubmit}
      >
        <MobileInput
          error={action.problem?.fields?.mobile}
          defaultValue={mobile}
        />
        <AuthSubmit isPending={action.isPending}>
          {isRecovery ? authCopy.recover.submit : authCopy.sendCode}
        </AuthSubmit>
        {!isRecovery && (
          <Button
            variant="secondary"
            type="submit"
            name="existingCode"
            value="true"
            className="w-full"
          >
            {authCopy.existingCode}
          </Button>
        )}
      </AuthForm>
      <ButtonLink variant="quiet" href={authHref('/login', returnTo)}>
        {authCopy.login.title}
      </ButtonLink>
    </AuthCard>
  );
}
