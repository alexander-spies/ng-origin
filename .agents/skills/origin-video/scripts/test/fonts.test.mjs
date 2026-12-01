import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fontFetches, localFonts } from '../lib/fonts.mjs';
import { BASE, FONTS } from '../lib/look.mjs';

// the tour app's own stack (projects/tour/src/styles.scss), as Chrome serialises it into the lift
const TOUR = '.ngo body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 14px; }';

test("the lift maps the app's sans stack onto the film's sans face", () => {
  assert.equal(localFonts(TOUR), '.ngo body { font-family: var(--sans, sans-serif); font-size: 14px; }');
  for (const stack of ['Inter, system-ui, sans-serif', "'Helvetica Neue', Arial", 'Roboto', '"Segoe UI"'])
    assert.equal(localFonts(`a{font-family:${stack}}`), 'a{font-family:var(--sans, sans-serif)}', stack);
});

test("the lift maps the app's mono stacks onto the film's mono face", () => {
  for (const stack of [
    'ui-monospace, SFMono-Regular, Menlo, monospace',
    '"JetBrains Mono", monospace',
    'Consolas, "Courier New"',
    'monospace',
  ])
    assert.equal(localFonts(`code{font-family:${stack}}`), 'code{font-family:var(--mono, monospace)}', stack);
});

test('the lift keeps keywords, the film faces and every other declaration', () => {
  for (const css of [
    'button{font-family:inherit;font:inherit}',
    'a{font-family:var(--sans, sans-serif)}',
    '.x{--font-size:14px;--font-weight:600;font-size:13px;font-weight:500}',
  ])
    assert.equal(localFonts(css), css);
});

test('the lift maps the family in a font shorthand and in font custom properties', () => {
  assert.equal(
    localFonts('a{font:500 13px/1.2 "Segoe UI", sans-serif}'),
    'a{font:500 13px/1.2 var(--sans, sans-serif)}',
  );
  assert.equal(localFonts('a{font: 12px Menlo, monospace}'), 'a{font: 12px var(--mono, monospace)}');
  assert.equal(localFonts(':root{--app-font: "Segoe UI", system-ui}'), ':root{--app-font: var(--sans, sans-serif)}');
});

test('the lift maps the fonts in inline styles, quotes encoded', () => {
  const html =
    '<div class="ngo" style="font-family: &quot;Segoe UI&quot;, sans-serif; color: red"><b>Segoe UI</b></div>';
  assert.equal(
    localFonts(html, { html: true }),
    '<div class="ngo" style="font-family: var(--sans, sans-serif); color: red"><b>Segoe UI</b></div>',
  );
});

test('a system font, a bundled name or a generic first family would make HyperFrames fetch from Google Fonts', () => {
  assert.deepEqual(fontFetches(TOUR), ['font-family: system-ui, -apple-system, "Segoe UI", sans-serif']);
  assert.deepEqual(fontFetches('a{font-family:Inter}'), ['font-family:Inter']);
  assert.deepEqual(fontFetches('a{font-family:var(--x, Roboto)}'), ['font-family:var(--x, Roboto)']);
  assert.deepEqual(fontFetches('a{font:12px Helvetica}'), ['font:12px Helvetica']);
});

test("the film's own faces, var() over them, keywords and a generic shorthand fetch nothing", () => {
  for (const css of [
    FONTS + BASE,
    "a{font-family:'JBM Origin',monospace}",
    'a{font-family:var(--sans, sans-serif)}',
    'a{font-family:inherit}',
    // the overlay's label and toast: a font shorthand with a generic family is not rewritten by HyperFrames
    'a{font:12px/16px monospace}',
  ])
    assert.deepEqual(fontFetches(css), [], css);
});
