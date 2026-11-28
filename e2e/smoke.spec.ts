import { expect, test } from '@playwright/test';

test('demo app renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('demo-root')).toBeVisible();
});
