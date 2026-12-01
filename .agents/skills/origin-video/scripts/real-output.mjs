// Records ng-origin's real output from the tour app, for the tour film.
//   node real-output.mjs
// Serves dist/tour/browser on :4430 (build it first: npm run build:lib && npx ng build ui-kit && npx ng build tour -c development), holds Alt
// and hovers every mark to read the overlay label, then Alt+Clicks Archive and a menu item and Alt+Shift+Clicks a second
// element, reading window.ngOrigin.last and the toast each time. Writes .videos/reference/tour/real-output.json
// ({ marks, labels, blocks: { archive, menuItem, appended }, toasts: { archive, appended } }). Every text the film shows
// comes from that file.
// Asserts the parts of the output the film relies on and exits 1 naming the missing part.
/* global document, window -- page.evaluate runs in the browser */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..');
const OUT = join(ROOT, '.videos', 'reference', 'tour', 'real-output.json');
const DIST = join(ROOT, 'dist', 'tour', 'browser');
const PORT = 4430;
const VIEWPORT = { width: 1440, height: 900 };

// The single source for the marks: mark -> CSS selector. A later task copies these into the lift config.
export const MARKS = {
  archive: '.widget__archive',
  'menu-trigger': '.widget__menu-trigger',
  'menu-item': '.widget__menu-item',
  widget: '.widget',
  'card-shell': '.card-shell',
  link: '.dashboard__link',
  'second-target': '.widget__title',
};

// Where to hover a mark, as an offset from its top-left corner. The default is the center. A container is hovered in its
// padding, where the pointer is over the container itself and not over a child.
const HOVER_AT = { widget: { x: 2, y: 2 }, 'card-shell': { x: 8, y: 8 } };

const fail = (message) => {
  console.error(`real-output: ${message}`);
  process.exitCode = 1;
};

const waitForServer = async () => {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`the server on :${PORT} did not start`);
};

const run = async () => {
  const { chromium } = createRequire(join(ROOT, 'package.json'))('@playwright/test');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForFunction(() => Boolean(window.ngOrigin));
    const target = (mark) => page.locator(MARKS[mark]).first();
    const label = () =>
      page.evaluate(
        () =>
          document.querySelector('[data-ng-origin]')?.shadowRoot?.querySelector('[part=label]')?.textContent?.trim() ??
          '',
      );
    const hover = async (mark) => {
      await target(mark).waitFor();
      await page.keyboard.down('Alt');
      await page.mouse.move(0, 0);
      await target(mark).hover({ position: HOVER_AT[mark] });
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-ng-origin]')?.shadowRoot?.querySelector('[part=label]');
        return Boolean(el?.textContent?.trim());
      });
      const text = await label();
      await page.keyboard.up('Alt');
      return text;
    };
    // the overlay's toast, as the tool shows it after the copy (overlay.ts: part "toast" in its shadow root)
    const toastEl = () => document.querySelector('[data-ng-origin]')?.shadowRoot?.querySelector('[part=toast]');
    const pick = async (mark, modifiers) => {
      await target(mark).waitFor();
      await page.evaluate(`(${toastEl})()?.replaceChildren()`);
      await page.evaluate(() => (window.ngOrigin.last = undefined));
      await target(mark).click({ modifiers });
      await page.waitForFunction(() => Boolean(window.ngOrigin.last));
      await page.waitForFunction(`Boolean((${toastEl})()?.textContent?.trim())`);
      return {
        block: await page.evaluate(() => window.ngOrigin.last),
        toast: await page.evaluate(`(${toastEl})().textContent.trim()`),
      };
    };

    const labels = {};
    for (const mark of Object.keys(MARKS).filter((m) => m !== 'menu-item')) labels[mark] = await hover(mark);

    await target('menu-trigger').click();
    labels['menu-item'] = await hover('menu-item');
    const { block: menuItem } = await pick('menu-item', ['Alt']);
    await page.keyboard.press('Escape');

    const { block: archive, toast: archiveToast } = await pick('archive', ['Alt']);
    const { block: appended, toast: appendedToast } = await pick('second-target', ['Alt', 'Shift']);

    const blocks = { archive, menuItem, appended };
    const toasts = { archive: archiveToast, appended: appendedToast };
    const checks = [
      [
        archive.includes('Declared in: Widget (src/app/widget/widget.ts:'),
        'archive: `Declared in: Widget (src/app/widget/widget.ts:`',
      ],
      [
        archive.includes('Inside: UiButton <button ui-button> (ui-kit)'),
        'archive: `Inside: UiButton <button ui-button> (ui-kit)`',
      ],
      [
        !archive.includes('variant=secondary'),
        'archive: no `variant=secondary` (the film starts the button as primary)',
      ],
      [/Find:.*widget\.archive/.test(archive), 'archive: a `Find:` line with `widget.archive`'],
      [menuItem.includes('Rendered in: CDK overlay'), 'menuItem: `Rendered in: CDK overlay`'],
      [appended.includes('\n---\n'), 'appended: the `\\n---\\n` separator'],
      [toasts.archive === 'ng-origin: copied Widget', 'toasts.archive: `ng-origin: copied Widget`'],
      [toasts.appended === 'ng-origin: appended Widget', 'toasts.appended: `ng-origin: appended Widget`'],
    ];
    const missing = checks.filter(([ok]) => !ok).map(([, what]) => what);
    if (missing.length) {
      console.error(JSON.stringify({ blocks, toasts }, null, 2));
      throw new Error(`missing ${missing.join('; ')}`);
    }
    mkdirSync(join(OUT, '..'), { recursive: true });
    writeFileSync(OUT, `${JSON.stringify({ marks: MARKS, labels, blocks, toasts }, null, 2)}\n`);
    console.log(`real-output: wrote ${OUT}`);
  } finally {
    await browser.close();
  }
};

if (!existsSync(join(DIST, 'index.html'))) {
  fail(`${DIST} has no build; run: npm run build:lib && npx ng build ui-kit && npx ng build tour -c development`);
  process.exit();
}
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', DIST], {
  stdio: 'ignore',
});
try {
  await waitForServer();
  await run();
} catch (error) {
  fail(error.message);
} finally {
  server.kill();
}
