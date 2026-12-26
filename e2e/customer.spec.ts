import { randomInt } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  authCopy,
  customerCopy,
  productCopy,
  uiCopy,
} from '../app/frontend/src/content/fa.ts';

const addressCopy = customerCopy.addresses;
const favoriteCopy = customerCopy.favorites;
const productPath = '/products/adult-cat-dry-food';
const addressesPath = '/account/addresses';
const dashboardViewports = [
  [320, 568],
  [375, 812],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1440, 900],
] as const;

async function openCustomerAccount(page: Page) {
  const mobile = '0985' + String(randomInt(10_000_000)).padStart(7, '0');
  const password = 'CustomerFixture2031!';
  await page.goto(addressesPath);
  await expect(page).toHaveURL('/login?returnTo=%2Faccount%2Faddresses');
  await page.getByRole('link', { name: authCopy.register.title }).click();
  await expect(page).toHaveURL('/register?returnTo=%2Faccount%2Faddresses');
  await page
    .getByRole('textbox', { name: authCopy.mobile, exact: true })
    .fill(mobile);
  await page.getByLabel(new RegExp(`^${authCopy.newPassword}`)).fill(password);
  await page.getByLabel(new RegExp(`^${authCopy.confirmation}`)).fill(password);
  await page.getByRole('button', { name: authCopy.register.submit }).click();
  await page.getByLabel(authCopy.code).fill('654321');
  await page.getByRole('button', { name: authCopy.verify.submit }).click();
  await page.getByRole('link', { name: authCopy.login.title }).click();
  await page.getByLabel(authCopy.identifier).fill(mobile);
  await page.getByLabel(new RegExp(`^${authCopy.password}`)).fill(password);
  await page
    .getByRole('button', { name: authCopy.login.submit, exact: true })
    .click();
  await expect(page).toHaveURL(addressesPath);
}

async function addAddress(page: Page, label: string) {
  await page.getByRole('button', { name: addressCopy.add }).click();
  await page.getByLabel(addressCopy.recipientName).fill('Customer Fixture');
  await page.getByLabel(addressCopy.mobile).fill('۰۹۱۲۰۰۰۰۲۰۰');
  await page.getByLabel(addressCopy.province).fill('Tehran');
  await page.getByLabel(addressCopy.city).fill('Tehran');
  await page.getByLabel(addressCopy.postalAddress).fill('Example Street 10');
  await page
    .getByLabel(addressCopy.postalCode, { exact: false })
    .fill('۰۰۰۰۰۰۰۰۰۰');
  await page.getByLabel(addressCopy.label).fill(label);
  await page.getByRole('button', { name: customerCopy.save }).click();
  await expect(page.getByRole('heading', { name: label })).toBeVisible();
}

