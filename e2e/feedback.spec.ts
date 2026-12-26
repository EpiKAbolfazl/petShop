import { randomInt, randomUUID } from 'node:crypto';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { hashPassword } from '../app/backend/src/shared/security/password.ts';
import {
  adminCopy,
  authCopy,
  customerCopy,
  feedbackCopy,
  productCopy,
  reviewCopy,
} from '../app/frontend/src/content/fa.ts';

import { openTestPool } from './test-database.ts';

async function openAdminSection(page: Page, name: string) {
  const nav = page.getByRole('navigation', { name: adminCopy.navigation });
  const toggle = nav.getByRole('button');
  if (await toggle.isVisible()) await toggle.click();
  await nav.getByRole('link', { name, exact: true }).click();
}

async function checkFeedbackLayout(
  page: Page,
  testInfo: TestInfo,
  route: string,
) {
  const sizes = [
    [320, 568],
    [375, 812],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [1280, 800],
    [1440, 900],
  ] as const;
  const content =
    route === 'product'
      ? page.getByRole('region', { name: productCopy.reviews })
      : page.getByRole('main');
  if (testInfo.project.name === 'mobile') {
    await content.screenshot({
      path: testInfo.outputPath(`${route}-mobile.png`),
    });
    return;
  }
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    if (width === 320 || width === 1440) {
      await content.screenshot({
        path: testInfo.outputPath(`${route}-${width}.png`),
      });
    }
  }
}

