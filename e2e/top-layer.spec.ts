import { expect, type Locator, type Page, test } from '@playwright/test';

import { gotoReady, hasColor, OUTLINE_RGB, pick, readClipboard, writeClipboard } from './helpers';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const SENTINEL = 'sentinel';

async function openHome(page: Page): Promise<void> {
  await gotoReady(page, '/');
  await writeClipboard(page, SENTINEL);
}

async function boxOf(target: Locator): Promise<Box> {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error('Target has no bounding box');
  }
  return box;
}

/** `box` grown by `by` pixels on each side and clamped to the viewport. */
function grow(page: Page, box: Box, by: number): Box {
  const viewport = page.viewportSize();
  if (!viewport) {
    throw new Error('The page has no viewport');
  }
  const left = Math.max(box.x - by, 0);
  const top = Math.max(box.y - by, 0);
  const right = Math.min(box.x + box.width + by, viewport.width);
  const bottom = Math.min(box.y + box.height + by, viewport.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Screenshots `clip`, attaches the PNG to the test result as `name` and tells whether it shows the outline colour. */
async function clipHasOutlineColor(page: Page, clip: Box, name: string): Promise<boolean> {
  const png = await page.screenshot({ clip });
  await test.info().attach(name, { body: png, contentType: 'image/png' });
  return hasColor(png, OUTLINE_RGB);
}

/**
 * Asserts that the outline around `target` is drawn on screen. The clip of the target first shows no outline colour
 * without Alt (the control), then shows it while Alt is held with the pointer on the target. Alt is released at the end.
 */
async function expectOutlineDrawn(page: Page, target: Locator, name: string): Promise<void> {
  const box = await boxOf(target);
  const clip = grow(page, box, 6);
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  await page.mouse.move(centre.x, centre.y);
  expect(await clipHasOutlineColor(page, clip, `${name}-without-alt`)).toBe(false);

  await page.keyboard.down('Alt');
  try {
    // The picker redraws at most once per animation frame: move twice, then wait for the outline around the target.
    await page.mouse.move(box.x + 2, box.y + 2);
    await page.mouse.move(centre.x, centre.y);
    const outline = page.locator('[data-ng-origin] [part=outline]');
    await expect(outline).toBeVisible();
    await expect
      .poll(async () => {
        const drawn = await outline.boundingBox();
        return (
          drawn !== null &&
          Math.abs(drawn.x - (box.x - 2)) < 1 &&
          Math.abs(drawn.y - (box.y - 2)) < 1 &&
          Math.abs(drawn.width - (box.width + 4)) < 1 &&
          Math.abs(drawn.height - (box.height + 4)) < 1
        );
      })
      .toBe(true);
    expect(await clipHasOutlineColor(page, clip, `${name}-with-alt`)).toBe(true);
  } finally {
    await page.keyboard.up('Alt');
  }
}

/**
 * Asserts that the toast is drawn on screen: its clip shows the outline colour of its border while it shows, and no
 * longer once it has hidden (the control).
 */
async function expectToastDrawn(page: Page, name: string): Promise<void> {
  const toast = page.locator('[data-ng-origin] [part=toast]');
  await expect(toast).toBeVisible();
  const clip = grow(page, await boxOf(toast), 2);
  expect(await clipHasOutlineColor(page, clip, `${name}-shown`)).toBe(true);

  await expect(toast).toBeHidden();
  expect(await clipHasOutlineColor(page, clip, `${name}-hidden`)).toBe(false);
}

async function openDialog(page: Page): Promise<void> {
  await page.getByTestId('open-dialog').click();
  await expect(page.getByTestId('native-dialog')).toBeVisible();
  expect(await page.getByTestId('native-dialog').evaluate((dialog) => dialog.matches(':modal'))).toBe(true);
}

test('outline over a modal dialog', async ({ page }) => {
  await openHome(page);
  await openDialog(page);
  const button = page.getByTestId('dialog-button');

  await expectOutlineDrawn(page, button, 'dialog-outline');

  await pick(page, button);
  await expect.poll(() => readClipboard(page)).toContain('Element: <button> "Confirm"');
  await expectToastDrawn(page, 'dialog-toast');
});

test('outline over a popover', async ({ page }) => {
  await openHome(page);
  await page.getByTestId('open-popover').click();
  const popover = page.getByTestId('popover');
  await expect(popover).toBeVisible();
  expect(await popover.evaluate((el) => el.matches(':popover-open'))).toBe(true);
  const button = page.getByTestId('popover-button');

  await expectOutlineDrawn(page, button, 'popover-outline');

  await pick(page, button);
  await expect.poll(() => readClipboard(page)).toContain('"Inside popover"');
});

test('dialog opened after a pick', async ({ page }) => {
  await openHome(page);
  await pick(page, page.getByTestId('counter-button'));
  await expect.poll(() => readClipboard(page)).toContain('Element: <button> "Count"');
  await openDialog(page);
  const button = page.getByTestId('dialog-button');

  await expectOutlineDrawn(page, button, 'dialog-after-pick-outline');

  await pick(page, button);
  await expect.poll(() => readClipboard(page)).toContain('Element: <button> "Confirm"');
  await expectToastDrawn(page, 'dialog-after-pick-toast');
});
