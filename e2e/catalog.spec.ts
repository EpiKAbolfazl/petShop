import { expect, test, type Page } from '@playwright/test';
import {
  catalogCopy,
  categoryCopy,
  homeCopy,
  productCopy,
  uiCopy,
} from '../app/frontend/src/content/fa.ts';

const productPath = '/products/adult-cat-dry-food';
const categoryPath = '/categories/cat-food';
const referenceViewports = [
  [320, 568],
  [375, 812],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1440, 900],
] as const;

async function expectCanonical(page: Page, path: string) {
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new URL(path, page.url()).href,
  );
}

async function structuredData(page: Page) {
  await expect(
    page.locator('script[type="application/ld+json"]').first(),
  ).toBeAttached();
  return (
    await page.locator('script[type="application/ld+json"]').allTextContents()
  ).map((value): unknown => JSON.parse(value));
}

test('supports keyboard navigation through the mobile menu and homepage FAQ', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const skip = page.getByRole('link', { name: uiCopy.skipNavigation });
  const menu = page.getByRole('button', { name: homeCopy.mobileNavigation });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(menu).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: homeCopy.mobileNavigation });
  const close = dialog.getByRole('button', { name: uiCopy.close });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(
    dialog.getByRole('link', { name: homeCopy.guide }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');

  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('#storefront-main')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page
      .getByRole('main')
      .getByRole('link', { name: homeCopy.viewProducts })
      .first(),
  ).toBeFocused();

  const faq = page.getByRole('region', { name: homeCopy.faq });
  const [first, second] = homeCopy.faqItems;
  const firstQuestion = faq.locator('summary').filter({ hasText: first.title });
  const secondQuestion = faq
    .locator('summary')
    .filter({ hasText: second.title });
  await firstQuestion.press('Space');
  await expect(firstQuestion).toHaveAttribute('aria-expanded', 'true');
  expect(
    await firstQuestion.evaluate(
      (question) => getComputedStyle(question, '::after').transitionDuration,
    ),
  ).toBe('0s');
  await expect(faq.locator('#faq-' + first.id)).toBeVisible();
  await secondQuestion.press('Enter');
  await expect(secondQuestion).toHaveAttribute('aria-expanded', 'true');
  await expect(firstQuestion).toHaveAttribute('aria-expanded', 'false');
});

test('keeps the home and catalog usable across the reference viewports', async ({
  page,
}, testInfo) => {
  const viewports =
    testInfo.project.name === 'desktop'
      ? ([...referenceViewports, [812, 375]] as const)
      : ([
          [375, 812],
          [812, 375],
        ] as const);

  for (const [path, name] of [
    ['/', 'home'],
    ['/products', 'catalog'],
    [categoryPath, 'category'],
  ] as const) {
    await page.goto(path);
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1 }),
    ).toBeVisible();
    if (path === '/') {
      await expect(
        page
          .getByRole('region', { name: homeCopy.categories })
          .getByRole('link')
          .first(),
      ).toBeVisible();
    } else {
      await expect(
        page
          .getByRole('main')
          .getByRole('heading', { level: 2 })
          .locator('.storefront-product-link')
          .first(),
      ).toBeVisible();
      const priorityImage = page.locator(
        '.storefront-product-image img[fetchpriority="high"]',
      );
      await expect(priorityImage).toHaveCount(1);
      await expect(priorityImage).toHaveAttribute('loading', 'eager');
    }
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
      const card = page
        .locator(path === '/' ? '.storefront-category' : '.storefront-product')
        .first();
      await expect
        .poll(() =>
          card.evaluate((element) => element.getBoundingClientRect().width),
        )
        .toBeLessThanOrEqual(path === '/' ? 200 : 240);
      await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(
        page
          .getByRole('banner')
          .getByRole('searchbox', { name: homeCopy.search }),
      ).toBeInViewport();
      if (width === 1024) {
        const links = page
          .getByRole('navigation', { name: homeCopy.primaryNavigation })
          .getByRole('link');
        const rows = await links.evaluateAll((elements) =>
          elements.map((element) => {
            const { top, bottom } = element.getBoundingClientRect();
            return { top, bottom };
          }),
        );
        expect(
          Math.max(...rows.map(({ bottom }) => bottom)) -
            Math.min(...rows.map(({ top }) => top)),
        ).toBeLessThanOrEqual(45);
      }
      await page.screenshot({
        path: testInfo.outputPath(`${name}-${width}.png`),
      });
    }
  }
});

