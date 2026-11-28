import { expect, test } from '@playwright/test';

import { describeByTestId, lineWithSource } from './helpers';

test('NgModule app without router renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('module-button')).toBeVisible();
});

test('NgModule app without router', async ({ page }) => {
  await page.goto('/');
  const block = await describeByTestId(page, 'module-button');

  expect(block.split('\n')[0]).toBe('Page: /');
  expect(block).toMatch(lineWithSource('Declared in: ModuleRoot', 'module-root'));
});
