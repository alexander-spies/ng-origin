// Keeps the GitHub Pages site (docs/index.html) honest: its setup lines match the README, everything it loads comes
// from docs/ through relative paths (the site lives under /ng-origin/), and the film carries its credit and licence.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const page = readFileSync(join(DOCS, 'index.html'), 'utf8');
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');

/** Every value of `attr="…"` in the page. */
const attrs = (attr) => [...page.matchAll(new RegExp(`\\s${attr}="([^"]*)"`, 'g'))].map((m) => m[1]);
const cssUrls = () => [...page.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1]);
/** The `href` of links that take the reader elsewhere, which may point outside the site. */
const anchorHrefs = new Set([...page.matchAll(/<a\s[^>]*href="([^"]*)"/g)].map((m) => m[1]));

test('the install command and the provider import match the README', () => {
  for (const line of ['npm i -D ng-origin', "import { provideNgOrigin } from 'ng-origin';"]) {
    assert.ok(page.includes(line), `page lacks: ${line}`);
    assert.ok(readme.includes(line), `README lacks: ${line}`);
  }
});

test('the Template line names the setup the README requires for it', () => {
  for (const text of [page, readme]) assert.ok(text.includes('enableTemplateSourceLocations'));
});

test('every Alt shortcut on the page names its Mac key too', () => {
  const hero = page.match(/<div class="hero">([\s\S]*?)<\/div>/)[1];
  assert.match(hero, /<kbd>⌥<\/kbd>/, 'hero');
  for (const [, title] of page.matchAll(/<div class="step">\s*<b>([\s\S]*?)<\/b>/g)) {
    if (title.includes('Alt')) assert.match(title, /<kbd>⌥<\/kbd>/, title);
  }
  const keys = page.match(/<table>([\s\S]*?)<\/table>/)[1];
  for (const mac of ['<kbd>⌥</kbd> Click', '<kbd>⌥</kbd><kbd>⇧</kbd> Click']) assert.ok(keys.includes(mac), mac);
  assert.match(page.match(/<meta\s+name="description"\s+content="([^"]+)"/)[1], /⌥ Click/);
});

test('the README names the Mac shortcuts', () => {
  for (const mac of ['⌥ Click', '⌥⇧ Click']) assert.ok(readme.includes(mac), mac);
});

test('the footer keeps the code licence apart from the film', () => {
  assert.ok(page.includes('Code: MIT'), 'footer should say Code: MIT');
  assert.ok(page.includes('https://github.com/alexander-spies/ng-origin/blob/main/docs/assets/video/LICENSE.md'));
  assert.doesNotMatch(page, /<span>MIT<\/span>/);
});

test('every local reference is relative and exists under docs/', () => {
  const refs = [...attrs('src'), ...attrs('href'), ...attrs('poster'), ...cssUrls()].filter(
    (ref) => !(anchorHrefs.has(ref) && /^(https?:|mailto:|#|\.\/$)/.test(ref)) && !/^https?:/.test(ref),
  );
  assert.ok(refs.length > 0);
  for (const ref of refs) {
    assert.ok(!ref.startsWith('/'), `absolute path breaks under /ng-origin/: ${ref}`);
    assert.ok(existsSync(join(DOCS, ref)), `missing under docs/: ${ref}`);
  }
});

test('nothing is loaded from another site', () => {
  for (const ref of [...attrs('src'), ...attrs('poster'), ...cssUrls()]) {
    assert.doesNotMatch(ref, /^https?:/, ref);
  }
  for (const [link] of page.matchAll(/<link\s[^>]*>/g)) {
    assert.doesNotMatch(link, /href="https?:/, link);
  }
  assert.doesNotMatch(page, /<script\s[^>]*src=/);
});

test('the film autoplays muted, with controls and a poster', () => {
  const video = page.match(/<video\s[^>]*>/)?.[0] ?? '';
  // The user's call (2026-12-03): the film autoplays. Browsers only autoplay muted media, so it starts muted and the
  // controls turn the voice on.
  for (const part of ['autoplay', 'muted', 'playsinline', 'controls', 'poster="']) {
    assert.ok(video.includes(part), `video lacks ${part}: ${video}`);
  }
  assert.doesNotMatch(video, /preload="none"/);
});

test('the film stops autoplaying when the reader prefers reduced motion', () => {
  const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(script.includes("matchMedia('(prefers-reduced-motion: reduce)')"));
  assert.match(script, /removeAttribute\('autoplay'\)/);
  assert.match(script, /\.pause\(\)/);
});

test('the film carries its voice credit and a licence that is not MIT', () => {
  assert.ok(page.includes('Voice: elevenlabs.io'));
  const licence = readFileSync(join(DOCS, 'assets/video/LICENSE.md'), 'utf8');
  assert.match(licence, /elevenlabs\.io/);
  assert.match(licence, /not .*MIT/s);
});

test('the social preview is an absolute URL on the Pages host', () => {
  const image = page.match(/<meta\s+property="og:image"\s+content="([^"]+)"/)?.[1];
  assert.equal(image, 'https://alexander-spies.github.io/ng-origin/assets/brand/social-preview.png');
});

test("the header's shield has a white pin, so it shows on the dark ground", () => {
  const src = page.match(/<a class="brand"[^>]*>\s*<img src="([^"]+)"/)[1];
  const svg = readFileSync(join(DOCS, src), 'utf8');
  const strokes = [...svg.matchAll(/stroke="(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1].toUpperCase());
  assert.deepEqual([...new Set(strokes)].sort(), ['#FF00C8', '#FFFFFF']);
});

test("the favicon's pin is dark on a light tab strip and white on a dark one, with a PNG fallback", () => {
  const icons = [...page.matchAll(/<link\s[^>]*rel="icon"[^>]*>/g)].map((m) => m[0]);
  assert.ok(
    icons.some((link) => link.includes('type="image/png"')),
    'no PNG fallback',
  );
  // Last, so browsers that read SVG favicons take it over the PNG.
  const svgLink = icons.at(-1);
  assert.match(svgLink, /type="image\/svg\+xml"/);
  const svg = readFileSync(join(DOCS, svgLink.match(/href="([^"]+)"/)[1]), 'utf8');
  const dark = svg.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*\.([\w-]+)\s*\{\s*stroke:\s*(#[0-9A-Fa-f]{6})/);
  assert.ok(dark, 'no rule for a dark color scheme');
  assert.equal(dark[2].toUpperCase(), '#FFFFFF');
  const pin = [...svg.matchAll(new RegExp(`<path[^>]*class="${dark[1]}"[^>]*>`, 'g'))];
  const strokes = pin.map((m) => m[0].match(/stroke="(#[0-9A-Fa-f]{6})"/)[1].toUpperCase());
  assert.deepEqual(strokes, ['#1A1A1A', '#1A1A1A'], 'pin and crosshair');
});

test('GitHub Pages serves the files as they are', () => {
  assert.ok(existsSync(join(DOCS, '.nojekyll')));
});