test('opens a catalog product from the homepage through its category', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page
    .getByRole('region', { name: homeCopy.categories })
    .locator('a[href="/categories/cats"]')
    .click();
  await expect(page).toHaveURL('/categories/cats');
  await page
    .getByRole('navigation', { name: categoryCopy.children })
    .locator(`a[href="${categoryPath}"]`)
    .click();
  await expect(page).toHaveURL(categoryPath);
  const product = page.getByRole('main').locator(`a[href="${productPath}"]`);
  const title = await product.innerText();
  const preview = page.getByRole('button', {
    name: homeCopy.previewLabel(title),
  });
  await preview.click();
  const dialog = page.getByRole('dialog', { name: title });
  await expect(
    dialog.getByRole('link', { name: homeCopy.productDetails }),
  ).toHaveAttribute('href', productPath);
  await page.keyboard.press('Escape');
  await expect(preview).toBeFocused();
  await product.click();
  await expect(page).toHaveURL(productPath);

  await expect(
    page.getByRole('region', { name: productCopy.gallery }).getByRole('img'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: productCopy.description }),
  ).toBeVisible();
  await expect(
    page.getByText(productCopy.verifiedPurchase, { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(5);
  await expect(
    page.getByRole('link', { name: productCopy.addToCart }),
  ).toHaveAttribute('href', '/login?returnTo=%2Fproducts%2Fadult-cat-dry-food');
  await expectCanonical(page, productPath);
  expect(await structuredData(page)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        '@type': 'Product',
        offers: expect.objectContaining({
          price: '4850000',
          priceCurrency: 'IRR',
        }),
        aggregateRating: expect.objectContaining({
          ratingCount: 1,
          ratingValue: 5,
        }),
      }),
      expect.objectContaining({ '@type': 'BreadcrumbList' }),
    ]),
  );
});

test('changes quantity one at a time and keeps the purchase controls aligned', async ({
  page,
}, testInfo) => {
  await page.goto('/products/dog-play-ball');
  const quantity = page.getByRole('group', { name: productCopy.quantity });
  const count = quantity.getByRole('status', { name: productCopy.quantity });
  const increase = quantity.getByRole('button', {
    name: productCopy.increaseQuantity,
  });
  const decrease = quantity.getByRole('button', {
    name: productCopy.decreaseQuantity,
  });
  const format = new Intl.NumberFormat('fa-IR');
  const cart = page.getByRole('link', { name: productCopy.addToCart });
  const favorite = page.getByRole('link', { name: productCopy.favorite });
  await expect(favorite).toBeVisible();
  await expect(count).toHaveText(format.format(1));
  await expect(decrease).toBeDisabled();
  await increase.click();
  await expect(count).toHaveText(format.format(2));
  await increase.press('Enter');
  await expect(count).toHaveText(format.format(3));
  await decrease.click();
  await expect(count).toHaveText(format.format(2));
  await decrease.press('Space');
  await expect(count).toHaveText(format.format(1));
  await expect(decrease).toBeDisabled();
  const viewports =
    testInfo.project.name === 'desktop'
      ? referenceViewports
      : ([[375, 812]] as const);

  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    const [quantityBox, cartBox, favoriteBox] = await Promise.all([
      quantity.boundingBox(),
      cart.boundingBox(),
      favorite.boundingBox(),
    ]);
    if (!quantityBox || !cartBox || !favoriteBox) {
      throw new Error('Expected all three product controls.');
    }

    expect(cartBox.height).toBeCloseTo(quantityBox.height);
    expect(favoriteBox.height).toBeCloseTo(quantityBox.height);
    if (width >= 1280) {
      expect(cartBox.y).toBeCloseTo(quantityBox.y);
      expect(favoriteBox.y).toBeCloseTo(quantityBox.y);
      expect(quantityBox.x).toBeGreaterThan(cartBox.x);
      expect(cartBox.x).toBeGreaterThan(favoriteBox.x);
    } else {
      expect(cartBox.x).toBeCloseTo(quantityBox.x);
      expect(favoriteBox.x).toBeCloseTo(quantityBox.x);
      expect(cartBox.y).toBeGreaterThan(quantityBox.y + quantityBox.height);
      expect(favoriteBox.y).toBeGreaterThan(cartBox.y + cartBox.height);
    }
    if (width === 320 || width === 1440) {
      await page.locator('.storefront-purchase-actions').screenshot({
        path: testInfo.outputPath(`purchase-actions-${width}.png`),
      });
    }
  }
});

