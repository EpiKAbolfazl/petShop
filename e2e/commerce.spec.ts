import { randomInt } from 'node:crypto';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
  authCopy,
  cartCopy,
  checkoutCopy,
  customerCopy,
  homeCopy,
  orderCopy,
  productCopy,
  uiCopy,
} from '../app/frontend/src/content/fa.ts';

const address = customerCopy.addresses;
const productPath = '/products/adult-cat-dry-food';
const viewports = [
  [320, 568],
  [375, 812],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1440, 900],
] as const;

async function checkReflow(page: Page, testInfo: TestInfo, route: string) {
  if (testInfo.project.name !== 'desktop') return;
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    if (width === 320 || width === 1440) {
      await page
        .getByRole('main')
        .screenshot({ path: testInfo.outputPath(`${route}-${width}.png`) });
    }
  }
}

async function addDeliveryAddress(page: Page, label: string) {
  await page.getByRole('button', { name: address.add, exact: true }).click();
  await page.getByLabel(address.recipientName).fill('Commerce Fixture');
  await page.getByLabel(address.mobile).fill('۰۹۱۲۰۰۰۰۲۰۰');
  await page.getByLabel(address.province).fill('Tehran');
  await page.getByLabel(address.city).fill('Tehran');
  await page.getByLabel(address.postalAddress).fill('Example Street 10');
  await page
    .getByLabel(address.postalCode, { exact: false })
    .fill('۰۰۰۰۰۰۰۰۰۰');
  await page.getByLabel(address.label).fill(label);
  await page.getByRole('button', { name: customerCopy.save }).click();
}

test('opens the product and account on the session host from the loopback alias', async ({
  baseURL,
  page,
}) => {
  const storefront = new URL('/', baseURL);
  const alias = new URL(storefront);
  alias.hostname = '127.0.0.1';

  await page.goto(new URL(`${productPath}?quantity=2`, alias).href);
  await expect(page).toHaveURL(
    new URL(`${productPath}?quantity=2`, storefront).href,
  );
  await page.getByRole('link', { name: productCopy.addToCart }).click();
  await expect(page).toHaveURL(
    '/login?returnTo=%2Fproducts%2Fadult-cat-dry-food%3Fquantity%3D2',
  );

  await page.goto(new URL('/account', alias).href);
  await expect(page).toHaveURL('/login?returnTo=%2Faccount');
});

