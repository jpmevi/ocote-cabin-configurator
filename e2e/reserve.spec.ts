import { expect, test } from '@playwright/test';

test('design, save, reserve and pay for a cabin', async ({ page, isMobile }) => {
  await page.goto('/en/design');
  const total = page.locator('output');
  await expect(total).toHaveText('$63,860');

  if (isMobile) await page.getByRole('button', { name: 'Wood', exact: true }).click();
  await page.getByRole('radio', { name: /Charred cedar/ }).check({ force: true });
  await expect(total).toHaveText('$67,310');
  await expect(page).toHaveURL(/c=3-charred-glazed-gable-birch-ds/);

  await page.reload();
  await expect(total).toHaveText('$67,310');

  await page.getByRole('button', { name: 'Share link' }).click();
  const field = page.getByLabel('Link to this cabin');
  await expect(field).toHaveValue(/\/en\/d\/\w{9}$/);
  const link = await field.inputValue();
  await page.keyboard.press('Escape');
  await page.goto(link);
  await expect(total).toHaveText('$67,310');

  await page.getByRole('button', { name: /Reserve for/ }).click();
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  await expect(page.getByText('Write your name.')).toBeVisible();
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.getByLabel('Name').fill('Ana Test');
  await page.getByLabel('Email').fill('ana@example.com');
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  await page.getByRole('button', { name: 'Pay $500' }).click();
  await expect(page.getByRole('heading', { name: 'Your cabin is reserved' })).toBeVisible();
});

test('the sample panel is read-only and hides addresses', async ({ page }) => {
  await page.goto('/en/panel');
  await page.getByRole('button', { name: 'View the sample panel' }).click();
  await expect(page.getByText('You are viewing sample orders')).toBeVisible();
  await page.locator('summary', { hasText: 'Deposit paid' }).first().click();
  await expect(page.getByRole('button', { name: 'Start production' })).toBeDisabled();
  await expect(page.locator('details[open]').getByText(/^.•••@example.com$/)).toBeVisible();
});

test('no page scrolls sideways, even at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ['/en', '/es', '/es/design', '/es/panel', '/en/nothing-here']) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
});

test('the first address follows the browser language', async ({ request }) => {
  const spanish = await request.get('/', { headers: { 'accept-language': 'es-GT,es;q=0.9' }, maxRedirects: 0 });
  expect(spanish.headers().location).toContain('/es');
  const english = await request.get('/', { headers: { 'accept-language': 'en-US' }, maxRedirects: 0 });
  expect(english.headers().location).toContain('/en');
});
