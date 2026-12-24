import type { HealthData, LoginRequest } from '@petshop/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../src/lib/api/client';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.test/api/v1/');
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('keeps data, collection metadata and the request ID', async () => {
    const envelope = {
      success: true,
      data: [{ status: 'ok' }],
      meta: { page: 2, pageSize: 1, totalItems: 3, totalPages: 3 },
    };
    fetchMock.mockResolvedValue(
      Response.json(envelope, { headers: { 'X-Request-ID': 'request-1' } }),
    );

    await expect(apiRequest<HealthData[]>('/items?page=2')).resolves.toEqual({
      ...envelope,
      requestId: 'request-1',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      new URL('https://api.example.test/api/v1/items?page=2'),
      expect.objectContaining({
        credentials: 'include',
      }),
    );
  });

  it('sends JSON and keeps the API error code, field messages and ID', async () => {
    const error = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid fields.',
      fields: { identifier: ['Invalid identifier.'] },
      requestId: 'request-2',
    };
    const body: LoginRequest = {
      identifier: 'customer',
      password: 'example-password',
    };
    fetchMock.mockResolvedValue(
      Response.json({ success: false, error }, { status: 400 }),
    );

    await expect(
      apiRequest<never, LoginRequest>('/auth/login', { method: 'POST', body }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      ...error,
    });
    const options = fetchMock.mock.calls[0]?.[1];
    expect(options?.body).toBe(JSON.stringify(body));
    expect(new Headers(options?.headers).get('Content-Type')).toBe(
      'application/json',
    );
  });

  it('sends multipart data without setting a manual content type', async () => {
    const body = new FormData();
    body.set(
      'image',
      new Blob(['fixture'], { type: 'image/png' }),
      'fixture.png',
    );
    fetchMock.mockResolvedValue(
      Response.json({ success: true, data: {}, meta: null }),
    );
    await apiRequest('/admin/products/example/images', {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/json' },
    });
    const options = fetchMock.mock.calls[0]?.[1];
    expect(options?.body).toBe(body);
    expect(new Headers(options?.headers).has('Content-Type')).toBe(false);
  });

  it('uses the response header when the body lacks a request ID', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'Access denied.' },
        },
        { status: 403, headers: { 'X-Request-ID': 'request-3' } },
      ),
    );

    await expect(apiRequest('/private')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
      requestId: 'request-3',
    });
  });

  it('normalizes non-JSON and transport failures', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('<html></html>', {
        status: 502,
        headers: { 'X-Request-ID': 'request-4' },
      }),
    );
    fetchMock.mockRejectedValueOnce(new TypeError('Transport failed.'));

    await expect(apiRequest('/health')).rejects.toMatchObject({
      code: 'INVALID_API_RESPONSE',
      status: 502,
      requestId: 'request-4',
    });
    await expect(apiRequest('/health')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: null,
      requestId: null,
    });
  });

  it('preserves cancellation so a query can discard the result', async () => {
    const signal = AbortSignal.abort();
    fetchMock.mockRejectedValue(signal.reason);

    await expect(apiRequest('/health', { signal })).rejects.toBe(signal.reason);
  });

  it('rejects paths outside the configured API', async () => {
    await expect(apiRequest('/../private')).rejects.toBeInstanceOf(TypeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
