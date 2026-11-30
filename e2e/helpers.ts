import type { Locator, Page } from '@playwright/test';
import type { NgOriginGlobal } from 'ng-origin';
import { PNG } from 'pngjs';

import { OUTLINE_COLOR } from '../projects/ng-origin/runtime/src/overlay/colors';

/** The red, green and blue channels of the overlay's outline and toast border colour. */
export const OUTLINE_RGB = parseRgb(OUTLINE_COLOR);

function parseRgb(color: string): readonly [number, number, number] {
  const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
  if (!match) {
    throw new Error(`Not an rgb() colour: ${color}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Whether any pixel of the PNG is within `tolerance` of `rgb` on each of the three channels. */
export function hasColor(png: Buffer, rgb: readonly [number, number, number], tolerance = 12): boolean {
  const { data } = PNG.sync.read(png);
  for (let i = 0; i < data.length; i += 4) {
    if (
      Math.abs(data[i] - rgb[0]) <= tolerance &&
      Math.abs(data[i + 1] - rgb[1]) <= tolerance &&
      Math.abs(data[i + 2] - rgb[2]) <= tolerance
    ) {
      return true;
    }
  }
  return false;
}

/** `window` with the runtime's global, which is absent until the runtime has started. */
export interface NgOriginWindow {
  readonly ngOrigin?: NgOriginGlobal;
}

/** Opens `url` and waits for `window.ngOrigin`, which the runtime defines after bootstrap. */
export async function gotoReady(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await waitForNgOrigin(page);
}

/** Waits for `window.ngOrigin`. The runtime is loaded by a dynamic import after bootstrap. */
export async function waitForNgOrigin(page: Page): Promise<void> {
  await page.waitForFunction(() => 'ngOrigin' in window);
}

/**
 * Returns the origin block that `ngOrigin.describe` produces for the first element matching `selector`. Waits for the
 * element too: a lazy route can render after the runtime is up.
 */
export async function describeBySelector(page: Page, selector: string): Promise<string> {
  await waitForNgOrigin(page);
  await page.locator(selector).first().waitFor({ state: 'attached' });
  return page.evaluate((query) => {
    const element = document.querySelector(query);
    if (!element) {
      throw new Error(`No element matches ${query}`);
    }
    const api = (window as unknown as NgOriginWindow).ngOrigin;
    if (!api) {
      throw new Error('window.ngOrigin is not available');
    }
    return api.describe(element);
  }, selector);
}

/** Returns the origin block that `ngOrigin.describe` produces for the element with the given `data-testid`. */
export async function describeByTestId(page: Page, testId: string): Promise<string> {
  return describeBySelector(page, `[data-testid="${testId}"]`);
}

/**
 * Matches the whole block line `<text> (<path>/<file>.ts:<line>)`, the way an app component is written. The path
 * format is left open; only the file name and a line number are checked.
 */
export function lineWithSource(text: string, file: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(String.raw`^${escaped} \(.*${file}\.ts:\d+\)$`, 'm');
}

export async function readClipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

export async function writeClipboard(page: Page, text: string): Promise<void> {
  await page.evaluate((value) => navigator.clipboard.writeText(value), text);
}

/** Clicks the centre of `target` while holding the given modifier keys. */
export async function pick(
  page: Page,
  target: Locator,
  modifiers: ('Alt' | 'Shift' | 'Control')[] = ['Alt'],
): Promise<void> {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error('Target has no bounding box');
  }
  for (const key of modifiers) {
    await page.keyboard.down(key);
  }
  try {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  } finally {
    for (const key of [...modifiers].reverse()) {
      await page.keyboard.up(key);
    }
  }
}
