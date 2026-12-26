'use client';

import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ButtonLink } from '../../components/ui/button';
import { authCopy } from '../../content/fa';
import { authApi, sessionQueryKey } from './auth-api';
import { AuthCard } from './auth-card';
import {
  AuthForm,
  AuthInput,
  AuthSubmit,
  PasswordInput,
  useAuthAction,
} from './auth-fields';
import {
  authHref,
  formValue,
  loginIdentifier,
  type AuthProblem,
  type ReturnPath,
} from './auth-form-data';

export function LoginForm({ returnTo }: { returnTo: ReturnPath | undefined }) {
  const action = useAuthAction();
  const router = useRouter();
  const queryClient = useQueryClient();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const identifier = loginIdentifier(data);
    const password = formValue(data, 'password');
    const fields: NonNullable<AuthProblem['fields']> = {};
    if (identifier.length < 3 || identifier.length > 320)
      fields.identifier = authCopy.errors.identifier;
    if (password.length === 0 || password.length > 128)
      fields.password = authCopy.errors.password;
    if (Object.keys(fields).length) {
      action.setProblem({ fields });
      return;
    }

    void action.run(async () => {
      const field = form.elements.namedItem('password');
      if (field instanceof HTMLInputElement) field.value = '';
      await queryClient.cancelQueries({ queryKey: sessionQueryKey });
      const session = await authApi.login({ identifier, password });
      queryClient.setQueryData(sessionQueryKey, session);
      const destination =
        returnTo ?? (session.user.role === 'admin' ? '/admin' : '/account');
      // The app router can append the reviews fragment twice after login.
      if (destination.endsWith('#reviews'))
        window.location.replace(destination);
      else router.replace(destination);
    });
  }

  return (
    <AuthCard
      title={authCopy.login.title}
      description={authCopy.login.description}
    >
      <AuthForm
        isPending={action.isPending}
        problem={action.problem}
        onSubmit={handleSubmit}
      >
        <AuthInput
          label={authCopy.identifier}
          name="identifier"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          dir="auto"
          error={action.problem?.fields?.identifier}
        />
        <PasswordInput
          label={authCopy.password}
          name="password"
          autoComplete="current-password"
          error={action.problem?.fields?.password}
        />
        <AuthSubmit isPending={action.isPending}>
          {authCopy.login.submit}
        </AuthSubmit>
      </AuthForm>
      <div className="flex flex-wrap items-center gap-2 border-t border-border-muted pt-3">
        <ButtonLink
          variant="secondary"
          href={authHref('/register', returnTo)}
          className="grow text-sm sm:grow-0"
        >
          {authCopy.register.title}
        </ButtonLink>
        <ButtonLink
          variant="quiet"
          className="grow text-sm underline underline-offset-4 sm:grow-0"
          href={authHref('/forgot-password', returnTo)}
        >
          {authCopy.forgotPassword}
        </ButtonLink>
        {action.problem?.code === 'MOBILE_NOT_VERIFIED' && (
          <ButtonLink
            variant="secondary"
            href={authHref('/verify-mobile', returnTo)}
          >
            {authCopy.continueVerification}
          </ButtonLink>
        )}
      </div>
    </AuthCard>
  );
}
