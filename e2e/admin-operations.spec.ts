import { randomInt, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { hashPassword } from '../app/backend/src/shared/security/password.ts';
import {
  adminOperationsCopy as copy,
  adminProductCopy as product,
  adminCopy,
  authCopy,
  customerCopy,
  orderCopy,
  uiCopy,
} from '../app/frontend/src/content/fa.ts';
import { openTestPool } from './test-database.ts';

test('administrator handles categories, customer status, orders and audit logs', async ({
  page,
}, testInfo) => {
  const pool = openTestPool();
  const adminId = randomUUID(),
    customerId = randomUUID(),
    orderId = randomUUID();
  const mobile = '0983' + String(randomInt(10_000_000)).padStart(7, '0');
  const customerMobile =
    '0982' + String(randomInt(10_000_000)).padStart(7, '0');
  const password = 'AdminOperationsFixture2031!';
  const slug = 'operations-' + randomUUID();
  const name = 'Category ' + slug;
  const orderNumber = 'PS-' + orderId.replaceAll('-', '').toUpperCase();
  const categoryPath = '/admin/categories?q=' + slug;
  try {
    await pool.query(
      `INSERT INTO users(id,mobile,password_hash,role,mobile_verified_at) VALUES ($1,$2,$3,'admin',now()),($4,$5,$3,'customer',now())`,
      [
        adminId,
        mobile,
        await hashPassword(password),
        customerId,
        customerMobile,
      ],
    );
    await pool.query(
      `INSERT INTO orders(id,order_number,customer_id,idempotency_key,subtotal_amount,total_amount,delivery_recipient_name,delivery_mobile,delivery_province,delivery_city,delivery_postal_address,delivery_postal_code) VALUES($1,$2,$3,$1::uuid::text,0,0,'Fixture Recipient',$4,'Tehran','Tehran','Fixture Address','0000000000')`,
      [orderId, orderNumber, customerId, customerMobile],
    );
    await page.goto(categoryPath);
    await expect(page).toHaveURL(
      '/login?returnTo=' + encodeURIComponent(categoryPath),
    );
    await page.getByLabel(authCopy.identifier).fill(mobile);
    await page.getByLabel(new RegExp('^' + authCopy.password)).fill(password);
    await page
      .getByRole('button', { name: authCopy.login.submit, exact: true })
      .click();
    await expect(page).toHaveURL(categoryPath);
    await page.getByRole('button', { name: copy.createCategory }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(copy.categoryName).fill(name);
    await dialog.getByLabel(product.slug, { exact: false }).fill(slug);
    const sortOrder = dialog.getByLabel(copy.sortOrder);
    await sortOrder.fill('invalid');
    await dialog.getByRole('button', { name: customerCopy.save }).click();
    await expect(sortOrder).toBeFocused();
    await expect(sortOrder).toHaveAttribute('aria-invalid', 'true');
    await sortOrder.fill('۳');
    await dialog.getByRole('button', { name: customerCopy.save }).click();
    await expect(page.getByText(copy.saved, { exact: true })).toBeFocused();
    const row = page.getByRole('row').filter({ hasText: slug });
    await expect(row).toBeVisible();
    const deactivate = row.getByRole('button', { name: product.deactivate });
    await deactivate.press('Enter');
    await expect(dialog).toHaveAccessibleDescription(new RegExp(name));
    await expect(
      dialog.getByRole('button', { name: uiCopy.close }),
    ).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(
      dialog.getByRole('button', { name: uiCopy.cancel }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(deactivate).toBeFocused();
    await deactivate.press('Enter');
    await expect(dialog.getByText(name, { exact: true })).toBeVisible();
    await expect(dialog.getByText(copy.noActiveProducts)).toBeVisible();
    await dialog.getByRole('button', { name: product.deactivate }).click();
    await expect(
      row.getByRole('cell', { name: product.status.inactive, exact: true }),
    ).toBeVisible();
    await row.getByRole('button', { name: product.restore }).click();
    await dialog.getByRole('button', { name: product.restore }).click();
    await expect(
      row.getByRole('button', { name: product.deactivate }),
    ).toBeVisible();
    await row.getByRole('button', { name: product.delete }).click();
    await dialog.getByRole('button', { name: product.delete }).click();
    await expect(
      row.getByRole('cell', { name: product.status.deleted, exact: true }),
    ).toBeVisible();

    await page.goto('/admin/users?q=' + customerId);
    const userRow = page.getByRole('row').filter({ hasText: customerId });
    await userRow.getByRole('button', { name: copy.suspend }).click();
    await dialog.getByRole('button', { name: copy.suspend }).click();
    await expect(
      userRow.getByRole('button', { name: copy.reactivate }),
    ).toBeVisible();
    await userRow.getByRole('button', { name: copy.reactivate }).click();
    await dialog.getByRole('button', { name: copy.reactivate }).click();
    await expect(
      userRow.getByRole('button', { name: copy.suspend }),
    ).toBeVisible();

    await page.goto('/admin/orders?q=' + orderNumber);
    await page.getByRole('link', { name: orderCopy.view(orderNumber) }).click();
    await page.getByRole('button', { name: copy.changeStatus }).click();
    await dialog.getByLabel(copy.nextStatus).selectOption('confirmed');
    await dialog.getByRole('button', { name: copy.changeStatus }).click();
    await expect(page.getByText(copy.saved, { exact: true })).toBeFocused();
    await page.getByRole('button', { name: copy.changeStatus }).click();
    await dialog.getByLabel(copy.nextStatus).selectOption('cancelled');
    await expect(
      dialog.getByRole('button', { name: copy.changeStatus }),
    ).toBeDisabled();
    await dialog.getByLabel(copy.reason).fill('Fixture cancellation');
    await dialog.getByRole('button', { name: copy.changeStatus }).click();
    await expect(page.getByText(copy.terminalOrder)).toBeVisible();
    const auditPath =
      '/admin/audit-logs?action=order.status_changed&actor=' +
      adminId +
      '&resource=order&resourceId=' +
      orderId;
    await page.goto(auditPath);
    const auditRows = page
      .getByRole('row')
      .filter({ hasText: 'order.status_changed' });
    await expect(auditRows).toHaveCount(2);
    await expect(auditRows.first().locator('time')).toContainText(
      /[۰-۹]{1,2}:[۰-۹]{2}:[۰-۹]{2}/,
    );
    const startDate = page.getByLabel(copy.from);
    const endDate = page.getByLabel(copy.to);
    await startDate.fill('2030-01-02');
    await endDate.fill('2030-01-01');
    await page.getByRole('button', { name: adminCopy.applyFilters }).click();
    await expect(endDate).toBeFocused();
    await expect(endDate).toHaveAccessibleDescription(copy.dateRangeError);
    await expect(page).toHaveURL(auditPath);
    await page.goto(auditPath + '&page=2');
    await expect(page.getByText(copy.emptyPage)).toBeVisible();
    await page.getByRole('link', { name: customerCopy.backToList }).click();
    await expect(page).toHaveURL(auditPath);
    await endDate.fill('2000-01-01');
    const applyFilters = page.getByRole('button', {
      name: adminCopy.applyFilters,
    });
    await applyFilters.press('Enter');
    await expect(page).toHaveURL(auditPath + '&to=2000-01-01');
    await expect(page.getByText(copy.empty, { exact: true })).toBeVisible();
    await expect(applyFilters).toBeFocused();
    if (testInfo.project.name === 'desktop') {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const [section, path, ready] of [
        ['categories', categoryPath, row],
        ['users', '/admin/users?q=' + customerId, userRow],
        [
          'orders',
          '/admin/orders?q=' + orderNumber,
          page.getByRole('row').filter({ hasText: orderNumber }),
        ],
        [
          'order-details',
          '/admin/orders/' + orderId,
          page.getByText(copy.terminalOrder),
        ],
        ['audit-logs', auditPath, auditRows.first()],
      ] as const) {
        await page.goto(path);
        await expect(
          page.getByRole('main').getByRole('heading', { level: 1 }),
        ).toBeVisible();
        await expect(ready).toBeVisible();
        for (const [width, height] of [
          [320, 568],
          [375, 812],
          [430, 932],
          [768, 1024],
          [1024, 768],
          [1280, 800],
          [1440, 900],
          [812, 375],
        ] as const) {
          await page.setViewportSize({ width, height });
          await expect
            .poll(() =>
              page.evaluate(() => document.documentElement.scrollWidth),
            )
            .toBeLessThanOrEqual(width);
          await ready.scrollIntoViewIfNeeded();
          await page.screenshot({
            path: testInfo.outputPath(`${section}-${width}.png`),
          });
        }
      }
    }
  } finally {
    try {
      await pool.query('DELETE FROM audit_logs WHERE actor_user_id=$1', [
        adminId,
      ]);
      await pool.query('DELETE FROM order_status_history WHERE order_id=$1', [
        orderId,
      ]);
      await pool.query('DELETE FROM orders WHERE id=$1', [orderId]);
      await pool.query('DELETE FROM categories WHERE slug=$1', [slug]);
      await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [
        [adminId, customerId],
      ]);
    } finally {
      await pool.end();
    }
  }
});
