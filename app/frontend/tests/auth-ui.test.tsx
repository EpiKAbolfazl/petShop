// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { authCopy } from '../src/content/fa';
import {
  AuthForm,
  AuthInput,
  CodeInput,
  PasswordInput,
} from '../src/features/auth/auth-fields';
import {
  authProblem,
  formatCountdown,
  formValue,
  mobileValue,
  safeReturnPath,
} from '../src/features/auth/auth-form-data';
import { ApiError } from '../src/lib/api/client';

afterEach(cleanup);

describe('authentication form fields', () => {
  it('focuses a summary for multiple errors and links to the inline descriptions', () => {
    const fields = {
      identifier: authCopy.errors.identifier,
      password: authCopy.errors.password,
    };
    const { rerender } = render(
      <AuthForm isPending={false} problem={{ fields }}>
        <AuthInput
          name="identifier"
          label={authCopy.identifier}
          error={fields.identifier}
        />
        <PasswordInput
          name="password"
          label={authCopy.password}
          error={fields.password}
        />
      </AuthForm>,
    );
    const summary = screen.getByRole('group', {
      name: authCopy.errors.summary,
    });
    expect(document.activeElement).toBe(summary);
    const password = screen.getByLabelText(new RegExp(`^${authCopy.password}`));
    const passwordError = document.getElementById(
      password.getAttribute('aria-describedby')!,
    );
    expect(passwordError?.textContent).toBe(fields.password);
    fireEvent.click(
      screen.getByRole('link', { name: new RegExp(fields.password) }),
    );
    expect(document.activeElement).toBe(password);

    rerender(
      <AuthForm
        isPending={false}
        problem={{ fields: { identifier: fields.identifier } }}
      >
        <AuthInput
          name="identifier"
          label={authCopy.identifier}
          error={fields.identifier}
        />
      </AuthForm>,
    );
    expect(screen.queryByText(authCopy.errors.summary)).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByLabelText(authCopy.identifier),
    );
  });

  it('lets the user reveal and hide a password without submitting the form', () => {
    render(
      <form>
        <PasswordInput name="password" label={authCopy.password} />
      </form>,
    );
    const input = screen.getByLabelText(new RegExp(`^${authCopy.password}`));
    fireEvent.change(input, { target: { value: 'ExamplePassword123!' } });

    const reveal = screen.getByRole('button', {
      name: authCopy.showField(authCopy.password),
    });
    expect(reveal.getAttribute('type')).toBe('button');
    fireEvent.click(reveal);
    expect(input.getAttribute('type')).toBe('text');
    expect((input as HTMLInputElement).value).toBe('ExamplePassword123!');

    fireEvent.click(
      screen.getByRole('button', {
        name: authCopy.hideField(authCopy.password),
      }),
    );
    expect(input.getAttribute('type')).toBe('password');
  });

  it('accepts a pasted code containing Persian and Arabic-Indic digits', () => {
    const { container } = render(
      <form>
        <CodeInput />
      </form>,
    );
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: '۶۵۴ ٣٢١' },
    });
    const form = container.querySelector('form')!;
    expect(formValue(new FormData(form), 'code')).toBe('654321');
  });
});

describe('authentication input and error handling', () => {
  it('normalizes an Iranian mobile number and only accepts known return paths', () => {
    const data = new FormData();
    data.set('mobile', '+۹۸ (۹۱۲) ۳۴۵-۶۷۸۹');
    expect(mobileValue(data)).toBe('09123456789');

    expect(safeReturnPath('/account')).toBe('/account');
    expect(safeReturnPath('/admin')).toBe('/admin');
    expect(safeReturnPath('/products/dry-cat-food?quantity=3')).toBe(
      '/products/dry-cat-food?quantity=3',
    );
    expect(safeReturnPath('/account/orders?page=2')).toBe(
      '/account/orders?page=2',
    );
    const orderPath = '/account/orders/10000000-0000-4000-8000-000000000001';
    expect(safeReturnPath(orderPath + '?page=2')).toBe(orderPath + '?page=2');
    for (const candidate of [
      '//example.test',
      'https://example.test/account',
      'javascript:alert(1)',
      '/admin?next=/',
      '/products/dry-cat-food?quantity=3&next=//example.test',
      '/products/dry-cat-food?quantity=3#cart',
      '/products/dry-cat-food?quantity=9007199254740992',
      '/products/%2F%2Fexample.test?quantity=2',
      '/products/dry-cat-food?quantity=0',
      orderPath + '?page=2&next=//example.test',
      orderPath + '?page=9007199254740992',
      ['/account', '/admin'],
    ]) {
      expect(safeReturnPath(candidate)).toBeUndefined();
    }
  });

  it('maps an API retry interval without exposing raw validation messages', () => {
    const result = authProblem(
      new ApiError(429, {
        code: 'AUTH_THROTTLED',
        message: 'Internal reason from API',
        requestId: null,
        fields: { retryAfterSeconds: ['62'] },
      }),
    );
    expect(result.retryAfter).toBe(62);
    expect(result.message).toBe(
      authCopy.errors.throttledFor(formatCountdown(62)),
    );
    expect(result.message).toContain('۰۱:۰۲');
  });

  it('preserves only valid moderation filters in the sign-in destination', () => {
    const route = '/admin/comments';
    const filters = new URLSearchParams({
      status: 'approved',
      product: 'Persian & Latin',
      page: '2',
    });
    expect(safeReturnPath(`${route}?${filters}`)).toBe(`${route}?${filters}`);
    expect(safeReturnPath(route + '?status=all&page=1')).toBe(
      route + '?status=all&page=1',
    );
    for (const search of [
      'status=deleted',
      'status=approved&status=hidden',
      'product=%00',
      'product=' + 'x'.repeat(241),
      'page=0',
      'page=1.5',
      'page=9007199254740992',
      'page=2&next=//example.test',
      'page=2#other',
    ]) {
      expect(safeReturnPath(`${route}?${search}`)).toBeUndefined();
    }
  });
});
