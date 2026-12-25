import {
  operationsReturnPath,
  type OperationsPath,
} from '../admin/operations-filters';
import { authCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import {
  adminCommentsReturnPath,
  type AdminCommentsPath,
} from '../admin/comment-filters';
import {
  adminProductsReturnPath,
  type AdminProductsPath,
} from '../admin/product-filters';
import {
  parsePurchaseQuantity,
  productPath,
} from '../storefront/catalog-paths';

const fieldMessages = {
  identifier: authCopy.errors.identifier,
  mobile: authCopy.errors.mobile,
  email: authCopy.errors.email,
  username: authCopy.errors.username,
  password: authCopy.errors.password,
  passwordConfirmation: authCopy.errors.passwordConfirmation,
  code: authCopy.errors.code,
};

export type AuthField = keyof typeof fieldMessages;

export interface AuthProblem {
  fields?: Partial<Record<AuthField, string>>;
  message?: string;
  code?: string;
  retryAfter?: number;
}

const generalMessages: Readonly<Record<string, string>> = {
  NETWORK_ERROR: authCopy.errors.network,
  INVALID_CREDENTIALS: authCopy.errors.credentials,
  MOBILE_NOT_VERIFIED: authCopy.errors.unverified,
  ACCOUNT_SUSPENDED: authCopy.errors.suspended,
  SMS_PROVIDER_UNAVAILABLE: authCopy.errors.smsUnavailable,
};

const persianNumbers = new Intl.NumberFormat('fa-IR', { useGrouping: false });

export function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  const format = (value: number) =>
    persianNumbers.format(value).padStart(2, persianNumbers.format(0));

  return `${format(minutes)}:${format(remainder)}`;
}

export function authProblem(error: unknown): AuthProblem {
  if (!(error instanceof ApiError)) return { message: authCopy.errors.generic };

  const code = error.code;
  if (code === 'INVALID_OTP') {
    return { code, fields: { code: authCopy.errors.invalidCode } };
  }
  if (code === 'PASSWORD_POLICY_VIOLATION') {
    return { code, fields: { password: authCopy.errors.passwordPolicy } };
  }
  if (error.status === 429) {
    const retryAfter = Number(error.fields?.retryAfterSeconds?.[0]);
    return Number.isSafeInteger(retryAfter) && retryAfter > 0
      ? {
          code,
          retryAfter,
          message: authCopy.errors.throttledFor(formatCountdown(retryAfter)),
        }
      : { code, message: authCopy.errors.throttled };
  }
  if (code === 'VALIDATION_ERROR' || code === 'IDENTIFIER_CONFLICT') {
    const fields: AuthProblem['fields'] = {};
    for (const field of Object.keys(fieldMessages) as AuthField[]) {
      if (error.fields?.[field]) {
        fields[field] =
          code === 'IDENTIFIER_CONFLICT'
            ? authCopy.errors.duplicate
            : fieldMessages[field];
      }
    }
    if (Object.keys(fields).length) return { code, fields };
  }
  return {
    code,
    message: Object.hasOwn(generalMessages, code)
      ? (generalMessages[code] ?? authCopy.errors.generic)
      : authCopy.errors.generic,
  };
}

export function formValue(data: FormData, field: AuthField) {
  const value = data.get(field);
  return typeof value === 'string' ? value : '';
}

export function normalizeDigits(value: string) {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => {
    const zero = digit >= '\u06f0' ? 0x06f0 : 0x0660;
    return String(digit.charCodeAt(0) - zero);
  });
}

export function mobileValue(data: FormData) {
  return normalizeDigits(formValue(data, 'mobile'))
    .trim()
    .replace(/[\s()-]/g, '')
    .replace(/^(?:\+98|0098|98)/, '0');
}

export function isMobileValid(mobile: string) {
  return /^09\d{9}$/.test(mobile);
}

export function loginIdentifier(data: FormData) {
  const value = formValue(data, 'identifier').trim();
  return /^[\s+0-9\u0660-\u0669\u06f0-\u06f9()-]+$/.test(value)
    ? normalizeDigits(value)
    : value;
}

export function passwordProblems(password: string, confirmation: string) {
  const fields: AuthProblem['fields'] = {};
  if (
    password.length < 12 ||
    password.length > 128 ||
    !/\p{L}/u.test(password) ||
    !/\d/u.test(password)
  ) {
    fields.password = authCopy.passwordHint;
  }
  if (password !== confirmation) {
    fields.passwordConfirmation = authCopy.errors.passwordConfirmation;
  }
  return fields;
}

type OrderReturnPath =
  | '/account/orders'
  | `/account/orders?page=${number}`
  | `/account/orders/${string}`;

type FeedbackReturnPath =
  | '/account/feedback'
  | '/account/feedback/ratings'
  | `/account/feedback?page=${number}`
  | `/account/feedback/ratings?page=${number}`;

export type ProtectedPath =
  | '/account'
  | '/account/addresses'
  | '/account/favorites'
  | FeedbackReturnPath
  | OrderReturnPath
  | '/cart'
  | '/checkout'
  | AdminCommentsPath
  | OperationsPath
  | AdminProductsPath
  | '/admin';

export type ReturnPath = ProtectedPath | `/products/${string}`;

export function safeReturnPath(
  value: string | string[] | undefined,
): ReturnPath | undefined {
  if (
    value === '/account' ||
    value === '/account/addresses' ||
    value === '/account/favorites' ||
    value === '/cart' ||
    value === '/checkout' ||
    value === '/admin/comments' ||
    value === '/admin'
  )
    return value;
  if (typeof value !== 'string') return;
  if (isOrderPath(value) || isFeedbackPath(value)) return value;
  const adminPath =
    adminCommentsReturnPath(value) ??
    adminProductsReturnPath(value) ??
    operationsReturnPath(value);
  if (adminPath) return adminPath;
  const product =
    /^\/products\/([^?#]+)(?:\?quantity=([0-9]+))?(#reviews)?$/.exec(value);
  if (!product?.[1]) return;
  const quantity = parsePurchaseQuantity(product[2]);
  if (product[2] !== undefined && quantity === undefined) return;
  try {
    const slug = decodeURIComponent(product[1]);
    if (/^[\p{L}\p{M}\p{N}\u200c_-]{1,260}$/u.test(slug)) {
      return product[3]
        ? `${productPath(slug, quantity)}#reviews`
        : productPath(slug, quantity);
    }
  } catch {
    return;
  }
}

function isFeedbackPath(value: string): value is FeedbackReturnPath {
  const path =
    /^\/account\/feedback(?:\/ratings)?(?:\?page=([1-9]\d{0,15}))?$/.exec(
      value,
    );
  return (
    path !== null &&
    (path[1] === undefined || Number.isSafeInteger(Number(path[1])))
  );
}

function isOrderPath(value: string): value is OrderReturnPath {
  const path =
    /^\/account\/orders(?:\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})?(?:\?page=([1-9]\d{0,15}))?$/i.exec(
      value,
    );
  return (
    path !== null &&
    (path[1] === undefined || Number.isSafeInteger(Number(path[1])))
  );
}

export function authHref(
  path: '/login' | '/register' | '/verify-mobile' | '/forgot-password',
  returnTo?: ReturnPath,
) {
  return returnTo ? `${path}?returnTo=${encodeURIComponent(returnTo)}` : path;
}
