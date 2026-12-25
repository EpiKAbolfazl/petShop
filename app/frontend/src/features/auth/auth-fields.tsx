'use client';

import {
  createContext,
  useContext,
  useEffect,
  useId,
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
  type AuthField,
  type AuthProblem,
} from './auth-form-data';

function subscribeToHydration() {
  return () => undefined;
}

const isClientReady = () => true;
const isServerReady = () => false;
const AuthFormId = createContext<string | undefined>(undefined);
const fieldOrder = [
  'identifier',
  'mobile',
  'username',
  'email',
  'code',
  'password',
  'passwordConfirmation',
] satisfies AuthField[];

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
  const formId = useId();
  const summaryId = `${formId}-errors`;
  const fieldErrors = fieldOrder.flatMap((name) => {
    const message = problem?.fields?.[name];
    const label =
      name === 'passwordConfirmation' ? authCopy.confirmation : authCopy[name];
    return message ? [{ id: `${formId}-${name}`, label, message }] : [];
  });
  const isReady = useSyncExternalStore(
    subscribeToHydration,
    isClientReady,
    isServerReady,
  );

  useEffect(() => {
    if (problem && !isPending) {
      form.current
        ?.querySelector<HTMLElement>(
          '[data-auth-error-summary], [aria-invalid="true"], [data-auth-error]',
        )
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
      {fieldErrors.length > 1 && (
        <div
          data-auth-error-summary
          tabIndex={-1}
          role="group"
          aria-labelledby={summaryId}
          className="space-y-1 rounded-lg border border-danger bg-surface-muted p-3 text-danger"
        >
          <h2 id={summaryId} className="font-bold">
            {authCopy.errors.summary}
          </h2>
          <ul className="space-y-1 ps-4">
            {fieldErrors.map(({ id, label, message }) => (
              <li key={id} className="list-disc">
                <a
                  href={`#${id}`}
                  className="underline underline-offset-2"
                  onClick={(event) => {
                    event.preventDefault();
                    event.currentTarget.ownerDocument
                      .getElementById(id)
                      ?.focus();
                  }}
                >
                  <strong>{label}</strong> — {message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <fieldset
        disabled={!isReady || isPending}
        className="m-0 min-w-0 space-y-4 border-0 p-0"
      >
        <AuthFormId.Provider value={formId}>{children}</AuthFormId.Provider>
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

export function AuthInput({
  name,
  ...props
}: Omit<ComponentProps<typeof Input>, 'id' | 'name'> & { name: AuthField }) {
  const formId = useContext(AuthFormId);
  return <Input {...props} name={name} id={formId && `${formId}-${name}`} />;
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
    <AuthInput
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
}: Omit<ComponentProps<typeof AuthInput>, 'type' | 'labelAction'>) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <AuthInput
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
    <AuthInput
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