test('keeps search and filters in the URL and recovers from no results', async ({
  page,
}) => {
  await page.goto('/');
  const header = page.getByRole('banner');
  await header
    .getByRole('searchbox', { name: homeCopy.search })
    .fill('adult-cat-dry-food');
  await header
    .getByRole('button', { name: homeCopy.searchSubmit, exact: true })
    .click();

  await expect(page).toHaveURL(/\/products\?q=adult-cat-dry-food/);
  const filters = page.getByRole('form', { name: catalogCopy.filters });
  const disclosure = filters.locator('summary');
  const availability = filters.getByLabel(catalogCopy.availability);
  await expect(availability).toBeHidden();
  await disclosure.press('Enter');
  await expect(availability).toBeVisible();
  await availability.selectOption('in-stock');
  await filters.getByLabel(catalogCopy.sort).selectOption('price-desc');
  await filters.getByRole('button', { name: catalogCopy.applyFilters }).click();

  await expect(page).toHaveURL(/availability=in-stock/);
  await expect(page).toHaveURL(/sort=price-desc/);
  await page.reload();
  await expect(filters.getByLabel(catalogCopy.sort)).toHaveValue('price-desc');
  await expect(
    page.getByRole('main').locator(`a[href="${productPath}"]`),
  ).toHaveCount(1);

  await expect(disclosure).toContainText(catalogCopy.activeFilters('۱'));
  await disclosure.click();
  await expect(availability).toHaveValue('in-stock');
  await availability.selectOption('out-of-stock');
  await filters.getByRole('button', { name: catalogCopy.applyFilters }).click();
  await expect(page.getByText(homeCopy.emptyResults)).toBeVisible();
  await page.getByRole('link', { name: homeCopy.resetSearch }).click();
  await expect(page).toHaveURL('/products');
});

test('exposes clean category metadata and excludes filtered and missing pages from indexing', async ({
  page,
}) => {
  const category = await page.goto(categoryPath);
  expect(category?.status()).toBe(200);
  await expectCanonical(page, categoryPath);
  expect(await structuredData(page)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        '@type': 'CollectionPage',
        mainEntity: expect.objectContaining({
          itemListElement: expect.arrayContaining([
            expect.objectContaining({
              url: new URL(productPath, page.url()).href,
            }),
          ]),
        }),
      }),
    ]),
  );

  await page.goto(`${categoryPath}?availability=in-stock`);
  await expectCanonical(page, categoryPath);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    /noindex/,
  );

  for (const path of [
    '/products/unknown-catalog-product',
    '/categories/unknown-catalog-category',
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      /noindex/,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(
      page.locator('script[type="application/ld+json"]'),
    ).toHaveCount(0);
  }
});
