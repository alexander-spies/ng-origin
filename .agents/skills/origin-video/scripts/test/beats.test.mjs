import assert from 'node:assert/strict';
import { test } from 'node:test';
import { app, code, enters, leaves, pointer, sceneCtx, tourCode } from '../lib/beats.mjs';
import { kinetic, slash, split } from '../lib/interstitials.mjs';
import { esc } from '../lib/look.mjs';

const ctx = { state: (ref, wid) => `<div class="ngv"><span id="${wid}-x">${ref}</span></div>` };
const hasSfx = (sfx, want) => sfx.some((s) => s[0] === want[0] && s[1] === want[1] && s[2] === want[2]);

test('app shows each state once', () => {
  const { html } = app(
    {
      id: 'a',
      dur: 6,
      wins: [['video/btn'], ['video/btn-ghost']],
      cap: 'One. **Two.**',
      cam: [{ t: 0, cx: 960, cy: 540, z: 1 }],
    },
    ctx,
  );
  const wins = [...html.matchAll(/<div id="a-w(\d)" class="win"[^>]*>/g)];
  assert.equal(wins.length, 2);
  assert.doesNotMatch(wins[0][0], /opacity:0/);
  assert.match(wins[1][0], /opacity:0/);
  assert.ok(html.includes('video/btn-ghost'));
});

test('app applies a state transform', () => {
  const { html } = app(
    {
      id: 'a',
      dur: 6,
      wins: [['video/btn', (h) => h.replace('video/btn', 'changed')]],
      cap: 'x',
      cam: [{ t: 0, cx: 960, cy: 540, z: 1 }],
    },
    ctx,
  );
  assert.ok(html.includes('changed'));
});

test('clicks bring a ring and a sound', () => {
  const { html, sfx } = app(
    {
      id: 'a',
      dur: 6,
      wins: [['video/btn']],
      cap: 'x',
      cam: [{ t: 0, cx: 960, cy: 540, z: 1 }],
      cur: [
        { t: 0, x: 100, y: 100 },
        { t: 1, x: 200, y: 200 },
      ],
      vis: [0.9, 1.2],
      clicks: [
        { t: 1.4, x: 200, y: 200 },
        { t: 3, x: 300, y: 300 },
      ],
    },
    ctx,
  );
  assert.equal([...html.matchAll(/class="rip"/g)].length, 2);
  assert.ok(hasSfx(sfx, ['click', 1.38, 0.6]));
  assert.ok(hasSfx(sfx, ['click', 2.98, 0.6]));
});

test('whips in and out', () => {
  const { sfx } = app(
    { id: 'a', dur: 6, wins: [['video/btn']], cap: 'x', cam: [{ t: 0, cx: 960, cy: 540, z: 1 }] },
    ctx,
  );
  assert.ok(hasSfx(sfx, ['whoosh-short', 5.78, 0.4]));
});

test('code types its line at 34 cps', () => {
  const src = ['@Showcase({', "    title: 'Field',", 'template: \'<input uiInput placeholder="x" />\'', '})'];
  const line = "    inputs: { label: 'E-Mail' } },";
  const { html } = code(
    {
      id: 'c',
      dur: 7,
      file: 'field.component.ts',
      src: [...src, line],
      typedLine: 4,
      t0: 1.4,
      cap: 'Compose. **Compiled.**',
      win: { states: ['video/compose-before', 'video/compose-after'], after: 3.45 },
      veil: true,
    },
    ctx,
  );
  assert.equal(line.trimStart().length, 30);
  const typed = 'abcdefghijklmnopqrstuvwxyz01234567';
  const { html: h34 } = code(
    { id: 'd', dur: 7, file: 'f.ts', src: [typed], typedLine: 0, t0: 1, cap: 'x', veil: false },
    ctx,
  );
  assert.match(h34, /"duration":1,"ease":"steps\(34\)"/);
  // highlight spans never nest, so a line's text ends at the first </span></span>
  const lines = [...html.matchAll(/id="c-i\d+">(.*?)<\/span><\/span>/g)].map((m) => m[1].replace(/<[^>]*>/g, ''));
  assert.deepEqual(
    lines,
    [...src, line].map((l) => esc(l)),
  );
  assert.match(html, /class="k-veil"/);
  assert.match(html, /id="c-w1" class="win"[^>]*opacity:0/);
});

