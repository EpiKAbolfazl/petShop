import { Buffer } from 'node:buffer';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  imageContentType,
  LocalProductMedia,
  MAX_PRODUCT_IMAGE_BYTES,
  uploadedImageFilename,
  validateProductImage,
} from '../src/shared/storage/product-media.ts';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL5sAAAAASUVORK5CYII=',
  'base64',
);

describe('product image upload validation', () => {
  it.each([
    [png, 'image/png', 'cat.png', 'png'],
    [
      Buffer.from([255, 216, 255, 224, 0, 255, 217]),
      'image/jpeg',
      'pet.JPEG',
      'jpg',
    ],
    [Buffer.from('RIFF0000WEBPVP8X'), 'image/webp', 'bird.webp', 'webp'],
  ] as const)(
    'accepts supported matching signatures (%s)',
    (bytes, mime, filename, extension) => {
      expect(validateProductImage(bytes, mime, filename).extension).toBe(
        extension,
      );
    },
  );

  it.each([
    [
      Buffer.from('<svg></svg>'),
      'image/png',
      'cat.png',
      'INVALID_IMAGE_FORMAT',
    ],
    [png, 'image/jpeg', 'cat.jpg', 'INVALID_IMAGE_FORMAT'],
    [png, 'image/png', 'cat.webp', 'INVALID_IMAGE_FORMAT'],
    [png, 'image/png', '../cat.png', 'INVALID_IMAGE_NAME'],
    [png, 'image/png', 'folder\\cat.png', 'INVALID_IMAGE_NAME'],
    [png, 'image/png', 'cat.png.exe', 'INVALID_IMAGE_NAME'],
    [
      Buffer.alloc(MAX_PRODUCT_IMAGE_BYTES + 1),
      'image/png',
      'cat.png',
      'IMAGE_TOO_LARGE',
    ],
  ] as const)('rejects invalid image input', (bytes, mime, filename, code) => {
    expect(() => validateProductImage(bytes, mime, filename)).toThrow(
      expect.objectContaining({ code }),
    );
  });

  it('only resolves generated upload keys, never seed assets or arbitrary paths', () => {
    const filename = '12345678-1234-4234-8234-123456789abc.png';
    expect(uploadedImageFilename(`uploads/${filename}`)).toBe(filename);
    expect(imageContentType(filename)).toBe('image/png');
    for (const path of [
      'seed/products/pet.png',
      'uploads/../pet.png',
      'uploads/pet.svg',
      `uploads/sub/${filename}`,
      `uploads/${filename}/extra`,
    ]) {
      expect(uploadedImageFilename(path)).toBeNull();
    }
  });
});

describe('local product media storage', () => {
  it('generates unique safe keys, persists bytes and removes only managed images', async () => {
    const root = fileURLToPath(new URL('../uploads/', import.meta.url));
    await mkdir(root, { recursive: true });
    const directory = await mkdtemp(join(root, 'unit-media-'));
    const storage = new LocalProductMedia(directory);
    try {
      const image = validateProductImage(png, 'image/png', 'cat.png');
      const first = await storage.save(image);
      const second = await storage.save(image);
      expect(first).not.toEqual(second);
      expect(await storage.read(first)).toEqual(png);
      expect(await storage.read('uploads/../cat.png')).toBeNull();
      await storage.remove('seed/products/cat.png');
      await storage.remove('uploads/../cat.png');
      expect(await readdir(directory)).toHaveLength(2);
      await storage.remove(first);
      await storage.remove(first);
      expect(await storage.read(first)).toBeNull();
      expect(await storage.read(second)).toEqual(png);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