test('updates the profile, manages delivery addresses and saves favorites', async ({
  page,
}, testInfo) => {
  await openCustomerAccount(page);
  await expect(page.getByText(addressCopy.empty)).toBeVisible();

  if (testInfo.project.name === 'desktop') {
    await test.step('keeps the postal code and address label aligned across viewport sizes', async () => {
      await page.getByRole('button', { name: addressCopy.add }).click();
      const postalCode = page.getByLabel(addressCopy.postalCode);
      const addressLabel = page.getByLabel(addressCopy.label);
      for (const [width, height] of dashboardViewports) {
        await page.setViewportSize({ width, height });
        const [postal, label] = await Promise.all([
          postalCode.boundingBox(),
          addressLabel.boundingBox(),
        ]);
        if (!postal || !label) throw new Error('Expected both address inputs.');
        expect(label.height).toBeCloseTo(postal.height);
        expect(label.width).toBeCloseTo(postal.width);
        if (width < 640) {
          expect(label.x).toBeCloseTo(postal.x);
          expect(label.y).toBeGreaterThan(postal.y + postal.height);
        } else {
          expect(postal.x).toBeGreaterThan(label.x + label.width);
          expect(label.y).toBeCloseTo(postal.y);
        }
        if (width === 320 || width === 1440) {
          await page.locator('main form').screenshot({
            path: testInfo.outputPath(`address-form-${width}.png`),
          });
        }
      }
      await page.getByRole('button', { name: uiCopy.close }).click();
    });
  }

  await addAddress(page, 'Home');
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: 'Home' })
      .getByText(addressCopy.default, { exact: true }),
  ).toBeVisible();
  await addAddress(page, 'Work');
  const home = page.getByRole('listitem').filter({ hasText: 'Home' });
  const work = page.getByRole('listitem').filter({ hasText: 'Work' });
  await work.getByRole('button', { name: addressCopy.makeDefault }).click();
  await expect(
    work.getByText(addressCopy.default, { exact: true }),
  ).toBeVisible();
  await expect(
    home.getByText(addressCopy.default, { exact: true }),
  ).toHaveCount(0);

  await work.getByRole('button', { name: addressCopy.edit }).click();
  await page.getByLabel(addressCopy.postalAddress).fill('Updated Avenue');
  await page.getByRole('button', { name: customerCopy.save }).click();
  await expect(
    work.getByText('Updated Avenue', { exact: false }),
  ).toBeVisible();
  await work.getByRole('button', { name: addressCopy.delete }).click();
  const confirm = page.getByRole('dialog', { name: addressCopy.delete });
  await expect(
    confirm.getByText(addressCopy.deleteConfirm('Work')),
  ).toBeVisible();
  await confirm.getByRole('button', { name: addressCopy.delete }).click();
  await expect(work).toHaveCount(0);
  await expect(
    home.getByText(addressCopy.default, { exact: true }),
  ).toBeVisible();

  const nav = page.getByRole('navigation', { name: customerCopy.navigation });
  const toggle = nav.getByRole('button');
  if (await toggle.isVisible()) {
    await expect(toggle).toContainText(addressCopy.title);
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await expect(
      nav.getByRole('link', { name: customerCopy.profile.title }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
  }
  await nav.getByRole('link', { name: customerCopy.profile.title }).click();
  await expect(page).toHaveURL('/account');
  await expect(
    page.getByText(customerCopy.profile.mobileVerified),
  ).toBeVisible();
  const username = 'dashboard-' + String(randomInt(10_000_000));
  await page.getByLabel(authCopy.username).fill(username);
  await page.getByRole('button', { name: customerCopy.save }).click();
  await expect(page.getByText(customerCopy.profile.saved)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(authCopy.username)).toHaveValue(username);

  if (testInfo.project.name === 'desktop') {
    for (const [width, height] of dashboardViewports) {
      await page.setViewportSize({ width, height });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (await toggle.isVisible()) await toggle.click();
      await expect(
        nav.getByRole('link', { name: customerCopy.profile.title }),
      ).toHaveAttribute('aria-current', 'page');
      await expect(
        nav.getByRole('link', { name: favoriteCopy.title }),
      ).toBeInViewport();
      if (width === 320 || width === 1440) {
        await page.screenshot({
          path: testInfo.outputPath(`dashboard-${width}.png`),
          fullPage: true,
        });
      }
      if (await toggle.isVisible()) await toggle.click();
    }
  }

  await page.goto(productPath);
  const title = await page.getByRole('heading', { level: 1 }).textContent();
  if (!title) throw new Error('Expected the product title.');
  const favoriteToggle = page.getByRole('button', {
    name: favoriteCopy.title,
    exact: true,
  });
  const heart = favoriteToggle.locator('svg');
  await expect(favoriteToggle).toBeEnabled();
  await expect(favoriteToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(heart).toHaveCSS('fill', 'none');
  await favoriteToggle.click();
  await expect(favoriteToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(heart).not.toHaveCSS('fill', 'none');
  if (testInfo.project.name === 'desktop') {
    await page.locator('.storefront-purchase-actions').screenshot({
      path: testInfo.outputPath('favorite-saved.png'),
    });
  }
  await favoriteToggle.click();
  await expect(favoriteToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(heart).toHaveCSS('fill', 'none');
  await favoriteToggle.click();
  await expect(favoriteToggle).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/account/favorites');
  await expect(nav).toBeVisible();
  if (await toggle.isVisible()) {
    await expect(toggle).toContainText(favoriteCopy.title);
    await toggle.click();
  }
  await expect(
    nav.getByRole('link', { name: favoriteCopy.title }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByRole('link', { name: title, exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: favoriteCopy.remove }).click();
  await expect(page.getByText(favoriteCopy.empty)).toBeVisible();
  await page.goto(productPath);
  await expect(favoriteToggle).toBeEnabled();
  await expect(favoriteToggle).toHaveAttribute('aria-pressed', 'false');
});

test('directs a guest favoriting a product through login with a safe return path', async ({
  page,
}) => {
  await page.goto(productPath);
  const favorite = page.getByRole('link', { name: productCopy.favorite });
  await expect(favorite).toHaveText('');
  await expect(favorite.locator('svg')).toHaveCSS('fill', 'none');
  await favorite.click();
  await expect(page).toHaveURL(
    '/login?returnTo=%2Fproducts%2Fadult-cat-dry-food',
  );
});
