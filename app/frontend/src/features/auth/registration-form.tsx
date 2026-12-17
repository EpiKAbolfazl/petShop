'use client';

import { useState, type FormEvent } from 'react';
import { ButtonLink } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { authCopy } from '../../content/fa';
import { authApi } from './auth-api';
import { AuthCard } from './auth-card';
import {
  AuthForm,
  AuthSubmit,
  MobileInput,
  NewPasswordFields,
  useAuthAction,
} from './auth-fields';
import {
  authHref,
  formValue,
  isMobileValid,
  mobileValue,
  passwordProblems,
  type ReturnPath,
} from './auth-form-data';
import { OtpForm, otpChallenge, type OtpChallenge } from './otp-flow';

export function RegistrationForm({
  returnTo,
}: {
  returnTo: ReturnPath | undefined;
}) {
  const action = useAuthAction();
  const [challenge, setChallenge] = useState<OtpChallenge>();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const mobile = mobileValue(data);
    const username = formValue(data, 'username').trim();
    const email = formValue(data, 'email').trim();
    const password = formValue(data, 'password');
    const passwordConfirmation = formValue(data, 'passwordConfirmation');
    const fields = passwordProblems(password, passwordConfirmation);
    if (!isMobileValid(mobile)) fields.mobile = authCopy.errors.mobile;
    if (username && !/^[A-Za-z0-9_.-]{3,64}$/.test(username)) {
      fields.username = authCopy.errors.username;
    }
    const emailField = form.elements.namedItem('email');
    if (
      email &&
      emailField instanceof HTMLInputElement &&
      (emailField.validity.typeMismatch || email.length > 320)
    ) {
      fields.email = authCopy.errors.email;
    }
    if (Object.keys(fields).length) {
      action.setProblem({ fields });
      return;
    }

    void action.run(async () => {
      for (const name of ['password', 'passwordConfirmation']) {
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLInputElement) field.value = '';
      }
      const result = await authApi.register({
        mobile,
        ...(username ? { username } : {}),
        ...(email ? { email } : {}),
        password,
        passwordConfirmation,
      });
      setChallenge(otpChallenge(result.user.mobile, result.otp));
    });
  }

  if (challenge) {
    return (
      <OtpForm
        challenge={challenge}
        mode="verification"
        returnTo={returnTo}
        onChangeMobile={() => setChallenge(undefined)}
      />
    );
  }

  return (
    <AuthCard
      title={authCopy.register.title}
      description={authCopy.register.description}
    >
      <AuthForm
        isPending={action.isPending}
        problem={action.problem}
        onSubmit={handleSubmit}
      >
        <MobileInput error={action.problem?.fields?.mobile} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={authCopy.username}
            name="username"
            dir="ltr"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            error={action.problem?.fields?.username}
          />
          <Input
            label={authCopy.email}
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            error={action.problem?.fields?.email}
          />
        </div>
        <NewPasswordFields problem={action.problem} />
        <AuthSubmit isPending={action.isPending}>
          {authCopy.register.submit}
        </AuthSubmit>
      </AuthForm>
      <div className="flex flex-wrap gap-1 border-t border-border-muted pt-3">
        <ButtonLink variant="quiet" href={authHref('/login', returnTo)}>
          {authCopy.login.title}
        </ButtonLink>
        <ButtonLink variant="quiet" href={authHref('/verify-mobile', returnTo)}>
          {authCopy.continueVerification}
        </ButtonLink>
      </div>
    </AuthCard>
  );
}
