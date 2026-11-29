import { expect, test } from '@playwright/test';

import { describeByTestId, gotoReady } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
});

function lines(block: string): string[] {
  return block.split('\n');
}

test('link text resolves to its translation key', async ({ page }) => {
  await gotoReady(page, '/');
  const block = await describeByTestId(page, 'view-all');

  expect(lines(block)).toContain('Find: home.actions.viewAll · .demo-home__view-all · data-testid=view-all');
});

test('interpolated text resolves to its translation key', async ({ page }) => {
  await gotoReady(page, '/');
  const block = await describeByTestId(page, 'new-items');

  expect(block).toMatch(/^Find: home\.newItems/m);
});

test('keys resolve for the current language after switching to en', async ({ page }) => {
  await gotoReady(page, '/');
  await page.getByTestId('lang-en').click();
  await expect(page.getByTestId('title')).toHaveText('Home');
  await expect(page.getByTestId('view-all')).toContainText('Show all (57)');

  expect(await describeByTestId(page, 'title')).toMatch(/^Find: home\.title/m);
  expect(await describeByTestId(page, 'view-all')).toMatch(/^Find: home\.actions\.viewAll/m);
});
