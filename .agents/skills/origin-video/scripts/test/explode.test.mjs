import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { LAND, ROLES, explode, pose, wrap } from '../lib/explode.mjs';

// the real block's lines (real-output.json, archive) and the Template line (template-check.json)
const PLATES = [
  {
    label: 'Page',
    line: 'Page: /dashboard · route dashboard → DashboardPage (src/app/dashboard/dashboard-page.ts:13)',
    role: 'page',
  },
  { label: 'DashboardPage', line: 'Chain: Widget > DashboardPage', role: 'page' },
  { label: 'Widget', line: 'Declared in: Widget (src/app/widget/widget.ts:15)', role: 'component' },
  { label: 'CardShell', line: 'Projected into: CardShell (src/app/card-shell/card-shell.ts:13)', role: 'wrapper' },
  { label: 'UiButton', line: 'Inside: UiButton <button ui-button> (ui-kit) · variant=primary', role: 'library' },
  { label: 'button', line: 'Element: <button> "Archive"', role: 'element' },
];
const RAY = 'Template: src/app/widget/widget.html:2';
const spec = {
  id: 'explode',
  dur: 7,
  plates: PLATES,
  ray: RAY,
  cap: 'Not the wrapper. **The component that declares it.**',
};
const { html, sfx } = explode(spec);
const module = html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1] ?? '';
// the scene's input as the page reads it
const cfg = JSON.parse(module.match(/const CFG = (\{.*\});/)[1]);

test('the scene keeps no clock and no dice', () => {
  for (const bad of [/Math\.random/, /Date\.now/, /requestAnimationFrame/, /performance\.now/, /new Date\(/, /Clock/])
    assert.doesNotMatch(html, bad);
});

test('three.js comes from the project, never from a CDN', () => {
  assert.match(module, /^\s*import \* as THREE from '\.\/assets\/three\.module\.js';/);
  assert.doesNotMatch(html, /https?:\/\//);
});

test('it draws from the seek time and builds behind buildReady', () => {
  assert.match(module, /addEventListener\('hf-seek'/);
  assert.match(module, /e\.detail\.time/);
  assert.match(module, /__hf\.buildReady\[/);
  assert.match(html, /<canvas id="explode-gl" width="1920" height="1080"/);
});

test('pose is a pure function of time: t = 1.2 after t = 3.0 equals a fresh t = 1.2', () => {
  pose(3.0);
  pose(5.5);
  const after = pose(1.2);
  const fresh = execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { pose } from ${JSON.stringify(new URL('../lib/explode.mjs', import.meta.url).href)};` +
        'process.stdout.write(JSON.stringify(pose(1.2)));',
    ],
    { encoding: 'utf8' },
  );
  assert.deepEqual(JSON.parse(JSON.stringify(after)), JSON.parse(fresh));
  assert.deepEqual(pose(1.2), after);
});

test('the wrapper and the library end dimmed, the component ends lit', () => {
  const end = pose(spec.dur);
  const by = (role) => end.plates.filter((p) => p.role === role);
  for (const p of [...by('wrapper'), ...by('library')]) {
    assert.equal(p.dim, 1, p.role);
    assert.equal(p.lit, 0, p.role);
  }
  assert.equal(by('component')[0].lit, 1);
  assert.equal(by('component')[0].dim, 0);
  for (const p of [...by('page'), ...by('element')]) assert.equal(p.lit, 0);
  // before the ray nothing is lit or dimmed
  for (const p of pose(0.5).plates) assert.deepEqual([p.lit, p.dim], [0, 0], p.role);
});

test('the dive lands on the component, the ray passes the wrapper and the library on the way', () => {
  const z = pose(LAND).plates.map((p) => p.z);
  assert.deepEqual(
    pose(LAND).plates.map((p) => p.role),
    ROLES,
  );
  assert.ok(
    z.every((v, i) => i === 0 || v > z[i - 1]),
    'back to front',
  );
  const cam = pose(LAND).camera;
  assert.equal(cam.target[2], z[ROLES.indexOf('component')], 'the camera looks at the component plate');
  assert.equal(pose(spec.dur).card, 1);
  assert.equal(pose(0).card, 0);
});

test('the plates carry the block lines verbatim and the card the Template line', () => {
  assert.deepEqual(
    cfg.plates.map((p) => p.lines.join(' ')),
    PLATES.map((p) => p.line),
  );
  assert.deepEqual(
    cfg.plates.map((p) => p.role),
    ROLES,
  );
  assert.deepEqual(cfg.card, { key: 'TEMPLATE', dir: 'src/app/widget/', file: 'widget.html', at: ':2' });
  // the button's text on the plates is the element's, from its line
  assert.equal(cfg.text, 'Archive');
  assert.doesNotMatch(module, /'Archive'/);
  assert.doesNotMatch(module, /<\//, 'nothing in the script closes a tag');
});

test('a long line wraps at a natural break and keeps every character', () => {
  const line = PLATES[0].line;
  const lines = wrap(line, 60);
  assert.deepEqual(lines, [
    'Page: /dashboard · route dashboard → DashboardPage',
    '(src/app/dashboard/dashboard-page.ts:13)',
  ]);
  assert.equal(lines.join(' '), line);
  assert.deepEqual(wrap('short', 60), ['short']);
  for (const p of PLATES) assert.ok(wrap(p.line, 60).every((l) => l.length <= 60));
});

test('the stack is the six layers of the picked element, in order', () => {
  assert.throws(
    () => explode({ ...spec, plates: PLATES.slice(1) }),
    /page, page, component, wrapper, library, element/,
  );
  assert.throws(() => explode({ ...spec, plates: [...PLATES].reverse() }), /roles/);
});

test('the scene is long enough to land and hold', () => {
  assert.throws(() => explode({ ...spec, dur: LAND - 0.5 }), /dur/);
});

test('the scene whips in and out like the app beats, with the caption', () => {
  assert.match(html, /tl\.fromTo\("#explode-enter", \{"x":300/);
  assert.ok(sfx.some(([f, at]) => f === 'whoosh-short' && Math.abs(at - (spec.dur - 0.22)) < 0.01));
  assert.match(html, /<p class="cap" id="explode-cap">/);
  assert.match(html, /window\.__timelines\["explode"\] = tl/);
});
