import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../src/app/images/catalog/media/[filename]/route';
import { catalogImage } from '../src/features/storefront/home-media';

const filename = '12345678-1234-4234-8234-123456789abc.png';
const fetchMock = vi.fn<typeof fetch>();
const call = (name: string) =>
  GET(
    new Request(
      `http://localhost:3000/images/catalog/media/${encodeURIComponent(name)}`,
    ),
    { params: Promise.resolve({ filename: name }) },
  );

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:4000/api/v1/');
  fetchMock.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('product media storefront endpoint', () => {
  it('maps uploaded keys to a same-origin image optimization path and preserves seed mapping', () => {
    expect(catalogImage(`uploads/${filename}`)).toBe(
      `/images/catalog/media/${filename}`,
    );
    expect(catalogImage('seed/products/adult-cat-dry-food.webp')).toBe(
      '/images/home/v2/cat-food.webp',
    );
    expect(catalogImage('uploads/../private.png')).toBeNull();
  });

  it('serves only generated image filenames with a matching image type', async () => {
    fetchMock.mockResolvedValue(
      new Response('fixture', { headers: { 'Content-Type': 'image/png' } }),
    );
    const response = await call(filename);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(await response.text()).toBe('fixture');
    expect(fetchMock).toHaveBeenCalledWith(
      `http://localhost:4000/api/v1/media/products/${filename}`,
      { cache: 'no-store', redirect: 'error' },
    );
    fetchMock.mockReset();
    for (const invalid of [
      '../private.png',
      'pet.svg',
      'pet.png',
      `${filename}/extra`,
      'http://example.test/x.png',
    ])
      expect((await call(invalid)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not pass through unexpected types or private errors', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('<html/>', { headers: { 'Content-Type': 'text/html' } }),
    );
    expect((await call(filename)).status).toBe(502);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect((await call(filename)).status).toBe(404);
    fetchMock.mockRejectedValueOnce(new Error('private error'));
    const failure = await call(filename);
    expect(failure.status).toBe(502);
    expect(await failure.text()).toBe('');
  });
});
