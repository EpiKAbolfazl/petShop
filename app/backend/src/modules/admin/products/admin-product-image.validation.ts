import type { RequestHandler } from 'express';
import { z } from 'zod';
import { ApplicationError } from '../../../shared/errors/application.error.ts';
import {
  MAX_PRODUCT_IMAGES,
  validateProductImage,
  type ValidatedImage,
} from '../../../shared/storage/product-media.ts';
import { adminProductParams } from './admin-product.validation.ts';

const revision = z.string().regex(/^[a-f0-9]{64}$/);
const uploadFields = z.strictObject({
  revision,
  altText: z
    .string()
    .trim()
    .max(300)
    .refine((value) => !value.includes('\0')),
});
export const orderBody = z.strictObject({
  revision,
  ids: z.array(z.uuid()).max(MAX_PRODUCT_IMAGES),
});
export const removeBody = z.strictObject({ revision });
export const imageParams = adminProductParams.extend({ imageId: z.uuid() });

export type UploadInput = z.output<typeof uploadFields> & {
  image: ValidatedImage;
};

function invalidUpload() {
  return new ApplicationError(
    400,
    'INVALID_IMAGE_UPLOAD',
    'Send exactly one image, its revision and alternative text.',
  );
}

export const validateUpload: RequestHandler = async (
  request,
  response,
  next,
) => {
  const contentType = request.get('Content-Type');
  if (
    !contentType ||
    !request.is('multipart/form-data') ||
    !Buffer.isBuffer(request.body)
  )
    throw invalidUpload();
  let form: FormData;
  try {
    form = await new globalThis.Response(new Uint8Array(request.body), {
      headers: { 'Content-Type': contentType },
    }).formData();
  } catch {
    throw invalidUpload();
  }
  let fieldCount = 0;
  form.forEach(() => fieldCount++);
  if (
    fieldCount !== 3 ||
    form.getAll('image').length !== 1 ||
    form.getAll('revision').length !== 1 ||
    form.getAll('altText').length !== 1
  )
    throw invalidUpload();
  const file = form.get('image');
  const fields = uploadFields.safeParse({
    revision: form.get('revision'),
    altText: form.get('altText'),
  });
  if (!file || typeof file === 'string' || !fields.success)
    throw invalidUpload();
  const image = validateProductImage(
    Buffer.from(await file.arrayBuffer()),
    file.type,
    file.name,
  );
  response.locals.validated = {
    ...response.locals.validated,
    body: { ...fields.data, image } satisfies UploadInput,
  };
  next();
};
