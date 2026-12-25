import { randomInt } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  authCopy,
  feedbackCopy,
  storefrontCopy,
} from '../app/frontend/src/content/fa.ts';

const initialPassword = 'FixturePassword2031!';
const updatedPassword = 'ChangedFixture2031!';
const code = '654321';

function identity() {
  const suffix = String(randomInt(10_000_000)).padStart(7, '0');
  return {
    mobile: '0987' + suffix,
    username: 'browser-auth-' + suffix,
    email: 'browser-auth-' + suffix + '@example.test',
  };
}

async function register(page: Page, user: ReturnType<typeof identity>) {
  await page
    .getByRole('textbox', { name: authCopy.mobile, exact: true })
    .fill(user.mobile);
  await page.getByLabel(authCopy.username).fill(user.username);
  await page.getByLabel(authCopy.email).fill(user.email);
  await page
    .getByLabel(new RegExp(`^${authCopy.newPassword}`))
    .fill(initialPassword);
  await page
    .getByLabel(new RegExp(`^${authCopy.confirmation}`))
    .fill(initialPassword);
  await page.getByRole('button', { name: authCopy.register.submit }).click();
}

async function enterLogin(page: Page, identifier: string, password: string) {
  await page.getByLabel(authCopy.identifier).fill(identifier);
  await page.getByLabel(new RegExp(`^${authCopy.password}`)).fill(password);
  await page
    .getByRole('button', { name: authCopy.login.submit, exact: true })
    .click();
}

async function expectAccount(page: Page) {
  await expect(page).toHaveURL('/account');
  await expect(
    page.getByRole('heading', { name: authCopy.account.title }),
  ).toBeVisible();
}

test('links keyboard users from the validation summary to each invalid field', async ({
  page,
}) => {
  await page.goto('/register');
  const submit = page.getByRole('button', { name: authCopy.register.submit });
  await expect(submit).toBeEnabled();
  await submit.press('Enter');

  const summary = page.getByRole('group', { name: authCopy.errors.summary });
  await expect(summary).toBeFocused();
  const firstError = summary.getByRole('link', {
    name: new RegExp(authCopy.errors.mobile),
  });
  await page.keyboard.press('Tab');
  await expect(firstError).toBeFocused();
  await page.keyboard.press('Enter');

  const mobile = page.getByLabel(authCopy.mobile, { exact: false });
  await expect(mobile).toBeFocused();
  await expect(mobile).toHaveAttribute('aria-invalid', 'true');
  await expect(mobile).toHaveAccessibleDescription(
    `${authCopy.mobileHint} ${authCopy.errors.mobile}`,
  );
  await expect(page).toHaveURL('/register');
});

