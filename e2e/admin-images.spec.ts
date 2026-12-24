import { randomInt, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { hashPassword } from '../app/backend/src/shared/security/password.ts';
import {
  adminImageCopy as copy,
  authCopy,
  productCopy,
  uiCopy,
} from '../app/frontend/src/content/fa.ts';
import { openTestPool } from './test-database.ts';

const asset = (filename: string) =>
  readFile(
    new URL(
      `../app/frontend/public/images/home/v2/${filename}`,
      import.meta.url,
    ),
  );

test('administrator uploads, previews, orders and removes images with live storefront media', async ({
  page,
}, testInfo) => {
  const pool = openTestPool();
  const productId = randomUUID();
  const categoryId = randomUUID();
  const adminId = randomUUID();
  const mobile = '0983' + String(randomInt(10_000_000)).padStart(7, '0');
  const password = 'ImageFixture2031!';
  const slug = `fixture-${productId}`;
  const title = 'محصول آزمایشی تصاویر';
  const path = `/admin/products?q=${slug}`;
  try {
    await pool.query(
      'INSERT INTO categories(id, name, slug) VALUES ($1, $2, $1::uuid::text)',
      [categoryId, 'Image Fixture'],
    );
    await pool.query(
      'INSERT INTO products(id, category_id, title, slug, price_amount, stock_quantity) VALUES ($1, $2, $3, $4, 100, 4)',
      [productId, categoryId, title, slug],
    );
    await pool.query(
      `INSERT INTO users (id, mobile, password_hash, role, mobile_verified_at) VALUES ($1, $2, $3, 'admin', now())`,
      [adminId, mobile, await hashPassword(password)],
    );
    await page.goto(path);
    await page.getByLabel(authCopy.identifier).fill(mobile);
    await page.getByLabel(new RegExp(`^${authCopy.password}`)).fill(password);
    await page
      .getByRole('button', { name: authCopy.login.submit, exact: true })
      .click();
    await expect(page).toHaveURL(path);
    const row = page.getByRole('row').filter({ hasText: slug });
    const imagesButton = row.getByRole('button', {
      name: copy.actionFor(title),
    });
    await imagesButton.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(copy.empty)).toBeVisible();
    const form = dialog.getByRole('form', { name: copy.add });
    const gallerySection = dialog.getByRole('region', { name: copy.gallery });
    const input = form.getByLabel(copy.file);
    expect(
      await input.evaluate((field) =>
        Boolean(
          field.compareDocumentPosition(
            field.closest('dialog')!.querySelector('section')!,
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ),
    ).toBe(true);
    await input.setInputFiles({
      name: 'invalid.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg/>'),
    });
    await expect(dialog.getByText(copy.invalidFormat)).toBeVisible();
    await input.setInputFiles({
      name: 'oversized.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
    });
    await expect(dialog.getByText(copy.tooLarge)).toBeVisible();
    await input.setInputFiles({
      name: 'spoofed.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not an image'),
    });
    await form.getByLabel(copy.altText).fill('Draft for retry');
    await form.getByRole('button', { name: copy.upload }).click();
    await expect(form.getByText(copy.invalidFormat)).toBeVisible();
    await expect(form.getByText(copy.previewError)).toBeVisible();
    await expect(form.getByLabel(copy.altText)).toHaveValue('Draft for retry');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(
      await input.evaluate((field: HTMLInputElement) => field.files?.[0]?.name),
    ).toBe('spoofed.png');

    for (const [filename, alt] of [
      ['cat-food.webp', 'تصویر اول'],
      ['ball-and-rope.webp', 'تصویر دوم'],
    ] as const) {
      await input.setInputFiles({
        name: filename,
        mimeType: 'image/webp',
        buffer: await asset(filename),
      });
      await dialog.getByLabel(copy.altText).fill(alt);
      await dialog.getByRole('button', { name: copy.upload }).click();
      await expect(form.getByText(copy.uploaded)).toBeVisible();
      await expect(input).toBeFocused();
      await expect(
        gallerySection.getByText(alt, { exact: true }),
      ).toBeVisible();
    }
    const first = dialog.getByRole('listitem').filter({ hasText: 'تصویر اول' });
    const second = dialog
      .getByRole('listitem')
      .filter({ hasText: 'تصویر دوم' });
    await expect(first.getByText(copy.primary)).toBeVisible();
    await expect
      .poll(() =>
        first
          .locator('img')
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    const move = second.getByRole('button', {
      name: copy.moveEarlier('تصویر دوم'),
    });
    await move.scrollIntoViewIfNeeded();
    const pageScroll = await page.evaluate(() => window.scrollY);
    await move.press('Enter');
    await expect(second.getByText(copy.primary)).toBeVisible();
    await expect(second.getByText(copy.reordered)).toBeVisible();
    await expect(
      second.getByRole('button', { name: copy.moveLater('تصویر دوم') }),
    ).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
    const uploaded = await pool.query<{ storage_key: string }>(
      'SELECT storage_key FROM product_images WHERE product_id = $1 AND is_primary',
      [productId],
    );
    const storageKey = uploaded.rows[0]!.storage_key;
    await expect
      .poll(async () =>
        (
          await page.request.get(
            `/images/catalog/media/${storageKey.slice('uploads/'.length)}`,
          )
        ).status(),
      )
      .toBe(200);
    const originalViewport = page.viewportSize()!;
    if (testInfo.project.name === 'desktop') {
      await dialog.getByRole('button', { name: uiCopy.close }).click();
      for (const [width, height] of [
        [320, 568],
        [375, 812],
        [430, 932],
        [768, 1024],
        [1024, 768],
        [1280, 800],
        [1440, 900],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width);
        await imagesButton.click();
        await expect
          .poll(() =>
            dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
          )
          .toBeLessThanOrEqual(1);
        if (width === 320 || width === 1440)
          await dialog.screenshot({
            path: testInfo.outputPath(`images-${width}.png`),
          });
        await dialog.getByRole('button', { name: uiCopy.close }).click();
      }
      await page.setViewportSize(originalViewport);
    } else {
      await dialog.getByRole('button', { name: uiCopy.close }).click();
    }
    await expect(imagesButton).toBeFocused();
    await page.goto(`/products/${slug}`);
    const gallery = page.getByRole('region', { name: productCopy.gallery });
    await expect(gallery.getByRole('img', { name: 'تصویر دوم' })).toBeVisible();
    await expect
      .poll(() =>
        gallery
          .getByRole('img', { name: 'تصویر دوم' })
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await page.goto(path);
    await imagesButton.click();
    const remove = second.getByRole('button', {
      name: copy.removeNamed('تصویر دوم'),
    });
    await remove.press('Enter');
    const cancel = second.getByRole('button', {
      name: copy.cancelNamed('تصویر دوم'),
    });
    await expect(cancel).toBeFocused();
    await cancel.press('Enter');
    await expect(remove).toBeFocused();
    await expect(second.getByText(copy.primary)).toBeVisible();
    await remove.press('Enter');
    await second
      .getByRole('button', { name: copy.confirmNamed('تصویر دوم') })
      .press('Enter');
    await expect(first.getByText(copy.removed)).toBeVisible();
    await expect(
      first.getByRole('button', { name: copy.removeNamed('تصویر اول') }),
    ).toBeFocused();
    await expect(first.getByText(copy.primary)).toBeVisible();
    await expect(second).toHaveCount(0);
    await expect
      .poll(async () =>
        (
          await page.request.get(
            `/images/catalog/media/${storageKey.slice('uploads/'.length)}`,
          )
        ).status(),
      )
      .toBe(404);
  } finally {
    await pool.query('DELETE FROM audit_logs WHERE actor_user_id = $1', [
      adminId,
    ]);
    await pool.query('DELETE FROM products WHERE id = $1', [productId]);
    await pool.query('DELETE FROM categories WHERE id = $1', [categoryId]);
    await pool.query('DELETE FROM users WHERE id = $1', [adminId]);
    await pool.end();
  }
});
