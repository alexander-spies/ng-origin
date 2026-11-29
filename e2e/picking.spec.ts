import { expect, type Page, test } from '@playwright/test';

import { gotoReady, pick, readClipboard, waitForNgOrigin, writeClipboard } from './helpers';

interface NgOriginWindow {
  ngOrigin?: { readonly last: string | null };
}

interface KeydownRecord {
  code: string;
  altKey: boolean;
  defaultPrevented: boolean;
}

interface KeydownWindow {
  keydowns?: KeydownRecord[];
}

interface ProbeWindow {
  /** `<window|document>:<event type>` for every probed event the app saw. */
  seen?: string[];
}

const SENTINEL = 'sentinel';

async function lastBlock(page: Page): Promise<string | null | undefined> {
  return page.evaluate(() => (window as unknown as NgOriginWindow).ngOrigin?.last);
}

/** Opens the home page with the runtime loaded and a sentinel on the clipboard, so that every copy shows. */
async function openHome(page: Page): Promise<void> {
  await gotoReady(page, '/');
  await writeClipboard(page, SENTINEL);
}

test('Alt+Click on a link neither navigates nor downloads', async ({ page }) => {
  await openHome(page);
  let downloads = 0;
  page.on('download', () => downloads++);
  const url = page.url();

  await pick(page, page.getByTestId('plain-link'));
  await page.waitForTimeout(1000);

  expect(downloads).toBe(0);
  expect(page.url()).toBe(url);
  await expect.poll(() => readClipboard(page)).toContain('Element: <a> "Report"');
  expect(await lastBlock(page)).toBe(await readClipboard(page));
});

test('Alt+Click does not run the click handler', async ({ page }) => {
  await openHome(page);

  await pick(page, page.getByTestId('counter-button'));
  // By the time the block is on the clipboard, a click that got through would have updated the counter.
  await expect.poll(() => readClipboard(page)).toContain('Element: <button> "Count"');
  await expect(page.getByTestId('counter-value')).toHaveText('0');

  await page.getByTestId('counter-button').click();
  await expect(page.getByTestId('counter-value')).toHaveText('1');
});

test('the app sees no pointer, mouse or click event of a pick', async ({ page }) => {
  await openHome(page);
  // Registered after the runtime started, so on `window` they run after the picker's own capture listeners.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as ProbeWindow).seen = seen;
    const types = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'auxclick'];
    for (const [name, target] of [
      ['window', window],
      ['document', document],
    ] as const) {
      for (const type of types) {
        target.addEventListener(type, () => seen.push(`${name}:${type}`), { capture: true });
      }
    }
  });
  const seen = (): Promise<string[]> => page.evaluate(() => [...((window as unknown as ProbeWindow).seen ?? [])]);

  await pick(page, page.getByTestId('counter-button'));
  await expect.poll(() => readClipboard(page)).toContain('Element: <button> "Count"');

  expect(await seen()).toEqual([]);

  // The probe works: a plain click reaches both listeners.
  await page.getByTestId('counter-button').click();
  expect(await seen()).toEqual(
    expect.arrayContaining(['window:pointerdown', 'window:click', 'document:pointerdown', 'document:click']),
  );
});

test('disabled button is picked', async ({ page }) => {
  await openHome(page);

  await pick(page, page.getByTestId('disabled-button'));

  await expect.poll(() => readClipboard(page)).toContain('Element: <button> "Disabled"');
});

test('focus and selection stay', async ({ page }) => {
  await openHome(page);
  await page.getByTestId('email-input').focus();

  await pick(page, page.getByTestId('paragraph'));
  await expect.poll(() => readClipboard(page)).toContain('Element: <p> "Some text to select"');

  expect(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset['testid'])).toBe(
    'email-input',
  );
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
});

test('append', async ({ page }) => {
  await openHome(page);

  await pick(page, page.getByTestId('counter-button'));
  await expect.poll(() => readClipboard(page)).toContain('Element: <button> "Count"');
  await pick(page, page.getByTestId('material-button'), ['Alt', 'Shift']);

  await expect.poll(async () => (await readClipboard(page)).split('\n---\n')).toHaveLength(2);
  const [first, second] = (await readClipboard(page)).split('\n---\n');
  expect(first).toContain('Element: <button> "Count"');
  expect(second).toContain('MatButton');
  expect(await lastBlock(page)).toBe(await readClipboard(page));
});

