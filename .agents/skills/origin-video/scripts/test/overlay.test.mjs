import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { app } from '../lib/beats.mjs';
import { WIN } from '../lib/look.mjs';
import { TOAST_MS, hoverTrack, overlayHtml, toast } from '../lib/overlay.mjs';
import { TL } from '../lib/timeline.mjs';

// measured marks of the tour (coords.json, stage space)
const ARCHIVE = { x: 731.7, y: 243, w: 76.6, h: 32 };
const SHELL = { x: 496, y: 226, w: 369.3, h: 124 };
const steps = [
  { t: 0.6, box: SHELL, label: 'tour-card-shell in Widget' },
  { t: 1.4, box: ARCHIVE, label: 'button ui-button in Widget' },
];

// an element's inline style as numbers where they are px
const style = (html, id) => {
  const m = html.match(new RegExp(`id="${id}"[^>]*style="([^"]*)"`));
  assert.ok(m, `no element #${id} with a style`);
  return Object.fromEntries(
    m[1]
      .split(';')
      .filter(Boolean)
      .map((d) => {
        const [k, v] = d.split(':');
        return [k.trim(), /^-?[\d.]+px$/.test(v.trim()) ? Number(v.trim().slice(0, -2)) : v.trim()];
      }),
  );
};
// the CSS rule of a class
const rule = (html, cls) => html.match(new RegExp(`\\.${cls}\\{([^}]*)\\}`))?.[1] ?? '';

test('the overlay layer is the app window: the tool draws in the viewport, the film in the window', () => {
  const html = overlayHtml('a', steps);
  const layer = rule(html, 'ngo-ov');
  assert.match(layer, new RegExp(`left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px`));
  assert.match(layer, /overflow:hidden/);
});

