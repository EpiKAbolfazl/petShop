'use client';

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { authCopy } from '../../content/fa';
import {
  authProblem,
  normalizeDigits,
  type AuthProblem,
} from './auth-form-data';

function subscribeToHydration() {
  return () => undefined;
}

const isClientReady = () => true;
const isServerReady = () => false;

export function useAuthAction() {
  const running = useRef(false);
  const [isPending, setIsPending] = useState(false);
  const [problem, setProblem] = useState<AuthProblem>();

  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setIsPending(true);
    setProblem(undefined);
    try {
      await action();
    } catch (error) {
      setProblem(authProblem(error));
    } finally {
      running.current = false;
      setIsPending(false);
    }
  }

  return { isPending, problem, setProblem, run };
}

export function AuthForm({
  children,
  problem,
  isPending,
  ...props
}: ComponentProps<'form'> & {
  problem?: AuthProblem | undefined;
  isPending: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const isReady = useSyncExternalStore(
    subscribeToHydration,
    isClientReady,
    isServerReady,
  );

  useEffect(() => {
    if (problem && !isPending) {
      form.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"], [data-auth-error]')
        ?.focus();
    }
  }, [isPending, problem]);

  return (
    <form
      {...props}
      ref={form}
      method="post"
      noValidate
      aria-busy={isPending}
      className="space-y-4"
    >
      <fieldset
        disabled={!isReady || isPending}
        className="m-0 min-w-0 space-y-4 border-0 p-0"
      >
        {children}
      </fieldset>
      {problem?.message && (
        <p
          data-auth-error
          tabIndex={-1}
          role="alert"
          className="rounded-lg bg-surface-muted p-3 text-danger"
        >
          {problem.message}
        </p>
      )}
    </form>
  );
}

export function AuthSubmit({
  isPending,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, 'type' | 'variant'> & {
  isPending: boolean;
}) {
  return (
    <Button {...props} type="submit" className="w-full">
      {isPending ? authCopy.pending : children}
    </Button>
  );
}

export function MobileInput({
  error,
  defaultValue,
}: {
  error?: string | undefined;
  defaultValue?: string;
}) {
  return (
    <Input
      required
      name="mobile"
      type="tel"
      dir="ltr"
      inputMode="tel"
      autoComplete="tel"
      className="text-right"
      label={authCopy.mobile}
      hint={authCopy.mobileHint}
      defaultValue={defaultValue}
      error={error}
    />
  );
}

export function PasswordInput({
  label,
  ...props
}: Omit<ComponentProps<typeof Input>, 'type' | 'labelAction'>) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <Input
      {...props}
      required
      dir="ltr"
      label={label}
      type={isVisible ? 'text' : 'password'}
      labelAction={
        <Button
          variant="quiet"
          className="text-sm"
          aria-label={
            isVisible ? authCopy.hideField(label) : authCopy.showField(label)
          }
          onClick={() => setIsVisible(!isVisible)}
        >
          {isVisible ? authCopy.hide : authCopy.show}
        </Button>
      }
    />
  );
}

export function NewPasswordFields({
  problem,
}: {
  problem?: AuthProblem | undefined;
}) {
  return (
    <>
      <PasswordInput
        name="password"
        label={authCopy.newPassword}
        autoComplete="new-password"
        hint={authCopy.passwordHint}
        error={problem?.fields?.password}
      />
      <PasswordInput
        name="passwordConfirmation"
        label={authCopy.confirmation}
        autoComplete="new-password"
        error={problem?.fields?.passwordConfirmation}
      />
    </>
  );
}

export function CodeInput({ error }: { error?: string | undefined }) {
  return (
    <Input
      required
      name="code"
      label={authCopy.code}
      hint={authCopy.codeHint}
      error={error}
      autoComplete="one-time-code"
      inputMode="numeric"
      dir="ltr"
      className="text-center tracking-widest"
      onChange={(event) => {
        const input = event.currentTarget;
        input.value = normalizeDigits(input.value).replace(/[\s-]/g, '');
      }}
    />
  );
}
