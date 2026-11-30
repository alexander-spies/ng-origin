import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { TITLE_LOCKUP, end, readLogo, title } from '../lib/cards.mjs';

const LINE = 'Alt+Click any element. **Copy where it comes from.**';
const svg = readFileSync(new URL('../../../../../docs/assets/brand/logo-horizontal-dark.svg', import.meta.url), 'utf8');
const ds = (re) => [...svg.matchAll(re)].map((m) => m[1]);
const glyphs = ds(/<path d="([^"]+)" transform="translate\([^)]*\) scale\(0\.050781/g);
const shield = ds(/<path d="([^"]+)" fill="none"/g);
const t = (o = {}) => title({ id: 'title', dur: 2.8, line: LINE, ...o });
const e = (o = {}) => end({ id: 'end', dur: 4, command: 'npm i -D ng-origin', ...o });

test('the brand file has the shapes the cards draw', () => {
  assert.equal(glyphs.length, 9, 'ng-origin has nine glyphs');
  assert.equal(shield.length, 3, 'shield, pin, crosshair');
});

test('the title holds the shield and the nine glyphs from the brand file', () => {
  const { html } = t();
  for (const d of [...shield, ...glyphs]) assert.ok(html.includes(`d="${d}"`), d.slice(0, 24));
  assert.equal([...html.matchAll(/class="l-ch"/g)].length, 9);
  assert.match(html, /<circle[^>]*cx="256" cy="242" r="42"/);
});

test('the title line is the tagline, its second sentence in magenta', () => {
  const { html } = t();
  const line = html.match(/<p class="t-line-txt"[^>]*>(.*?)<\/p>/)[1];
  assert.equal(line.replace(/<[^>]*>/g, ''), 'Alt+Click any element. Copy where it comes from.');
  assert.match(line, /<span class="w em">Copy <\/span>/);
  assert.doesNotMatch(line, /class="w em">Alt/);
});

test('the lockup lands within the title, and the title is 2.5 to 3 seconds', () => {
  assert.ok(TITLE_LOCKUP > 1 && TITLE_LOCKUP < 2.8);
  const { html } = t();
  assert.match(html, /data-duration="2.8"/);
  // the line, the last arrival, is in by then
  const at = Number(html.match(/tl\.fromTo\("#title-line \.w"[^;]*, ([\d.]+)\);/)[1]);
  assert.ok(at + 0.3 + 0.07 * 7 <= TITLE_LOCKUP + 0.001, 'the line has landed');
});

test('one magenta shine runs across the lockup', () => {
  const { html } = t();
  assert.equal([...html.matchAll(/tl\.fromTo\("#title-band"/g)].length, 1);
  assert.match(html, /<mask id="title-mask"/);
  assert.doesNotMatch(html, /<canvas|webgl|getContext/);
});

test('the fold is off unless asked for', () => {
  assert.doesNotMatch(t().html, /title-fold/);
  const { html } = t({ fold: true });
  assert.match(html, /id="title-fold"/);
  assert.match(html, /border:2px solid #FF00C8/);
});

test('the end card shows the lockup and the command, in mono, without thanks', () => {
  const { html } = e();
  assert.equal([...html.matchAll(/id="end-k\d+"/g)].length, 'npm i -D ng-origin'.length);
  assert.match(html, /JBM Origin/);
  for (const d of [...shield, ...glyphs]) assert.ok(html.includes(`d="${d}"`));
  assert.doesNotMatch(html, /thank/i);
});

test('no prism colour is left on the cards', () => {
  for (const { html } of [t({ fold: true }), e({ line: 'x' })])
    assert.doesNotMatch(html, /#078bfa|#00cfea|#244bff|#a20cf0|#080d19|#f1f5f9|rgb\(36 75 255|radial-gradient/i);
});

test('the symbol ratio comes from the brand file, not from a constant', () => {
  assert.match(readFileSync(new URL('../lib/cards.mjs', import.meta.url), 'utf8'), /logo-horizontal-dark\.svg/);
});

test('the lockup box ends at the wordmark ink, not at a constant', () => {
  const { box } = readLogo();
  // the last glyph, n: translate x 657.97, drawn to x 1061 at scale 0.050781, plus the 8 unit margin
  const inkRight = 657.97 + 1061 * 0.050781;
  assert.ok(Math.abs(box.x + box.w - (inkRight + 8)) < 3, `right edge ${box.x + box.w}`);
  assert.ok(box.x + box.w <= 1000, 'inside the file viewBox');
  // a glyph at another scale moves the edge with it
  const tmp = new URL('../zz-logo.svg', import.meta.url);
  writeFileSync(tmp, svg.replaceAll('scale(0.050781 -0.050781)', 'scale(0.07 -0.07)'));
  try {
    assert.ok(readLogo(tmp).box.w > box.w + 20);
  } finally {
    rmSync(tmp);
  }
});
