import { expect, test } from '@playwright/test';

test('lazy route with params and the sidebar outlet', async ({ page }) => {
  await page.goto('/items/42/details/notes(sidebar:help)');
  await expect(page.getByTestId('item-details')).toContainText('42');
  await expect(page.getByTestId('help-panel')).toBeVisible();
  await expect(page.getByTestId('note-action')).toBeVisible();
});