test('code veils the window behind on the left only when asked', () => {
  const card = (veil) =>
    code({ id: 'c', dur: 7, file: 'f.ts', src: ['x'], typedLine: 0, t0: 1, cap: 'x', veil }, ctx).html;
  assert.match(card(true), /class="k-veil"/);
  assert.doesNotMatch(card(false), /class="k-veil"/);
});

// ng-prism's look: its blues and violets, the dark-blue veil and surfaces, glows of radial gradients
const PRISM =
  /#078bfa|#00cfea|#244bff|#a20cf0|#080d19|#7c8aa5|#cbd5e1|#f1f5f9|#86efac|#67e8f9|#e879f9|rgb\((36 75 255|0 207 234|162 12 240|7 139 250|8 13 25|13 19 42|17 24 39|241 245 249|160 230 255|190 240 255)|radial-gradient/i;

test('no prism colour or glow is left in the beats and interstitials', () => {
  const scenes = [
    app(
      {
        id: 'a',
        dur: 6,
        wins: [['video/btn']],
        cap: 'x',
        cam: [{ t: 0, cx: 960, cy: 540, z: 1 }],
        scan: true,
      },
      ctx,
    ),
    code(
      { id: 'c', dur: 7, file: 'f.ts', src: ["a: 'b'", '@C()', 'x'.repeat(90)], typedLine: 0, t0: 1, cap: 'x' },
      ctx,
    ),
    tourCode({ id: 't', dur: 10, file: 'f.ts', src: ['a', 'b'], typed: 1, t0: 1.4, seconds: 1, cap: 'x' }),
    slash({ id: 's1', dur: 1.9, chip: 'button.stories.ts', head: 'No **story files.**' }),
    split({ id: 's2', dur: 2.7, outs: [['Primary', 'color:#fff']], cap: 'x' }),
    kinetic({ id: 's3', dur: 2, text: 'Fast. **Really fast.**' }),
  ];
  for (const { html } of scenes) assert.doesNotMatch(html, PRISM, html.match(/data-composition-id="([^"]+)"/)[1]);
});

test("split draws the symbol at the brand file's own aspect, not at prism's", () => {
  const { html } = split({ id: 's2', dur: 2.7, outs: [['Primary', 'color:#fff']], cap: 'x' });
  const [, w, h] = html.match(/\.s-mark\{[^}]*width:([\d.]+)px;height:([\d.]+)px/);
  // logo-symbol-512.png is 512 x 512
  assert.equal(Number(w), Number(h));
});

test('tourCode types its block', () => {
  const { html, sfx } = tourCode(
    {
      id: 't',
      dur: 10,
      file: 'button.component.ts',
      src: ['@Showcase({', "    title: 'Button'", '})'],
      typed: 3,
      t0: 1.4,
      seconds: 2,
      cap: 'Annotate **it.**',
    },
    ctx,
  );
  assert.match(html, /window\.__timelines\["t"\]/);
  assert.ok(sfx.some((s) => s[0] === 'typing'));
});

test('interstitials register their timeline', () => {
  for (const { html } of [
    slash({ id: 's1', dur: 1.9, chip: 'button.stories.ts', head: 'No **story files.**' }),
    split({
      id: 's2',
      dur: 2.7,
      outs: [
        ['Primary', 'background:#2563eb;color:#fff'],
        ['Ghost', 'background:#0e1524'],
      ],
      cap: 'One. **Every state.**',
    }),
    kinetic({ id: 's3', dur: 2, text: 'Fast. **Really fast.**' }),
  ]) {
    const id = html.match(/data-composition-id="([^"]+)"/)[1];
    assert.ok(html.includes(`window.__timelines["${id}"] = tl`), id);
  }
});

test('the pointer is where the timeline moves the cursor; it says when it enters and leaves a box', () => {
  const cur = [
    { t: 0, x: 0, y: 0 },
    { t: 1, x: 0, y: 0 },
    { t: 2, x: 100, y: 50 },
  ];
  assert.deepEqual(pointer(cur, 0.5), { x: 0, y: 0 });
  // x eases power2.inOut, y sine.inOut: both halfway at half the time; at a quarter 2 * 0.25^2 and (1 - cos(pi/4)) / 2
  assert.deepEqual(pointer(cur, 1.5), { x: 50, y: 25 });
  const q = pointer(cur, 1.25);
  assert.equal(q.x, 12.5);
  assert.ok(Math.abs(q.y - 7.32) < 0.01, String(q.y));
  assert.deepEqual(pointer(cur, 3), { x: 100, y: 50 });
  // the first time it is inside (or outside), never before: x passes 50 at 1.5 s, and 10 at 1.2236 s
  assert.equal(enters(cur, { x: 50, y: 0, w: 100, h: 100 }), 1.5);
  assert.equal(leaves(cur, { x: -10, y: -10, w: 20, h: 20 }), 1.23);
  assert.equal(enters(cur, { x: 500, y: 0, w: 10, h: 10 }), null);
  assert.equal(enters(cur, { x: 50, y: 0, w: 100, h: 100 }, 0, 1.4), null);
});

