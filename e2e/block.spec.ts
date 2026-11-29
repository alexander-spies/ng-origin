import { expect, test } from '@playwright/test';

import {
  describeBySelector,
  describeByTestId,
  gotoReady,
  lineWithSource,
  type NgOriginWindow,
  readClipboard,
  waitForNgOrigin,
  writeClipboard,
} from './helpers';

function lines(block: string): string[] {
  return block.split('\n');
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
});

test('projected link', async ({ page }) => {
  await gotoReady(page, '/');
  const block = await describeByTestId(page, 'projected-link');

  expect(block).toMatch(lineWithSource('Declared in: HomePage', 'home-page'));
  expect(block).toMatch(lineWithSource('Projected into: CardShell', 'card-shell'));
  expect(lines(block)).toContain('Find: .demo-home__link · data-testid=projected-link');
  expect(block).not.toMatch(/^Chain:/m);
});

test('Material button', async ({ page }) => {
  await gotoReady(page, '/');
  const block = await describeByTestId(page, 'material-button');

  // The dev server's esbuild names the runtime class `_MatButton`; the block drops that bundler underscore.
  expect(block).toMatch(/^Inside: MatButton <button mat-flat-button> \(@angular\/material\)/m);
  // The binding name `matButton`, not the property `appearance`; `false` and `undefined` inputs are skipped.
  expect(lines(block)).toContain('Inside: MatButton <button mat-flat-button> (@angular/material) · matButton=filled');
  expect(block).toMatch(lineWithSource('Declared in: HomePage', 'home-page'));
});

test('menu item in the overlay', async ({ page }) => {
  await gotoReady(page, '/');
  await page.getByTestId('menu-trigger').click();
  await expect(page.getByTestId('menu-item-edit')).toBeVisible();
  const block = await describeByTestId(page, 'menu-item-edit');

  expect(lines(block)).toContain('Rendered in: CDK overlay');
  expect(block).not.toMatch(/^Projected into:/m);
  expect(block).toMatch(/^Inside: MatMenuItem <button mat-menu-item> \(@angular\/material\)/m);
  expect(block).toMatch(lineWithSource('Declared in: HomePage', 'home-page'));
});

test('select option in the overlay', async ({ page }) => {
  await gotoReady(page, '/');
  await page.getByTestId('select').click();
  await expect(page.getByTestId('option-apple')).toBeVisible();
  const block = await describeByTestId(page, 'option-apple');

  expect(block).toMatch(/^Inside: MatOption <mat-option> \(@angular\/material\)/m);
  expect(lines(block)).toContain('Rendered in: CDK overlay');
  expect(block).not.toMatch(/^Projected into:/m);
});

test('route, outlet and chain', async ({ page }) => {
  await gotoReady(page, '/items/42/details/notes(sidebar:help)');
  const block = await describeByTestId(page, 'note-action');

  expect(block).toMatch(
    lineWithSource(
      'Page: /items/42/details/notes(sidebar:help) · route items/:itemId/details/:tab → ItemDetailsPage',
      'item-details-page',
    ),
  );
  expect(block).toMatch(lineWithSource('Outlet sidebar: HelpPanel', 'help-panel'));
  expect(lines(block)).toContain('Chain: NoteCard > ItemNotes > ItemDetailsPage');
});

test('chain from a named outlet reaches the root component', async ({ page }) => {
  await gotoReady(page, '/items/42/details/notes(sidebar:help)');
  const block = await describeByTestId(page, 'help-panel');

  expect(block).toMatch(lineWithSource('Declared in: HelpPanel', 'help-panel'));
  expect(lines(block)).toContain('Chain: HelpPanel > App');
});

test('template rendered by another component (known limitation)', async ({ page }) => {
  await gotoReady(page, '/');
  // The button is written in an <ng-template> of HomePage, which TemplateHost renders through ngTemplateOutlet.
  const block = await describeByTestId(page, 'outlet-button');

  // Angular's debug API reports the rendering component; the chain still lists the declaring one.
  expect(block).toMatch(lineWithSource('Declared in: TemplateHost', 'template-host'));
  expect(block).toMatch(/^Chain: .*\bHomePage\b/m);
});

test('context', async ({ page }) => {
  await gotoReady(page, '/');
  const block = await describeByTestId(page, 'paragraph');

  expect(lines(block)).toContain('Context: lang=de · viewport=1920×1080 (xl)');
});

test('list item', async ({ page }) => {
  await gotoReady(page, '/');
  const block = await describeBySelector(page, '.demo-list__item');

  expect(lines(block)).toContain('Element: <li> "One" · data-cypress=list-item');
  expect(lines(block)).toContain('Find: .demo-list__item · data-cypress=list-item');
});

test('form values', async ({ page }) => {
  await gotoReady(page, '/');
  const email = await describeByTestId(page, 'email-input');
  const password = await describeByTestId(page, 'password-input');

  expect(email).toContain('name=email');
  expect(email).not.toContain('a@b.de');
  expect(lines(password).at(-1)).toBe('Note: sensitive values redacted');
});

test('redaction', async ({ page }) => {
  await gotoReady(page, '/');
  const block = await describeByTestId(page, 'ticket-link');

  expect(block).toContain('title=«redacted»');
  expect(block).not.toContain('DEMO-1234');
});

test('no Template line on Angular 20', async ({ page }) => {
  await gotoReady(page, '/');

  for (const testId of ['projected-link', 'material-button', 'paragraph']) {
    expect(await describeByTestId(page, testId)).not.toMatch(/^Template:/m);
  }
});

test('describe leaves last and the clipboard alone', async ({ page }) => {
  await gotoReady(page, '/');
  await writeClipboard(page, 'sentinel');
  const block = await describeByTestId(page, 'counter-button');

  expect(block).toMatch(/^Page: \//);
  expect(await readClipboard(page)).toBe('sentinel');
  expect(await page.evaluate(() => (window as unknown as NgOriginWindow).ngOrigin?.last)).toBeNull();
});

test('describe(null) throws TypeError', async ({ page }) => {
  await gotoReady(page, '/');
  const thrown = await page.evaluate(() => {
    try {
      (window as unknown as NgOriginWindow).ngOrigin?.describe(null as unknown as Element);
      return 'nothing';
    } catch (error) {
      return error instanceof TypeError ? 'TypeError' : String(error);
    }
  });

  expect(thrown).toBe('TypeError');
});

test('kill switch', async ({ page }) => {
  const killSwitch = await page.addInitScript(() => localStorage.setItem('ng-origin', 'off'));
  await page.goto('/');
  await expect(page.getByTestId('title')).toBeVisible();
  // The runtime would load as a separate chunk after bootstrap; give it the chance to.
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => typeof (window as unknown as NgOriginWindow).ngOrigin)).toBe('undefined');

  // The init script would set the item again on reload.
  await killSwitch.dispose();
  await page.evaluate(() => localStorage.removeItem('ng-origin'));
  await page.reload();
  await waitForNgOrigin(page);
  expect(await page.evaluate(() => typeof (window as unknown as NgOriginWindow).ngOrigin)).toBe('object');
});
