import type {
  ErrorResponse,
  PaginationMeta,
  SuccessResponse,
} from '@petshop/contracts';

type ApiFailure = Omit<ErrorResponse['error'], 'requestId'> & {
  requestId: string | null;
};

export class ApiError extends Error {
  readonly code: string;
  readonly requestId: string | null;
  readonly fields: ApiFailure['fields'];

  constructor(
    readonly status: number | null,
    failure: ApiFailure,
  ) {
    super(failure.message);
    this.name = 'ApiError';
    this.code = failure.code;
    this.requestId = failure.requestId;
    this.fields = failure.fields;
  }
}

export type ApiOptions<TBody> = Omit<RequestInit, 'body' | 'redirect'> & {
  body?: TBody;
};
type ApiResult<TData> = SuccessResponse<TData> & { requestId: string | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPaginationMeta(value: unknown): value is PaginationMeta | null {
  return (
    value === null ||
    (isRecord(value) &&
      [value.page, value.pageSize, value.totalItems, value.totalPages].every(
        Number.isSafeInteger,
      ))
  );
}

function isFieldErrors(
  value: unknown,
): value is NonNullable<ApiFailure['fields']> {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (messages) =>
        Array.isArray(messages) &&
        messages.every((message) => typeof message === 'string'),
    )
  );
}

/** Calls the versioned API and keeps request IDs on both results and failures. */
export async function apiRequest<TData, TBody = never>(
  path: `/${string}`,
  { body, headers: providedHeaders, ...options }: ApiOptions<TBody> = {},
): Promise<ApiResult<TData>> {
  const apiUrl =
    process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
  const base = new URL(`${apiUrl.replace(/\/+$/, '')}/`);
  const url = new URL(path.slice(1), base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
    throw new TypeError('API paths must stay within the configured API URL.');
  }

  const headers = new Headers(providedHeaders);
  headers.set('Accept', 'application/json');
  const isForm = body instanceof FormData;
  const payloadBody = isForm
    ? body
    : body === undefined
      ? undefined
      : JSON.stringify(body);
  if (isForm) headers.delete('Content-Type');
  else if (payloadBody !== undefined)
    headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'include',
      ...options,
      redirect: 'error',
      headers,
      ...(payloadBody === undefined ? {} : { body: payloadBody }),
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;

    throw new ApiError(null, {
      code: 'NETWORK_ERROR',
      message: 'Could not reach the API.',
      requestId: null,
    });
  }

  const requestId = response.headers.get('X-Request-ID');
  const payload: unknown = await response.json().catch((error: unknown) => {
    if (options.signal?.aborted) throw error;
    return null;
  });

  if (
    response.ok &&
    isRecord(payload) &&
    payload.success === true &&
    'data' in payload &&
    isPaginationMeta(payload.meta)
  ) {
    return {
      success: true,
      data: payload.data as TData,
      meta: payload.meta,
      requestId,
    };
  }

  if (
    !response.ok &&
    isRecord(payload) &&
    payload.success === false &&
    isRecord(payload.error)
  ) {
    const { code, message, fields, requestId: errorRequestId } = payload.error;
    if (typeof code === 'string' && typeof message === 'string') {
      throw new ApiError(response.status, {
        code,
        message,
        requestId:
          typeof errorRequestId === 'string' && errorRequestId
            ? errorRequestId
            : requestId,
        ...(isFieldErrors(fields) ? { fields } : {}),
      });
    }
  }

  throw new ApiError(response.status, {
    code: 'INVALID_API_RESPONSE',
    message: 'The API returned an invalid response.',
    requestId,
  });
}
