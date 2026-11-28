import { expect, test } from '@playwright/test';

test('NgModule app without router renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('module-button')).toBeVisible();
});