test('submits pending feedback, publishes verified purchases, and manages comments and ratings', async ({
  page,
}, testInfo) => {
  const pool = openTestPool();
  const productId = randomUUID();
  const categoryId = randomUUID();
  try {
    await pool.query(
      'INSERT INTO categories(id, name, slug, sort_order) VALUES ($1::uuid, $2, $1::uuid::text, 9999)',
      [categoryId, 'Feedback Fixture'],
    );
    await pool.query(
      `INSERT INTO products(id, category_id, title, slug, price_amount, stock_quantity)
       VALUES ($1::uuid, $2, 'Feedback Fixture Product', $1::uuid::text, 12000, 2)`,
      [productId, categoryId],
    );

    const path = `/products/${productId}#reviews`;
    const mobile = '0986' + String(randomInt(10_000_000)).padStart(7, '0');
    const password = 'FeedbackFixture2031!';
    const userId = randomUUID();
    await pool.query(
      'INSERT INTO users (id, mobile, password_hash, mobile_verified_at) VALUES ($1, $2, $3, now())',
      [userId, mobile, await hashPassword(password)],
    );
    await page.goto(path);
    await page.getByRole('link', { name: reviewCopy.signIn }).click();
    await expect(page).toHaveURL(`/login?returnTo=${encodeURIComponent(path)}`);
    await page.getByLabel(authCopy.identifier).fill(mobile);
    await page.getByLabel(new RegExp(`^${authCopy.password}`)).fill(password);
    await page
      .getByRole('button', { name: authCopy.login.submit, exact: true })
      .click();
    await expect(page).toHaveURL(path);
    await expect(page.getByText(reviewCopy.deliveryRequired)).toBeVisible();
    await expect(
      page.getByRole('button', { name: reviewCopy.addRating }),
    ).toHaveCount(0);

    // Fulfillment is outside this browser journey. The test owns this order.
    await pool.query(
      `WITH delivered AS (
         INSERT INTO orders (
           customer_id, order_number, idempotency_key, status, subtotal_amount, total_amount,
           delivery_recipient_name, delivery_mobile, delivery_province, delivery_city,
           delivery_postal_address, delivery_postal_code
         )
         VALUES ($1, $2, $2, 'delivered', 12000, 12000,
           'Feedback Fixture', $3, 'Tehran', 'Tehran', 'Fixture Street 1', '0000000000')
         RETURNING id
       )
       INSERT INTO order_items (
         order_id, product_id, product_title, product_slug, quantity, unit_price_amount, line_total_amount
       )
       SELECT delivered.id, product.id, product.title, product.slug, 1, product.price_amount, product.price_amount
       FROM delivered CROSS JOIN products product WHERE product.id = $4`,
      [userId, randomUUID(), mobile, productId],
    );

    await page.reload();
    const reviews = page.getByRole('region', { name: productCopy.reviews });
    const ratingForm = reviews.locator('form').filter({
      has: page.getByRole('group', { name: reviewCopy.rating }),
    });
    const stars = reviews.getByRole('group', { name: reviewCopy.rating });
    const rate = reviews.getByRole('button', { name: reviewCopy.addRating });
    await expect(rate).toBeDisabled();
    await stars
      .getByRole('radio', { name: productCopy.ratingStars('۴') })
      .press('Space');
    await expect(rate).toBeEnabled();
    await rate.click();
    const ratingNotice = ratingForm.getByRole('status');
    await expect(ratingNotice).toHaveText(reviewCopy.savedRating);
    await expect(ratingNotice).toBeVisible();
    await expect(
      reviews.getByRole('meter', { name: productCopy.ratingStars('۴') }),
    ).toHaveAttribute('value', '1');
    await checkFeedbackLayout(page, testInfo, 'product');

    const comment = 'Verified fixture feedback.';
    const edited = `${reviewCopy.comment} (Edited).`;
    const editor = reviews.getByLabel(reviewCopy.comment);
    await expect(editor).toHaveAttribute('dir', 'auto');
    await editor.fill(edited);
    await expect(editor).toHaveCSS('direction', 'rtl');
    await editor.fill(comment);
    await expect(editor).toHaveCSS('direction', 'ltr');
    const submitted = page.waitForResponse(
      (result) =>
        new URL(result.url()).pathname === '/api/v1/users/me/comments' &&
        result.request().method() === 'POST',
    );
    await reviews.getByRole('button', { name: reviewCopy.addComment }).click();
    const created = await submitted;
    expect(created.status()).toBe(201);
    const {
      data: { id: commentId },
    } = await created.json();
    await expect(reviews.getByText(reviewCopy.savedComment)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(
      reviews.getByRole('link', { name: reviewCopy.manageComment }),
    ).toBeFocused();
    await expect(reviews.getByText(comment)).toHaveCount(0);
    const approved = await pool.query(
      `UPDATE comments SET status = 'approved', moderated_at = now(),
         moderated_by_user_id = (SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1)
       WHERE id = $1 AND user_id = $2`,
      [commentId, userId],
    );
    expect(approved.rowCount).toBe(1);
    await page.reload();
    await expect(reviews.getByText(comment)).toHaveCSS('direction', 'ltr');
    await expect(reviews.getByText(comment)).toBeVisible();
    await expect(reviews.getByText(productCopy.verifiedPurchase)).toBeVisible();

    await reviews.getByRole('link', { name: reviewCopy.manageComment }).click();
    await expect(page).toHaveURL('/account/feedback');
    await expect(
      page.getByText(reviewCopy.commentStatus.approved),
    ).toBeVisible();
    await expect(page.getByText(comment)).toHaveCSS('direction', 'ltr');
    await checkFeedbackLayout(page, testInfo, 'comments');
    await page
      .getByRole('button', { name: reviewCopy.editComment })
      .press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(reviewCopy.editNotice)).toBeVisible();
    await dialog.getByLabel(reviewCopy.comment).fill(edited);
    await dialog.getByRole('button', { name: customerCopy.save }).click();
    await expect(page.getByText(reviewCopy.savedComment)).toBeVisible();
    await expect(
      page.getByText(reviewCopy.commentStatus.pending),
    ).toBeVisible();
    await expect(page.getByText(edited)).toHaveCSS('direction', 'rtl');
    await expect(page.getByText(edited)).toBeVisible();

    await page
      .getByRole('link', { name: reviewCopy.ratings, exact: true })
      .click();
    await expect(page).toHaveURL('/account/feedback/ratings');
    await expect(page.getByText(productCopy.ratingStars('۴'))).toBeVisible();
    await checkFeedbackLayout(page, testInfo, 'ratings');
    await page.getByRole('button', { name: reviewCopy.editRating }).click();
    await dialog
      .getByRole('radio', { name: productCopy.ratingStars('۵') })
      .press('Space');
    await dialog.getByRole('button', { name: customerCopy.save }).click();
    await expect(page.getByText(reviewCopy.savedRating)).toBeVisible();
    await expect(page.getByText(productCopy.ratingStars('۵'))).toBeVisible();
    await page.getByRole('link', { name: 'Feedback Fixture Product' }).click();
    await expect(page).toHaveURL(path);
    await expect(
      reviews.getByRole('meter', { name: productCopy.ratingStars('۵') }),
    ).toHaveAttribute('value', '1');
    await expect(reviews.getByText(edited)).toHaveCount(0);

    await reviews.getByRole('link', { name: reviewCopy.manageComment }).click();
    await page.getByRole('button', { name: reviewCopy.deleteComment }).click();
    await dialog
      .getByRole('button', { name: reviewCopy.deleteComment })
      .press('Enter');
    await expect(page.getByText(reviewCopy.deletedComment)).toBeVisible();
    await expect(page.getByText(reviewCopy.noComments)).toBeVisible();
    await expect(
      page.getByRole('heading', { name: reviewCopy.title }),
    ).toBeFocused();
  } finally {
    try {
      await pool.query(
        'UPDATE categories SET is_active = false WHERE id = $1',
        [categoryId],
      );
    } finally {
      await pool.end();
    }
  }
});