test('adds products, recovers a checkout response and tracks or cancels the order', async ({
  page,
}, testInfo) => {
  const mobile = '0984' + String(randomInt(10_000_000)).padStart(7, '0');
  const password = 'CommerceFixture2031!';
  await page.goto(productPath);
  await page
    .getByRole('button', { name: productCopy.increaseQuantity })
    .click();
  await page.getByRole('link', { name: productCopy.addToCart }).click();
  await expect(page).toHaveURL(
    '/login?returnTo=%2Fproducts%2Fadult-cat-dry-food%3Fquantity%3D2',
  );
  await page.getByRole('link', { name: authCopy.register.title }).click();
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
  await expect(page).toHaveURL(productPath + '?quantity=2');
  await expect(
    page.getByRole('status', { name: productCopy.quantity }),
  ).toHaveText('۲');

  await page.getByRole('button', { name: productCopy.addToCart }).click();
  await expect(page.getByText(cartCopy.added)).toBeVisible();
  await page.getByRole('link', { name: homeCopy.cartCount('۲') }).click();
  await expect(page).toHaveURL('/cart');
  await page
    .getByRole('button', { name: cartCopy.clear, exact: true })
    .press('Enter');
  const clearDialog = page.getByRole('dialog');
  await clearDialog.getByRole('button', { name: uiCopy.cancel }).click();
  const clearCart = page.getByRole('button', {
    name: cartCopy.clear,
    exact: true,
  });
  await expect(clearCart).toBeFocused();
  await clearCart.press('Enter');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: cartCopy.clear })
    .press('Enter');
  const cartEmpty = page.getByText(homeCopy.cartEmpty, { exact: true });
  await expect(cartEmpty).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: cartCopy.continueShopping }),
  ).toBeFocused();

  await page.goto(productPath);
  await page.getByRole('button', { name: productCopy.addToCart }).click();
  await page.getByRole('link', { name: homeCopy.cartCount('۱') }).click();
  await page
    .getByRole('button', { name: productCopy.increaseQuantity })
    .click();
  await expect(
    page.getByRole('link', { name: homeCopy.cartCount('۲') }),
  ).toBeVisible();
  await checkReflow(page, testInfo, 'cart');
  await page.getByRole('link', { name: cartCopy.checkout }).click();
  await expect(
    page.getByRole('button', { name: checkoutCopy.place, exact: true }),
  ).toBeDisabled();

  await addDeliveryAddress(page, 'Home');
  await addDeliveryAddress(page, 'Work');
  const workAddress = page.getByRole('radio', { name: /Work/ });
  await expect(workAddress).toBeChecked();
  await expect(page.getByText(checkoutCopy.payment)).toBeVisible();
  await checkReflow(page, testInfo, 'checkout');

  let originalKey: string | undefined;
  let newOrderKey: string | undefined;
  let createdOrderId: string | undefined;
  let createdOrderNumber: string | undefined;
  let submitCount = 0;
  await page.route('**/api/v1/orders', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    submitCount += 1;
    const key = route.request().headers()['idempotency-key'];
    if (submitCount === 1) {
      originalKey = key;
      await route.abort();
      return;
    }
    if (submitCount === 2) {
      expect(key).toBe(originalKey);
      await route.fulfill({
        status: 409,
        headers: {
          'Access-Control-Allow-Origin': new URL(page.url()).origin,
          'Access-Control-Allow-Credentials': 'true',
        },
        json: {
          success: false,
          error: {
            code: 'IDEMPOTENCY_CONFLICT',
            message: 'A prior order used this key.',
            requestId: 'conflict-fixture',
          },
        },
      });
      return;
    }
    if (submitCount > 3) {
      expect(key).toBe(newOrderKey);
      return route.continue();
    }
    expect(key).not.toBe(originalKey);
    newOrderKey = key;
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    const result = await response.json();
    createdOrderId = result.data.id;
    createdOrderNumber = result.data.orderNumber;
    await route.abort();
  });
  const placeOrder = page.getByRole('button', {
    name: checkoutCopy.place,
    exact: true,
  });
  await placeOrder.click();
  await expect(
    page.getByText(checkoutCopy.resume, { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(workAddress).toBeChecked();
  await expect(workAddress).toBeEnabled();
  await expect(
    page.getByRole('button', { name: address.add, exact: true }),
  ).toBeEnabled();
  await expect(placeOrder).toBeEnabled();
  expect(submitCount).toBe(1);
  await placeOrder.click();
  await expect(
    page.getByText(checkoutCopy.alreadyPlaced, { exact: true }),
  ).toBeVisible();
  await expect(placeOrder).toBeDisabled();
  await page.getByRole('button', { name: checkoutCopy.startNewOrder }).click();
  await expect(
    page.getByRole('heading', { name: checkoutCopy.address }),
  ).toBeFocused();
  await expect(placeOrder).toBeEnabled();
  await expect(workAddress).toBeChecked();
  expect(submitCount).toBe(2);
  await placeOrder.click();
  await expect(
    page.getByRole('button', { name: checkoutCopy.retry }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: checkoutCopy.retry }).click();
  await expect(
    page.getByText(orderCopy.confirmed, { exact: true }),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(
    '/account/orders/' + createdOrderId,
  );
  await expect(
    page.getByRole('region', { name: orderCopy.history }),
  ).toContainText(orderCopy.statuses.pending_confirmation);
  await checkReflow(page, testInfo, 'order-details');

  if (!createdOrderNumber)
    throw new Error('Expected the created order number.');
  const orderNumber = createdOrderNumber;
  const detailsNumber = page.getByText(orderNumber, { exact: true });
  await expect(detailsNumber).toHaveAttribute('dir', 'ltr');
  if (testInfo.project.name === 'desktop') {
    await page
      .context()
      .grantPermissions(['clipboard-write', 'clipboard-read']);
    await page.setViewportSize({ width: 320, height: 568 });
    await page
      .getByRole('button', { name: orderCopy.copyNumber, exact: true })
      .click();
    await expect(page.getByText(orderCopy.numberCopied)).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(orderNumber);
    const prefixAndNextCharacter = await detailsNumber.evaluate((element) => {
      const range = document.createRange();
      range.setStart(element.firstChild!, 0);
      range.setEnd(element.firstChild!, 4);
      return range.getClientRects().length;
    });
    expect(prefixAndNextCharacter).toBe(1);
    await page.setViewportSize({ width: 1440, height: 900 });
  }

  // Move the real order to the second page without creating twenty extra orders.
  await page.route('**/api/v1/orders?page=2', async (route) => {
    const response = await route.fetch({
      url: route.request().url().replace('page=2', 'page=1'),
    });
    const data = await response.json();
    await route.fulfill({
      response,
      json: {
        ...data,
        meta: { ...data.meta, page: 2, totalItems: 21, totalPages: 2 },
      },
    });
  });
  await page.goto('/account/orders?page=2');
  const orderLink = page.getByRole('link', {
    name: orderCopy.view(orderNumber),
    exact: true,
  });
  await expect(orderLink).toHaveText(orderCopy.details);
  await expect(orderLink).toHaveAttribute(
    'href',
    `/account/orders/${createdOrderId}?page=2`,
  );
  await checkReflow(page, testInfo, 'order-list');
  await orderLink.click();
  const backLink = page
    .getByRole('main')
    .getByRole('link', { name: orderCopy.title, exact: true });
  await expect(backLink).toHaveAttribute('href', '/account/orders?page=2');
  await backLink.click();
  await expect(page).toHaveURL('/account/orders?page=2');
  await orderLink.click();
  const detailPath = `/account/orders/${createdOrderId}?page=2`;
  await expect(page).toHaveURL(detailPath);
  await page.context().clearCookies();
  await page.reload();
  await expect(page).toHaveURL(
    `/login?returnTo=${encodeURIComponent(detailPath)}`,
  );
  await page.getByLabel(authCopy.identifier).fill(mobile);
  await page.getByLabel(new RegExp(`^${authCopy.password}`)).fill(password);
  await page
    .getByRole('button', { name: authCopy.login.submit, exact: true })
    .click();
  await expect(page).toHaveURL(detailPath);
  await expect(backLink).toHaveAttribute('href', '/account/orders?page=2');
  await page
    .getByRole('button', { name: orderCopy.cancel, exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: orderCopy.cancel })
    .click();
  await expect(
    page.getByRole('region', { name: orderCopy.history }),
  ).toContainText(orderCopy.statuses.cancelled);
  await expect(
    page.getByText(orderCopy.cancelled, { exact: true }),
  ).toBeFocused();
  await expect(
    page.getByRole('button', { name: orderCopy.cancel, exact: true }),
  ).toHaveCount(0);

  await page.goto('/cart');
  await expect(page.getByText(homeCopy.cartEmpty)).toBeVisible();
});