test('toast', async ({ page }) => {
  await openHome(page);
  const toast = page.locator('[data-ng-origin] [part=toast]');

  await pick(page, page.getByTestId('paragraph'));

  await expect(toast).toBeVisible();
  await expect(toast).toHaveText('ng-origin: copied HomePage');
  await page.waitForTimeout(1000);
  expect(await toast.isVisible()).toBe(true);
  // 2500 ms after it showed.
  await page.waitForTimeout(1500);
  expect(await toast.isVisible()).toBe(false);
});

test('hover label and lifetime', async ({ page }) => {
  await openHome(page);
  const outline = page.locator('[data-ng-origin] [part=outline]');
  const label = page.locator('[data-ng-origin] [part=label]');
  const button = page.getByTestId('material-button');

  await page.keyboard.down('Alt');
  await button.hover();
  await expect(outline).toBeVisible();
  await expect(label).toBeVisible();
  await expect(label).toHaveText('button mat-flat-button in HomePage');

  await page.keyboard.up('Alt');
  await expect(outline).toBeHidden();
  await expect(label).toBeHidden();

  await page.keyboard.down('Alt');
  await expect(outline).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new FocusEvent('blur')));
  await expect(outline).toBeHidden();
  await expect(label).toBeHidden();
  const box = await button.boundingBox();
  if (!box) {
    throw new Error('material-button has no bounding box');
  }
  await page.mouse.move(box.x + 4, box.y + 4);
  await page.mouse.move(box.x + box.width / 2 + 2, box.y + box.height / 2);
  // A drawn outline appears in the next animation frame; give it several.
  await page.waitForTimeout(300);
  expect(await outline.isVisible()).toBe(false);
  expect(await label.isVisible()).toBe(false);

  // A fresh press of the modifier in the window shows it again.
  await page.keyboard.up('Alt');
  await page.keyboard.down('Alt');
  await expect(outline).toBeVisible();
  await expect(label).toHaveText('button mat-flat-button in HomePage');
  await page.keyboard.up('Alt');
});

test('clipboard fallback', async ({ page }) => {
  await openHome(page);
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('Write denied', 'NotAllowedError'));
  });
  await page.reload();
  await waitForNgOrigin(page);
  // The block can only reach the clipboard through the fallback.
  expect(
    await page.evaluate(() =>
      navigator.clipboard.writeText('probe').then(
        () => 'resolved',
        () => 'rejected',
      ),
    ),
  ).toBe('rejected');
  expect(await readClipboard(page)).toBe(SENTINEL);

  await pick(page, page.getByTestId('counter-button'));

  await expect.poll(() => readClipboard(page)).toContain('Element: <button> "Count"');
  expect(await lastBlock(page)).toBe(await readClipboard(page));
  await expect(page.locator('[data-ng-origin] [part=toast]')).toHaveText('ng-origin: copied HomePage');
});

test('kill switch passes clicks through', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ng-origin', 'off'));
  await page.goto('/');
  await expect(page.getByTestId('title')).toBeVisible();
  // The runtime would load as a separate chunk after bootstrap; give it the chance to.
  await page.waitForLoadState('networkidle');

  await pick(page, page.getByTestId('counter-button'));
  await expect(page.getByTestId('counter-value')).toHaveText('1');

  await page.keyboard.down('Alt');
  await page.getByTestId('material-button').hover();
  await page.waitForTimeout(300);
  await page.keyboard.up('Alt');
  await expect(page.locator('[data-ng-origin]')).toHaveCount(0);
  expect(await page.evaluate(() => typeof (window as unknown as NgOriginWindow).ngOrigin)).toBe('undefined');
});

test('no network during a pick', async ({ page }) => {
  await openHome(page);
  await page.waitForLoadState('networkidle');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await pick(page, page.getByTestId('plain-link'));
  await page.waitForTimeout(1000);

  expect(requests).toEqual([]);
  // The pick did happen.
  expect(await readClipboard(page)).toContain('Element: <a> "Report"');
});

test('Alt+L types in inputs', async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => {
    const records: KeydownRecord[] = [];
    (window as unknown as KeydownWindow).keydowns = records;
    // Bubble phase on the input: runs after the picker's capture listener on the window.
    document.querySelector('[data-testid="email-input"]')?.addEventListener('keydown', (e) => {
      const key = e as KeyboardEvent;
      records.push({ code: key.code, altKey: key.altKey, defaultPrevented: key.defaultPrevented });
    });
  });
  await page.getByTestId('email-input').focus();

  await page.keyboard.press('Alt+KeyL');

  const records = await page.evaluate(() => (window as unknown as KeydownWindow).keydowns ?? []);
  expect(records.find((record) => record.code === 'KeyL')).toEqual({
    code: 'KeyL',
    altKey: true,
    defaultPrevented: false,
  });
});
