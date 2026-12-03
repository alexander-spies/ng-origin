// Picks elements in the running demo the way a user does and reports what ng-origin made of them.
//   node .agents/skills/origin-demo/scripts/pick.mjs <selector> [<selector>…] [--url <url>] [--keys alt|ctrl-shift]
//                                                    [--out <dir>]
// Opens <url> (default http://localhost:4310/) in Playwright's Chromium with clipboard access and waits for
// window.ngOrigin. For each selector it holds the pick keys over the first visible match (screenshot: outline and label),
// clicks (screenshot: toast) and lets go. The first selector is picked, each further one appended, as Alt+Shift+Click
// does. Then it prints the copied text (window.ngOrigin.last), whether the clipboard holds the same text, and the
// browser's console errors and warnings.
// Exit codes: 0 done, 1 page, runtime or element not reachable, or no block copied, 2 bad arguments, 3 Playwright or
// Chromium missing.
import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = 'usage: node pick.mjs <selector> [<selector>…] [--url <url>] [--keys alt|ctrl-shift] [--out <dir>]';
const OPTIONS = ['url', 'keys', 'out'];

/** The selectors and options of a command line; throws on anything else. */
export function parseArgs(argv) {
  const options = { selectors: [], url: 'http://localhost:4310/', keys: 'alt', out: undefined };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      options.selectors.push(arg);
      continue;
    }
    const name = arg.slice(2);
    if (!OPTIONS.includes(name)) throw new Error(`unknown option ${arg}`);
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`${arg} needs a value`);
    options[name] = value;
  }
  if (options.selectors.length === 0) throw new Error('name at least one selector');
  if (options.keys !== 'alt' && options.keys !== 'ctrl-shift') throw new Error('--keys is alt or ctrl-shift');
  return options;
}

/** The keys a pick holds for the `modifier` option (runtime/src/config.ts): Shift added to Alt, or Alt to Ctrl+Shift, appends. */
export function pickKeys(keys, append) {
  if (keys === 'alt') return append ? ['Alt', 'Shift'] : ['Alt'];
  return append ? ['Control', 'Shift', 'Alt'] : ['Control', 'Shift'];
}

// The overlay's parts live in the shadow root of the element ng-origin adds to the page.
const PART = (name) => `document.querySelector('[data-ng-origin]')?.shadowRoot?.querySelector('[part="${name}"]')`;
const shown = (name) => `${PART(name)}?.style.display === 'block'`;

function report(messages) {
  console.log(
    messages.length ? `\nconsole:\n${messages.map((m) => `  ${m}`).join('\n')}` : '\nconsole: no errors or warnings',
  );
}

async function main(options) {
  let chromium;
  try {
    ({ chromium } = await import('@playwright/test'));
  } catch {
    console.error('Playwright is missing: run npm install in the repo root');
    return 3;
  }
  const out = options.out ?? mkdtempSync(join(tmpdir(), 'ng-origin-pick-'));
  mkdirSync(out, { recursive: true });
  let browser;
  try {
    browser = await chromium.launch();
  } catch (error) {
    console.error(`Chromium did not start: ${String(error.message).split('\n')[0]}`);
    console.error('Install it once with: npx playwright install chromium');
    return 3;
  }
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const messages = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') messages.push(`${m.type()}: ${m.text()}`);
    });
    page.on('pageerror', (error) => messages.push(`uncaught: ${error.message}`));

    try {
      await page.goto(options.url);
    } catch {
      console.error(`${options.url} is not reachable: start the demo first (npx ng serve demo --port 4310)`);
      return 1;
    }
    try {
      await page.waitForFunction(() => 'ngOrigin' in window, undefined, { timeout: 30_000 });
    } catch {
      console.error('window.ngOrigin never appeared: the runtime did not start');
      report(messages);
      return 1;
    }
    console.log(`url: ${page.url()}`);

    for (const [i, selector] of options.selectors.entries()) {
      const target = page.locator(selector).first();
      try {
        await target.waitFor({ state: 'visible', timeout: 15_000 });
      } catch {
        console.error(`no visible element matches ${selector}`);
        report(messages);
        return 1;
      }
      await target.scrollIntoViewIfNeeded();
      const box = await target.boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const before = await page.evaluate(() => window.ngOrigin.last);
      const keys = pickKeys(options.keys, i > 0);
      const hover = join(out, `${i + 1}-hover.png`);
      let outline = true;
      for (const key of keys) await page.keyboard.down(key);
      try {
        await page.mouse.move(x, y);
        await page.waitForFunction(shown('outline'), undefined, { timeout: 2_000 }).catch(() => (outline = false));
        await page.screenshot({ path: hover });
        await page.mouse.click(x, y);
      } finally {
        for (const key of [...keys].reverse()) await page.keyboard.up(key);
      }
      try {
        await page.waitForFunction((previous) => window.ngOrigin.last !== previous, before, { timeout: 5_000 });
      } catch {
        console.error(`${selector}: the click copied no block`);
        report(messages);
        return 1;
      }
      const expected = i === 0 ? 'ng-origin: copied' : 'ng-origin: appended';
      const toastShown = `${shown('toast')} && (${PART('toast')}.textContent.startsWith('${expected}') || ${PART('toast')}.textContent.startsWith('ng-origin: copy failed'))`;
      await page.waitForFunction(toastShown, undefined, { timeout: 3_000 }).catch(() => undefined);
      const toastText = await page.evaluate(`${PART('toast')}?.textContent ?? null`);
      const toast = join(out, `${i + 1}-toast.png`);
      await page.screenshot({ path: toast });
      console.log(`\n${i + 1}. ${i === 0 ? 'picked' : 'appended'} ${selector} (${keys.join('+')}+Click)`);
      if (!outline) console.log('   no outline showed while the keys were held');
      console.log(`   toast: ${toastText ?? 'none'}`);
      console.log(`   screenshots: ${hover}, ${toast}`);
    }

    const last = await page.evaluate(() => window.ngOrigin.last);
    const clipboard = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
    const same = clipboard === last ? 'the same text' : clipboard === null ? 'not readable' : 'different text';
    console.log(`\nwindow.ngOrigin.last:\n${last}\n\nclipboard: ${same}`);
    report(messages);
    return 0;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`${error.message}\n${USAGE}`);
    process.exit(2);
  }
  process.exit(await main(options));
}
