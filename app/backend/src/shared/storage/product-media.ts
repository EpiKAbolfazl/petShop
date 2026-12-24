import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApplicationError } from '../errors/application.error.ts';

export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PRODUCT_IMAGES = 8;

const extensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

type ImageMime = keyof typeof extensions;
export type ValidatedImage = {
  bytes: Buffer;
  extension: (typeof extensions)[ImageMime];
};

function hasSignature(bytes: Buffer, mime: ImageMime) {
  switch (mime) {
    case 'image/jpeg':
      return (
        bytes.length >= 5 &&
        bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      );
    case 'image/png':
      return (
        bytes.length >= 24 &&
        bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
        bytes.toString('ascii', 12, 16) === 'IHDR'
      );
    case 'image/webp':
      return (
        bytes.length >= 16 &&
        bytes.toString('ascii', 0, 4) === 'RIFF' &&
        bytes.toString('ascii', 8, 12) === 'WEBP' &&
        ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16))
      );
  }
}

export function validateProductImage(
  bytes: Buffer,
  mime: string,
  name: string,
): ValidatedImage {
  if (bytes.length > MAX_PRODUCT_IMAGE_BYTES) {
    throw new ApplicationError(
      413,
      'IMAGE_TOO_LARGE',
      'Product images must be no larger than 5 MB.',
    );
  }
  if (
    !name ||
    name.length > 255 ||
    /[/\\]/.test(name) ||
    [...name].some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    ) ||
    !/\.(?:jpe?g|png|webp)$/i.test(name)
  ) {
    throw new ApplicationError(
      400,
      'INVALID_IMAGE_NAME',
      'The image filename is invalid.',
    );
  }
  const extension = extensions[mime as ImageMime];
  const nameExtension = name.split('.').at(-1)?.toLowerCase();
  if (
    !Object.hasOwn(extensions, mime) ||
    (nameExtension === 'jpeg' ? 'jpg' : nameExtension) !== extension ||
    !hasSignature(bytes, mime as ImageMime)
  ) {
    throw new ApplicationError(
      415,
      'INVALID_IMAGE_FORMAT',
      'Only matching JPEG, PNG and WebP image signatures are accepted.',
    );
  }
  return { bytes, extension };
}

const filenamePattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function uploadedImageFilename(storageKey: string) {
  if (!storageKey.startsWith('uploads/')) return null;
  const filename = storageKey.slice('uploads/'.length);
  return filenamePattern.test(filename) ? filename : null;
}

export function imageContentType(filename: string) {
  if (!filenamePattern.test(filename)) return null;
  const extension = filename.split('.').at(-1);
  return extension === 'jpg' ? 'image/jpeg' : `image/${extension}`;
}

export interface ProductMediaStorage {
  save(image: ValidatedImage): Promise<string>;
  read(storageKey: string): Promise<Buffer | null>;
  remove(storageKey: string): Promise<void>;
}

export class LocalProductMedia implements ProductMediaStorage {
  private readonly directory: string;

  constructor(
    directory = fileURLToPath(
      new URL('../../../uploads/product-images/', import.meta.url),
    ),
  ) {
    this.directory = directory;
  }

  async save({ bytes, extension }: ValidatedImage) {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const filename = `${randomUUID()}.${extension}`;
    const path = join(this.directory, filename);
    try {
      await writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (!(
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'EEXIST'
      )) {
        await unlink(path).catch(() => undefined);
      }
      throw error;
    }
    return `uploads/${filename}`;
  }

  async read(storageKey: string) {
    const filename = uploadedImageFilename(storageKey);
    if (!filename) return null;
    try {
      return await readFile(join(this.directory, filename));
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'ENOENT'
      )
        return null;
      throw error;
    }
  }

  async remove(storageKey: string) {
    const filename = uploadedImageFilename(storageKey);
    if (!filename) return;
    try {
      await unlink(join(this.directory, filename));
    } catch (error) {
      if (!(
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'ENOENT'
      ))
        throw error;
    }
  }
}