test('sceneCtx finds measured marks and names a missing one', () => {
  const c = sceneCtx({ btn: { b: { x: 10, y: 20, w: 30, h: 40 } } });
  assert.deepEqual(c.box('btn.b'), { x: 10, y: 20, w: 30, h: 40 });
  assert.deepEqual(c.mid(c.box('btn.b'), 5), { x: 30, y: 40 });
  assert.throws(() => c.box('btn.nope'), /btn\.nope/);
  assert.deepEqual(sceneCtx(null).box('btn.nope'), { x: 0, y: 0, w: 0, h: 0 });
  assert.equal(c.enters, enters);
});

test('a code card can hide what its line adds in the state before', () => {
  const { html } = code(
    {
      id: 'c',
      dur: 7,
      file: 'f.ts',
      src: ['a'],
      typedLine: 0,
      t0: 1,
      cap: 'x',
      win: {
        states: [['video/compose', (h) => h.replace('<span', '<span style="opacity:0"')], 'video/compose'],
        after: 3,
      },
    },
    ctx,
  );
  assert.match(html, /id="c-w0" class="win"[^>]*><div class="ngv"><span style="opacity:0" id="c-w0-x">/);
  assert.match(html, /id="c-w1" class="win"[^>]*><div class="ngv"><span id="c-w1-x">/);
});

const card = (extra) => code({ id: 'c', dur: 8, file: 'f.ts', t0: 1.4, cap: 'x', typedLine: 0, ...extra }, ctx);

test('a code card fades its window when the line is typed', () => {
  const typed = 'x'.repeat(34);
  const { html } = card({ src: [typed], win: { states: ['video/a', 'video/a'] } });
  // typed from 1.4 s for 1 s, the window follows 0.1 s later
  assert.match(html, /tl\.fromTo\("#c-w1", \{"opacity":0\}, \{"opacity":1,[^}]*\}, 2\.5\);/);
});

