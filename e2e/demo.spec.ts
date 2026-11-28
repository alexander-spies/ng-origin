import { expect, test } from '@playwright/test';

test('lazy route with params and the sidebar outlet', async ({ page }) => {
  await page.goto('/items/42/details/notes(sidebar:help)');
  await expect(page.getByTestId('item-details')).toContainText('42');
  await expect(page.getByTestId('help-panel')).toBeVisible();
  await expect(page.getByTestId('note-action')).toBeVisible();
});

test('menu and select render their items', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-trigger').click();
  await expect(page.getByTestId('menu-item-edit')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('select').click();
  await expect(page.getByTestId('option-apple')).toBeVisible();
});

test('language switch', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('title')).toHaveText('Startseite');
  await page.getByTestId('lang-en').click();
  await expect(page.getByTestId('title')).toHaveText('Home');
  await expect(page.getByTestId('new-items')).toHaveText('57 new items');
  await expect(page.getByTestId('view-all')).toHaveText('Show all (57)');
});

test('dialog button', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('open-dialog').click();
  await page.getByTestId('dialog-button').click();
  await expect(page.getByTestId('dialog-clicks')).toHaveText('1');
});

test('popover button', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('open-popover').click();
  await expect(page.getByTestId('popover-button')).toBeVisible();
});

test('plain click runs the handler', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('counter-button').click();
  await expect(page.getByTestId('counter-value')).toHaveText('1');
});
