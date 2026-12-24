import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { validateUpload } from '../src/modules/admin/products/admin-product-image.validation.ts';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL5sAAAAASUVORK5CYII=',
  'base64',
);
const revision = 'a'.repeat(64);

function imageForm() {
  const form = new FormData();
  form.set('revision', revision);
  form.set('altText', 'Pet photo');
  form.set(
    'image',
    new Blob([new Uint8Array(png)], { type: 'image/png' }),
    'pet.png',
  );
  return form;
}

async function validate(form: FormData) {
  const encoded = new globalThis.Response(form);
  const request = {
    get: () => encoded.headers.get('Content-Type'),
    is: () => 'multipart/form-data',
    body: Buffer.from(await encoded.arrayBuffer()),
  } as unknown as Request;
  const response = {
    locals: { validated: { params: { productId: 'fixture' } } },
  } as unknown as Response;
  const next = vi.fn();
  await validateUpload(request, response, next);
  return { response, next };
}

describe('multipart product image middleware', () => {
  it('parses one actual browser multipart body and preserves route input', async () => {
    const { response, next } = await validate(imageForm());
    expect(next).toHaveBeenCalledOnce();
    expect(response.locals.validated).toEqual({
      params: { productId: 'fixture' },
      body: {
        revision,
        altText: 'Pet photo',
        image: { extension: 'png', bytes: png },
      },
    });
  });

  it('rejects duplicate files, unexpected parts and invalid revisions', async () => {
    const duplicate = imageForm();
    duplicate.append(
      'image',
      new Blob([new Uint8Array(png)], { type: 'image/png' }),
      'second.png',
    );
    await expect(validate(duplicate)).rejects.toMatchObject({
      code: 'INVALID_IMAGE_UPLOAD',
    });
    const unknown = imageForm();
    unknown.set('storageKey', '../etc/passwd');
    await expect(validate(unknown)).rejects.toMatchObject({
      code: 'INVALID_IMAGE_UPLOAD',
    });
    const stale = imageForm();
    stale.set('revision', 'invalid');
    await expect(validate(stale)).rejects.toMatchObject({
      code: 'INVALID_IMAGE_UPLOAD',
    });
  });

  it('rejects a spoofed image MIME type before storage', async () => {
    const form = imageForm();
    form.set(
      'image',
      new Blob(['not an image'], { type: 'image/png' }),
      'pet.png',
    );
    await expect(validate(form)).rejects.toMatchObject({
      code: 'INVALID_IMAGE_FORMAT',
    });
  });
});