test('a code card hides what its line adds in the window before', () => {
  const { html } = card({ src: ['a'], win: { states: ['video/a', 'video/a'], hide: ['[data-v=field]'] } });
  assert.match(html, /#c-w0 \[data-v=field\]\{opacity:0!important\}/);
  assert.doesNotMatch(html, /#c-w1 \[data-v=field\]/);
});

test('the fade on the right only comes with a line too long for the card', () => {
  assert.doesNotMatch(card({ src: ['short line'] }).html, /class="k-fade"/);
  assert.match(card({ src: ['x'.repeat(80)] }).html, /class="k-fade"/);
});

// ---------- origin blocks: a code card that holds a block, and the clipboard card of an app beat
const BLOCK = [
  'Element: <button> "Archive"',
  'Declared in: Widget (src/app/widget/widget.ts:15)',
  'Template: src/app/widget/widget.html:2',
  "Find: widget.archive · 'x'",
];
const lineTexts = (html, re) => [...html.matchAll(re)].map((m) => m[1].replace(/<[^>]*>/g, ''));

test('a block card shows the block verbatim with muted keys, untyped and centred', () => {
  const { html, sfx } = code(
    { id: 'b', dur: 6, file: 'Clipboard', block: true, src: BLOCK, width: 1000, cap: 'All **the context.**' },
    ctx,
  );
  assert.deepEqual(lineTexts(html, /id="b-i\d+">(.*?)<\/span><\/span>/g), BLOCK.map(esc));
  assert.match(html, /<span class="k-k">Declared in:<\/span> Widget/);
  // a block is no TypeScript: no string colour, nothing typed, no caret, no typing sound
  assert.doesNotMatch(html, /class="k-s"/);
  assert.doesNotMatch(html, /steps\(/);
  assert.ok(!sfx.some((s) => s[0] === 'typing'));
  // without a window behind it the card sits in the middle of the frame
  assert.match(html, /\.k-card\{position:absolute;left:460px;/);
});

test('a block card lights the lines it names at once, a band per run, and leaves the others', () => {
  const card = (lines) =>
    code(
      { id: 'b', dur: 6, file: 'Clipboard', block: true, src: BLOCK, fs: 20, lit: { lines, at: 1.6 }, cap: 'x' },
      ctx,
    ).html;
  // 20 px type on 30 px lines: a band covers lines 1 and 2 under the card's padding (22), name (18) and gap (14)
  const run = card([1, 2]);
  assert.match(run, /id="b-band0" style="top:84px;height:60px;opacity:0"/);
  assert.equal([...run.matchAll(/class="k-band"/g)].length, 1);
  // lines 1 and 3 with line 2 between them: two bands, both at 1.6 s, and line 2's key stays muted
  const two = card([1, 3]);
  assert.match(two, /id="b-band0" style="top:84px;height:30px;opacity:0"/);
  assert.match(two, /id="b-band1" style="top:144px;height:30px;opacity:0"/);
  assert.match(two, /tl\.fromTo\("#b-band0, #b-band1", \{"opacity":0\}, \{"opacity":1,[^}]*\}, 1\.6\);/);
  assert.match(two, /tl\.fromTo\("#b-l1 \.k-k, #b-l3 \.k-k", \{"color":"#A7A0B2"\}/);
});

test('a file card over its window still types its line, on the left', () => {
  const win = { states: ['video/a', 'video/a'] };
  const { html } = code({ id: 'c', dur: 6, file: 'f.ts', src: ['abc'], typedLine: 0, t0: 1, cap: 'x', win }, ctx);
  assert.match(html, /steps\(3\)/);
  assert.match(html, /\.k-card\{position:absolute;left:84px;/);
});

test('an app beat shows what the clipboard holds, in screen space, lit, for a while', () => {
  const { html } = app(
    {
      id: 'm',
      dur: 8,
      wins: [['tour/menu-open']],
      cap: 'Menus. **Covered.**',
      cam: [{ t: 0, cx: 960, cy: 540, z: 1.5 }],
      clipboard: [
        { at: 1.7, until: 4, lines: ['Rendered in: CDK overlay', 'Find: widget.edit'], lit: [0], x: 1040, y: 300 },
        { at: 5.4, lines: ['---', 'Element: <h3> "Open invoices"'], lit: [0], x: 120, y: 520 },
      ],
    },
    ctx,
  );
  assert.deepEqual(lineTexts(html, /class="cb-ln"[^>]*>(.*?)<\/div>/g), [
    'Rendered in: CDK overlay',
    'Find: widget.edit',
    '---',
    esc('Element: <h3> "Open invoices"'),
  ]);
  // outside the camera, so it holds still while the camera moves
  const cam = html.indexOf('id="m-cam"'),
    cb = html.indexOf('id="m-cb0"');
  assert.ok(cb > html.indexOf('id="m-curz"', cam), 'after the camera layer');
  assert.match(html, /id="m-cb0" style="left:1040px;top:300px;opacity:0"/);
  assert.match(html, /tl\.fromTo\("#m-cb0", \{"opacity":0,"y":14\}, \{"opacity":1,"y":0,[^}]*\}, 1\.7\);/);
  assert.match(html, /tl\.fromTo\("#m-cb0", \{"opacity":1\}, \{"opacity":0,[^}]*\}, 4\);/);
  assert.doesNotMatch(html, /tl\.fromTo\("#m-cb1", \{"opacity":1\}/);
  assert.match(html, /id="m-cb1b0" style="top:0px;height:30px;opacity:0"/);
});

test('a kinetic line too long for one line breaks before its closing part, the underline under both', () => {
  const two = kinetic({ id: 'k', dur: 2.8, text: 'Dev mode only. **Production builds drop it.**' }).html;
  const head = two.match(/<p class="i-head" id="k-head">(.*?)<\/p>/)[1];
  const [first, second] = head.split('<br>').map((h) => h.replace(/<[^>]*>/g, ''));
  assert.equal(first, 'Dev mode only.');
  assert.equal(second, 'Production builds drop it.');
  assert.match(head.split('<br>')[1], /^<span class="w em">Production /);
  // one line sits at 470 with its underline 168 below; two lines start a half line higher, the underline under both
  assert.match(two, /\.i-head\{[^}]*top:397px/);
  assert.match(two, /\.i-line\{[^}]*top:710px/);
  const one = kinetic({ id: 'k', dur: 2, text: 'Fast. **Really fast.**' }).html;
  assert.doesNotMatch(one, /<br>/);
  assert.match(one, /\.i-head\{[^}]*top:470px/);
  assert.match(one, /\.i-line\{[^}]*top:638px/);
});