test('administrator approves, hides, and rejects comments from the review queue', async ({
  page,
}, testInfo) => {
  const pool = openTestPool();
  const productId = randomUUID();
  const categoryId = randomUUID();
  const adminId = randomUUID();
  const customers = [randomUUID(), randomUUID()];
  const mobile = '0986' + String(randomInt(10_000_000)).padStart(7, '0');
  const password = 'ModerationFixture2031!';
  const title = `Moderation Fixture ${productId.slice(0, 8)}`;
  const publishedContent = 'Verified purchase for review.';
  const rejectedContent = 'Second comment for review.';
  try {
    await pool.query(
      'INSERT INTO categories(id, name, slug, sort_order) VALUES ($1::uuid, $2, $1::uuid::text, 9999)',
      [categoryId, 'Moderation Fixture'],
    );
    await pool.query(
      `INSERT INTO products(id, category_id, title, slug, price_amount, stock_quantity)
       VALUES ($1::uuid, $2, $3, $1::uuid::text, 12000, 2)`,
      [productId, categoryId, title],
    );
    await pool.query(
      `INSERT INTO users (id, mobile, password_hash, role, mobile_verified_at)
       VALUES ($1, $2, $3, 'admin', now()),
              ($4, $5, 'non-login-moderation-fixture', 'customer', now()),
              ($6, $7, 'non-login-moderation-fixture', 'customer', now())`,
      [
        adminId,
        mobile,
        await hashPassword(password),
        customers[0],
        '0986' + String(randomInt(10_000_000)).padStart(7, '0'),
        customers[1],
        '0986' + String(randomInt(10_000_000)).padStart(7, '0'),
      ],
    );
    await pool.query(
      `INSERT INTO comments (product_id, user_id, content, is_verified_purchase)
       VALUES ($1, $2, $3, true), ($1, $4, $5, false)`,
      [
        productId,
        customers[0],
        publishedContent,
        customers[1],
        rejectedContent,
      ],
    );

    let overviewRequests = 0;
    const overviewApi = '**/api/v1/admin/overview';
    await page.route(overviewApi, (route) => {
      overviewRequests += 1;
      return route.abort('failed');
    });
    const returnPath = `/admin/comments?status=approved&product=${productId}&page=2`;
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
    await expect(
      page.getByRole('heading', { name: adminCopy.comments }),
    ).toBeVisible();
    const productFilter = page.getByLabel(adminCopy.searchProduct);
    const statusFilter = page.getByRole('combobox', { name: adminCopy.status });
    await expect(productFilter).toHaveValue(productId);
    await expect(statusFilter).toHaveValue('approved');
    const emptyResult = page
      .getByRole('status')
      .filter({ hasText: adminCopy.noComments });
    await expect(emptyResult).toBeVisible();
    expect(overviewRequests).toBe(0);

    await openAdminSection(page, adminCopy.overview);
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      feedbackCopy.error.description,
    );
    expect(overviewRequests).toBeGreaterThan(0);
    await openAdminSection(page, adminCopy.comments);
    await expect(page).toHaveURL('/admin/comments');

    await productFilter.fill(`No result for ${productId}`);
    await productFilter.press('Enter');
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('product') === `No result for ${productId}`,
    );
    await expect(emptyResult).toBeVisible();
    await expect(productFilter).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL('/admin/comments');
    await expect(productFilter).toHaveValue('');
    await expect(statusFilter).toHaveValue('pending');
    await productFilter.fill(title);
    await productFilter.press('Enter');
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: adminCopy.commentResults('۲') }),
    ).toBeAttached();
    await expect(productFilter).toBeFocused();
    await page.unroute(overviewApi);

    const published = page
      .getByRole('row')
      .filter({ hasText: publishedContent });
    const rejected = page.getByRole('row').filter({ hasText: rejectedContent });
    await expect(
      published.getByText(productCopy.verifiedPurchase, { exact: true }),
    ).toBeVisible();
    await expect(
      rejected.getByText(adminCopy.unverifiedPurchase, { exact: true }),
    ).toBeVisible();
    await checkFeedbackLayout(page, testInfo, 'admin-comments');
    await published
      .getByRole('button', { name: adminCopy.actions.approved })
      .press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(publishedContent)).toBeVisible();
    await dialog
      .getByLabel(adminCopy.reason)
      .fill('Verified fixture moderation.');
    await dialog
      .getByRole('button', { name: adminCopy.actions.approved })
      .click();
    await expect(page.getByText(adminCopy.saved.approved)).toBeFocused();
    await expect(published).toHaveCount(0);

    await rejected
      .getByRole('button', { name: adminCopy.actions.rejected })
      .click();
    await dialog
      .getByRole('button', { name: adminCopy.actions.rejected })
      .click();
    await expect(page.getByText(adminCopy.saved.rejected)).toBeVisible();
    await expect(page.getByText(adminCopy.noComments)).toBeVisible();

    const storefront = await page.context().newPage();
    const productPath = `/products/${productId}#reviews`;
    await storefront.goto(productPath);
    await expect(storefront.getByText(publishedContent)).toBeVisible();
    await expect(storefront.getByText(rejectedContent)).toHaveCount(0);

    await statusFilter.selectOption('approved');
    await page.getByRole('button', { name: adminCopy.applyFilters }).click();
    await expect(
      published.getByText('Verified fixture moderation.'),
    ).toBeVisible();
    await published
      .getByRole('button', { name: adminCopy.actions.hidden })
      .click();
    await expect(
      dialog.getByText(adminCopy.confirmations.hidden(title)),
    ).toBeVisible();
    await dialog
      .getByRole('button', { name: adminCopy.actions.hidden })
      .click();
    await expect(page.getByText(adminCopy.saved.hidden)).toBeVisible();
    await storefront.reload();
    await expect(storefront.getByText(publishedContent)).toHaveCount(0);
    await storefront.close();

    await openAdminSection(page, adminCopy.overview);
    await expect(
      page.getByRole('heading', { name: adminCopy.overview }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('listitem')
        .filter({ hasText: title })
        .getByText(reviewCopy.commentStatus.hidden, { exact: true }),
    ).toBeVisible();
    await checkFeedbackLayout(page, testInfo, 'admin-overview');
    await page.getByRole('button', { name: authCopy.account.signOut }).click();
    await expect(page).toHaveURL('/login?returnTo=%2Fadmin');
  } finally {
    try {
      await pool.query(
        'UPDATE categories SET is_active = false WHERE id = $1',
        [categoryId],
      );
    } finally {
      await pool.end();
    }
  }
});
