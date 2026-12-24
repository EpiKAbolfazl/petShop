import { randomInt, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { hashPassword } from '../app/backend/src/shared/security/password.ts';
import {
  adminCopy,
  adminProductCopy,
  authCopy,
  customerCopy,
} from '../app/frontend/src/content/fa.ts';
import { openTestPool } from './test-database.ts';

const copy = adminProductCopy;

test('administrator creates, edits, deactivates and restores a product from the catalog dashboard', async ({
  page,
}, testInfo) => {
  const pool = openTestPool();
  const categoryId = randomUUID();
  const adminId = randomUUID();
  const mobile = '0984' + String(randomInt(10_000_000)).padStart(7, '0');
  const password = 'CatalogFixture2031!';
  const slug = `fixture-${randomUUID()}`;
  const category = `Product Fixture ${categoryId.slice(0, 8)}`;
  const title = 'ظرف استیل آزمایشی';
  const renamed = 'LongProductName'.repeat(12) + 'مدل‌جدید';
  const returnPath = `/admin/products?q=${slug}`;
  const storefront = `/products/${slug}`;

  try {
    await pool.query(
      'INSERT INTO categories(id, name, slug, sort_order) VALUES ($1::uuid, $2, $1::uuid::text, 9999)',
      [categoryId, category],
    );
    await pool.query(
      `INSERT INTO users (id, mobile, password_hash, role, mobile_verified_at)
       VALUES ($1, $2, $3, 'admin', now())`,
      [adminId, mobile, await hashPassword(password)],
    );

    await page.goto(returnPath);
    await expect(page).toHaveURL(
      `/login?returnTo=${encodeURIComponent(returnPath)}`,
    );
    await page.getByLabel(authCopy.identifier).fill(mobile);
    await page.getByLabel(new RegExp(`^${authCopy.password}`)).fill(password);
    await page
      .getByRole('button', { name: authCopy.login.submit, exact: true })
      .click();
    await expect(page).toHaveURL(returnPath);
    await expect(page.getByRole('heading', { name: copy.title })).toBeVisible();
    await expect(page.getByText(copy.empty)).toBeVisible();

    await page.getByRole('button', { name: copy.add, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(copy.productName).fill(title);
    await dialog.getByLabel(copy.slug, { exact: false }).fill(slug);
    await dialog
      .getByRole('combobox', { name: copy.category })
      .selectOption(categoryId);
    await dialog.getByLabel(copy.description).fill('توضیح محصول آزمایشی');
    await dialog.getByLabel(copy.price).fill('۱۲٬۵۰');
    await dialog.getByLabel(copy.stock).fill('۴');
    await dialog.getByRole('button', { name: copy.add, exact: true }).click();
    await expect(dialog.getByText(copy.invalidPrice)).toBeVisible();
    await expect(dialog.getByLabel(copy.price)).toBeFocused();
    await dialog.getByLabel(copy.price).fill('۱۲٬۵۰۰');
    await dialog.getByRole('button', { name: copy.add, exact: true }).click();
    await expect(page.getByText(copy.created)).toBeFocused();
    const row = page.getByRole('row').filter({ hasText: slug });
    await expect(row.getByText(title)).toBeVisible();
    await expect(
      row.getByRole('cell', { name: copy.status.active, exact: true }),
    ).toBeVisible();
    expect((await page.request.get(storefront)).status()).toBe(200);

    if (testInfo.project.name === 'desktop') {
      const sizes = [
        [320, 568],
        [375, 812],
        [430, 932],
        [768, 1024],
        [1024, 768],
        [1280, 800],
        [1440, 900],
      ] as const;
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width);
        if (width === 320 || width === 1440) {
          await page
            .getByRole('main')
            .screenshot({ path: testInfo.outputPath(`products-${width}.png`) });
        }
      }
    }

    await row.getByRole('button', { name: copy.edit }).click();
    await expect(dialog.getByLabel(copy.price)).toHaveValue('12500');
    await expect(dialog.getByLabel(copy.stock)).toHaveValue('4');
    await dialog.getByLabel(copy.productName).fill(renamed);
    await dialog.getByLabel(copy.price).fill('15000');
    const descriptionDraft = 'Draft description retained for comparison';
    const serverDescription = 'Description saved by another editor';
    await dialog.getByLabel(copy.description).fill(descriptionDraft);
    await pool.query(
      'UPDATE products SET stock_quantity = 6, description = $1 WHERE slug = $2 AND category_id = $3',
      [serverDescription, slug, categoryId],
    );
    await dialog.getByRole('button', { name: customerCopy.save }).click();
    await expect(dialog.getByText(copy.changed)).toBeVisible();
    await dialog.getByRole('button', { name: copy.reload }).click();
    await expect(dialog.getByText(copy.draftRecovered)).toBeFocused();
    await expect(dialog.getByLabel(copy.productName)).toHaveValue(renamed);
    await expect(dialog.getByLabel(copy.price)).toHaveValue('15000');
    await expect(dialog.getByLabel(copy.stock)).toHaveValue('6');
    await expect(dialog.getByLabel(copy.description)).toHaveValue(
      serverDescription,
    );
    await dialog.getByText(copy.draftConflicts, { exact: true }).click();
    await expect(dialog.getByText(descriptionDraft)).toBeVisible();
    await dialog.getByLabel(copy.stock).fill('8');
    await dialog.getByRole('button', { name: customerCopy.save }).click();
    await expect(page.getByText(copy.updated)).toBeFocused();
    await expect(row.getByText(renamed)).toBeVisible();
    await expect(row.getByText(/۱۵٬۰۰۰/)).toBeVisible();

    const originalViewport = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 568 });
    async function checkConfirmation(message: string) {
      await expect(dialog).toHaveAccessibleDescription(
        `«${renamed}» ${message}`,
      );
      await expect(dialog.locator('bdi')).toHaveText(renamed);
      await expect(dialog.locator('bdi')).toHaveCSS('direction', 'ltr');
      await expect
        .poll(() =>
          dialog.evaluate(
            (element) => element.scrollWidth - element.clientWidth,
          ),
        )
        .toBeLessThanOrEqual(1);
    }

    const deactivate = row.getByRole('button', { name: copy.deactivate });
    await deactivate.press('Enter');
    await checkConfirmation(copy.confirmDeactivate);
    await page.keyboard.press('Escape');
    await expect(deactivate).toBeFocused();
    await deactivate.click();
    await dialog.getByRole('button', { name: copy.deactivate }).click();
    await expect(page.getByText(copy.deactivated)).toBeFocused();
    await expect(
      row.getByRole('cell', { name: copy.status.inactive, exact: true }),
    ).toBeVisible();
    expect((await page.request.get(storefront)).status()).toBe(404);

    const filter = page.getByRole('combobox', { name: adminCopy.status });
    await filter.selectOption('inactive');
    await page.getByRole('button', { name: adminCopy.applyFilters }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('status') === 'inactive',
    );
    await row.getByRole('button', { name: copy.restore }).click();
    await checkConfirmation(copy.confirmRestore);
    await dialog.getByRole('button', { name: copy.restore }).click();
    await expect(page.getByText(copy.restored)).toBeFocused();
    await expect(page.getByText(copy.empty)).toBeVisible();
    expect((await page.request.get(storefront)).status()).toBe(200);
    await page.setViewportSize(originalViewport);

    await filter.selectOption('active');
    await page.getByRole('button', { name: adminCopy.applyFilters }).click();
    await expect(row.getByText(renamed)).toBeVisible();
    await expect(
      row.getByRole('cell', { name: copy.status.active, exact: true }),
    ).toBeVisible();
    await page.setViewportSize({ width: 320, height: 568 });
    const remove = row.getByRole('button', { name: copy.delete, exact: true });
    await remove.press('Enter');
    await checkConfirmation(`${copy.confirmDelete} ${copy.deleteDetails}`);
    await dialog.getByRole('button', { name: copy.cancelDelete }).click();
    await expect(remove).toBeFocused();
    expect((await page.request.get(storefront)).status()).toBe(200);

    await remove.click();
    await dialog
      .getByRole('button', { name: copy.delete, exact: true })
      .click();
    await expect(page.getByText(copy.deleted, { exact: true })).toBeFocused();
    await expect(page.getByText(copy.empty)).toBeVisible();
    expect((await page.request.get(storefront)).status()).toBe(404);

    await filter.selectOption('deleted');
    await page.getByRole('button', { name: adminCopy.applyFilters }).click();
    await expect(
      row.getByRole('cell', { name: copy.status.deleted, exact: true }),
    ).toBeVisible();
    await expect(remove).toHaveCount(0);
    await row.getByRole('button', { name: copy.restore }).click();
    await dialog.getByRole('button', { name: copy.restore }).click();
    await expect(page.getByText(copy.restored)).toBeFocused();
    expect((await page.request.get(storefront)).status()).toBe(200);
  } finally {
    try {
      await pool.query('DELETE FROM audit_logs WHERE actor_user_id = $1', [
        adminId,
      ]);
      await pool.query('DELETE FROM products WHERE category_id = $1', [
        categoryId,
      ]);
      await pool.query('DELETE FROM categories WHERE id = $1', [categoryId]);
      await pool.query('DELETE FROM users WHERE id = $1', [adminId]);
    } finally {
      await pool.end();
    }
  }
});