test('registers, verifies, signs in with every identifier, protects routes and resets the password', async ({
  page,
}) => {
  test.setTimeout(75_000);
  const user = identity();

  await page.goto('/');
  await page.getByRole('link', { name: storefrontCopy.account }).click();
  await expect(page).toHaveURL('/login?returnTo=%2Faccount');
  await page.getByRole('link', { name: authCopy.register.title }).click();
  await expect(page).toHaveURL('/register?returnTo=%2Faccount');
  await register(page, user);
  const otpField = page.getByLabel(authCopy.code);
  await expect(otpField).toBeFocused();
  await expect(
    page.getByRole('button', { name: authCopy.resend }),
  ).toBeDisabled();

  await otpField.fill('۰۰۰۰۰۰');
  await page.getByRole('button', { name: authCopy.verify.submit }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    authCopy.errors.invalidCode,
  );
  await expect(otpField).toBeFocused();
  await otpField.fill('۶۵۴ ۳۲۱');
  await page.getByRole('button', { name: authCopy.verify.submit }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText(
    authCopy.verified,
  );
  await page.getByRole('link', { name: authCopy.login.title }).click();

  await enterLogin(page, user.username, initialPassword);
  await expectAccount(page);
  const otherTab = await page.context().newPage();
  await Promise.all([page.reload(), otherTab.goto('/account')]);
  await Promise.all([expectAccount(page), expectAccount(otherTab)]);
  await otherTab.close();
  const sessionCookie = (await page.context().cookies()).find(
    ({ name }) => name === 'petshop_refresh',
  );
  expect(sessionCookie).toMatchObject({
    httpOnly: true,
    sameSite: 'Strict',
    path: '/api/v1/auth',
  });

  await page.goto('/admin');
  await expect(
    page.getByRole('heading', { name: feedbackCopy.forbidden.title }),
  ).toBeVisible();
  await page.getByRole('link', { name: storefrontCopy.account }).click();
  await page.getByRole('button', { name: authCopy.account.signOut }).click();
  await expect(page).toHaveURL('/login?returnTo=%2Faccount');

  await enterLogin(page, user.email, initialPassword);
  await expectAccount(page);

  await page.goto('/login?returnTo=//example.test');
  await enterLogin(page, user.mobile, initialPassword);
  await expectAccount(page);

  await page.goto('/register');
  await register(page, user);
  await expect(
    page.getByRole('textbox', { name: authCopy.mobile, exact: true }),
  ).toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.getByRole('textbox', { name: authCopy.mobile, exact: true }),
  ).toHaveValue(user.mobile);
  await expect(
    page.getByLabel(new RegExp(`^${authCopy.newPassword}`)),
  ).toHaveValue('');

  await page.goto('/forgot-password');
  await page
    .getByRole('textbox', { name: authCopy.mobile, exact: true })
    .fill(user.mobile);
  await page.getByRole('button', { name: authCopy.recover.submit }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText(
    authCopy.recoverySent,
  );
  await page.getByLabel(authCopy.code).fill(code);
  await page
    .getByLabel(new RegExp(`^${authCopy.newPassword}`))
    .fill(updatedPassword);
  await page
    .getByLabel(new RegExp(`^${authCopy.confirmation}`))
    .fill(updatedPassword);
  await page.getByRole('button', { name: authCopy.reset.submit }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText(
    authCopy.resetComplete,
  );

  await page.goto('/account');
  await expect(page).toHaveURL('/login?returnTo=%2Faccount');
  await enterLogin(page, user.mobile, initialPassword);
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    authCopy.errors.credentials,
  );
  await enterLogin(page, user.mobile, updatedPassword);
  await expectAccount(page);
});

test('allows an unverified customer to resume and resend after the cooldown', async ({
  page,
}) => {
  test.setTimeout(75_000);
  const user = identity();
  await page.clock.install();
  await page.goto('/register');
  await register(page, user);
  await expect(page.getByLabel(authCopy.code)).toBeVisible();
  await page.goto('/login');
  await enterLogin(page, user.mobile, initialPassword);
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    authCopy.errors.unverified,
  );
  await page.getByRole('link', { name: authCopy.continueVerification }).click();
  await expect(page).toHaveURL('/verify-mobile');
  await page
    .getByRole('textbox', { name: authCopy.mobile, exact: true })
    .fill(user.mobile);
  await page.getByRole('button', { name: authCopy.existingCode }).click();

  const resend = page.getByRole('button', { name: authCopy.resend });
  await resend.click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    /\S.*[۰-۹]{2}:[۰-۹]{2}/,
  );
  await expect(resend).toBeDisabled();
  await expect(resend).toBeEnabled({ timeout: 36_000 });
  await resend.click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText(
    authCopy.codeSent,
  );
  await expect(resend).toBeDisabled();

  await page.clock.fastForward(61_000);
  await expect(page.getByText(authCopy.expired)).toBeVisible();
  await expect(
    page.getByRole('button', { name: authCopy.verify.submit }),
  ).toBeDisabled();
  await expect(resend).toBeEnabled();
});

test('uses the same recovery screen for an unknown number and fits every target viewport', async ({
  page,
}, testInfo) => {
  if (testInfo.project.name === 'desktop') {
    const viewports = [
      { width: 320, height: 568 },
      { width: 375, height: 812 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ];
    for (const [path, title] of [
      ['/register', authCopy.register.title],
      ['/login', authCopy.login.title],
      ['/verify-mobile', authCopy.verify.title],
      ['/forgot-password', authCopy.recover.title],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(viewport.width);
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await expect(
          page.getByRole('heading', { name: title }),
        ).toBeInViewport();
        if (path === '/register') {
          await page.screenshot({
            path: testInfo.outputPath(`register-${viewport.width}.png`),
            fullPage: true,
          });
        }
      }
    }
  }

  await page.goto('/forgot-password');
  await page
    .getByRole('textbox', { name: authCopy.mobile, exact: true })
    .fill(identity().mobile);
  await page.getByRole('button', { name: authCopy.recover.submit }).click();
  await expect(
    page.getByRole('heading', { name: authCopy.reset.title }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByRole('status')).toHaveText(
    authCopy.recoverySent,
  );
});