test('the outline is drawn around the box as the tool draws it: 2 px outside, its inside edge on the box', () => {
  const html = overlayHtml('a', steps);
  const o = style(html, 'a-ovo1');
  // overlay.ts: left = rect.left - 2, top = rect.top - 2, width + 4, height + 4, a 2 px border inside that box
  assert.equal(WIN.x + o.left + 2, ARCHIVE.x);
  assert.equal(WIN.y + o.top + 2, ARCHIVE.y);
  assert.equal(o.width - 4, ARCHIVE.w);
  assert.equal(o.height - 4, ARCHIVE.h);
  assert.match(rule(html, 'ngo-ovo'), /box-sizing:border-box;border:2px solid #FF00C8/);
});

test("the label sits on the box's top edge, at the outline's left, in the tool's look", () => {
  const html = overlayHtml('a', steps);
  const l = style(html, 'a-ovl1');
  // overlay.ts: top = rect.top - 24 for a label 20 px high (16 px line, 2 px padding): its bottom 4 px above the box,
  // 2 px above the outline; left = max(rect.left - 2, 0)
  assert.equal(WIN.y + l.top + 20, ARCHIVE.y - 4);
  assert.equal(WIN.x + l.left, ARCHIVE.x - 2);
  const css = rule(html, 'ngo-ovl');
  assert.match(css, /padding:2px 6px;font:12px\/16px monospace;color:#fff;background:#1A1A1A/);
  assert.match(css, /white-space:nowrap/);
  assert.match(html, /id="a-ovl1"[^>]*>button ui-button in Widget<\/div>/);
});

test('the label flips under the box near the top edge and stays inside the left edge', () => {
  const top = { x: WIN.x + 100, y: WIN.y + 23, w: 50, h: 10 };
  const left = { x: WIN.x + 1, y: WIN.y + 300, w: 50, h: 10 };
  const html = overlayHtml('a', [
    { t: 0, box: top, label: 'a in X' },
    { t: 1, box: left, label: 'b in X' },
  ]);
  // overlay.ts: rect.top < 24 puts the label at rect.bottom + 4
  assert.equal(WIN.y + style(html, 'a-ovl0').top, top.y + top.h + 4);
  assert.equal(style(html, 'a-ovl1').left, 0);
  const below = overlayHtml('a', [{ t: 0, box: { ...top, y: WIN.y + 24 }, label: 'c in X' }]);
  assert.equal(WIN.y + style(below, 'a-ovl0').top, WIN.y + 24 - 24);
});

// the real toast after the Archive pick (real-output.json, toasts.archive): start.ts names the declaring component
const TOAST = 'ng-origin: copied Widget';

test("the toast is the tool's: bottom right, 16 px from the window's edges, with the real text it is given", () => {
  const html = overlayHtml('a', steps, TOAST);
  const css = rule(html, 'ngo-ovt');
  assert.match(css, /right:16px;bottom:16px/);
  assert.match(
    css,
    /padding:8px 12px;font:13px\/18px monospace;color:#fff;background:#1A1A1A;border:2px solid #FF00C8/,
  );
  assert.match(html, /id="a-ovt"[^>]*>ng-origin: copied Widget<\/div>/);
  // the text comes from the film, never from the pattern
  assert.doesNotMatch(
    readFileSync(new URL('../lib/overlay.mjs', import.meta.url), 'utf8'),
    /ng-origin: (copied|appended)/,
  );
  assert.doesNotMatch(overlayHtml('a', steps), /ngo-ovt"/, 'no toast without its text');
});

test('the outline snaps from box to box, and a step without a box hides it', () => {
  const tl = new TL();
  hoverTrack(tl, 'a', [...steps, { t: 2.2, box: null }]);
  const js = String(tl);
  for (const [i, s] of steps.entries()) {
    assert.match(js, new RegExp(`tl\\.set\\("#a-ovo${i}, #a-ovl${i}", \\{"opacity":1\\}, ${s.t}\\);`));
  }
  assert.match(js, /tl\.set\("#a-ovo0, #a-ovl0", \{"opacity":0\}, 1\.4\);/);
  assert.match(js, /tl\.set\("#a-ovo1, #a-ovl1", \{"opacity":0\}, 2\.2\);/);
});

test('the toast shows for the 2 s the tool keeps it', () => {
  const tl = new TL();
  toast(tl, 'a', 3.1);
  assert.equal(TOAST_MS, 2000);
  assert.match(String(tl), /tl\.set\("#a-ovt", \{"opacity":1\}, 3\.1\);/);
  assert.match(String(tl), /tl\.set\("#a-ovt", \{"opacity":0\}, 5\.1\);/);
});

const ctx = {
  state: (ref, wid) => `<div class="ngo"><span id="${wid}-x">${ref}</span></div>`,
  box: (key) => ({ 'dashboard.archive': ARCHIVE, 'dashboard.card-shell': SHELL })[key],
};
const beat = (overlay) =>
  app(
    {
      id: 'pick',
      dur: 6,
      wins: [['tour/dashboard']],
      cap: 'Alt+Click. **Copied.**',
      cam: [{ t: 0, cx: 960, cy: 540, z: 1 }],
      overlay,
    },
    ctx,
  );

test('an app beat draws the overlay over its marks, in the camera, and toasts on the pick', () => {
  const { html } = beat({
    hover: [
      { t: 0.8, mark: 'dashboard.card-shell', label: 'tour-card-shell in Widget' },
      { t: 1.6, mark: 'dashboard.archive', label: 'button ui-button in Widget' },
    ],
    pick: { t: 2.4, mark: 'dashboard.archive', toast: TOAST },
  });
  const cam = html.indexOf('id="pick-cam"');
  assert.ok(cam > 0 && html.indexOf('class="ngo-ov"') > cam, 'the overlay moves with the camera');
  assert.ok(html.indexOf('class="ngo-ov"') > html.indexOf('id="pick-w0"'), 'the overlay lies over the window');
  assert.equal(WIN.x + style(html, 'pick-ovo1').left + 2, ARCHIVE.x);
  assert.match(html, /tl\.set\("#pick-ovt", \{"opacity":1\}, 2\.4\);/);
  assert.match(html, /id="pick-ovt"[^>]*>ng-origin: copied Widget</);
});

test('a pick needs the real toast text', () => {
  assert.throws(
    () =>
      beat({
        hover: [{ t: 0.8, mark: 'dashboard.archive', label: 'button ui-button in Widget' }],
        pick: { t: 2.4, mark: 'dashboard.archive' },
      }),
    /pick\.toast/,
  );
});

test('a pick must land on the mark the outline is on', () => {
  assert.throws(
    () =>
      beat({
        hover: [{ t: 0.8, mark: 'dashboard.card-shell', label: 'tour-card-shell in Widget' }],
        pick: { t: 2.4, mark: 'dashboard.archive', toast: TOAST },
      }),
    /pick.*dashboard\.archive.*dashboard\.card-shell/,
  );
});
