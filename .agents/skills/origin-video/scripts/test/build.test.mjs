import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build, remoteRefs } from '../build.mjs';
import { fontFetches } from '../lib/fonts.mjs';

function fixture({
  music = null,
  css = '.ngv .x{color:red;transition:color .2s}',
  cssName = 'ui-video.css',
  more = [],
  coords = {},
  truth = TRUTH,
  voice = { logo: 3.42, beat: 2 },
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'build-'));
  mkdirSync(join(dir, 'lift/video'), { recursive: true });
  writeFileSync(
    join(dir, 'lift/video/mini.html'),
    '<div class="ngo"><a href="https://alexander-spies.github.io/ng-origin/#/">docs</a><button id="b">Save</button></div>',
  );
  writeFileSync(join(dir, 'lift/video', cssName), css);
  mkdirSync(join(dir, 'voice'));
  for (const f of ['logo.wav', 'beat.wav']) writeFileSync(join(dir, 'voice', f), 'RIFF');
  mkdirSync(join(dir, 'music'));
  writeFileSync(join(dir, 'music/track.mp3'), 'ID3');
  const film = {
    id: 'fixture',
    kind: 'tour',
    line: '22.8',
    command: 'ng add ng-origin',
    builds: { video: { scope: 'ngv', css: 'ui-video.css' } },
    music,
    scenes: () => [
      { id: 'title', kind: 'title', dur: 5.6 },
      {
        id: 'beat',
        kind: 'app',
        dur: 6,
        vo: { at: 0.5, text: 'Hello.' },
        wins: [['video/mini']],
        cap: 'Mini. **Beat.**',
        cam: [{ t: 0, cx: 960, cy: 540, z: 1 }],
      },
      ...more,
      { id: 'end', kind: 'end', dur: 5.5 },
    ],
  };
  const out = join(dir, 'project');
  const files = build({
    film,
    coords,
    voice,
    out,
    liftDir: (b) => join(dir, 'lift', b),
    voiceDir: join(dir, 'voice'),
    musicDir: join(dir, 'music'),
    truth,
  }).files;
  return { dir, out, files, index: readFileSync(join(out, 'index.html'), 'utf8') };
}

const walk = (d) =>
  readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

test('no remote URLs', () => {
  const { out } = fixture();
  const text = walk(out).filter((f) => /\.(html|css|js)$/.test(f));
  assert.ok(text.length > 4);
  for (const f of text) assert.deepEqual(remoteRefs(readFileSync(f, 'utf8')), [], f);
});

test('refuses a lift that loads from the network', () => {
  assert.throws(
    () => fixture({ css: "@import url('https://fonts.googleapis.com/css2?family=Inter');" }),
    /ui-video\.css/,
  );
});

test('remoteRefs finds loads, not links', () => {
  assert.deepEqual(remoteRefs('<a href="https://x.dev">x</a><svg xmlns="http://www.w3.org/2000/svg"></svg>'), []);
  assert.equal(remoteRefs('<img src="https://x.dev/a.png">').length, 1);
  assert.equal(remoteRefs(".a{background:url( 'https://x.dev/a.png')}").length, 1);
  assert.equal(remoteRefs('<link rel="stylesheet" href="https://x.dev/a.css">').length, 1);
});

test('no music without music', () => {
  const { index, out } = fixture();
  assert.doesNotMatch(index, /data-timeline-role="music"/);
  assert.ok(!existsSync(join(out, 'assets/music')));
  assert.match(fixture({ music: { file: 'track.mp3', from: 15.485 } }).index, /data-timeline-role="music"[^>]*/);
});

test('hosts are laid out', () => {
  const starts = [...fixture().index.matchAll(/data-composition-src="compositions\/[^"]+" data-start="([\d.]+)"/g)].map(
    (m) => Number(m[1]),
  );
  assert.deepEqual(starts, [0, 5.6, 11.6]);
});

test('writes only under out', () => {
  const { out, files } = fixture();
  assert.ok(files.length > 0);
  for (const f of files) assert.ok(f.startsWith(out + '/'), f);
});

test('lifted CSS is scoped and still', () => {
  const { out } = fixture();
  assert.equal(readFileSync(join(out, 'assets/ui-video.css'), 'utf8'), '.ngv .x{color:red;}');
});

test('stops when a build has no lifted CSS', () => {
  assert.throws(() => fixture({ cssName: 'ui-other.css' }), /build 'video' has no lifted CSS at .*ui-video\.css/);
});

const PLATES = [
  ['page', 'Page: /dashboard · route dashboard → DashboardPage (src/app/dashboard/dashboard-page.ts:13)'],
  ['page', 'Chain: Widget > DashboardPage'],
  ['component', 'Declared in: Widget (src/app/widget/widget.ts:15)'],
  ['wrapper', 'Projected into: CardShell (src/app/card-shell/card-shell.ts:13)'],
  ['library', 'Inside: UiButton <button ui-button> (ui-kit) · variant=primary'],
  ['element', 'Element: <button> "Archive"'],
].map(([role, line]) => ({ label: line.split(':')[0], line, role }));
const EXPLODE = {
  id: 'explode',
  kind: 'explode',
  dur: 7,
  plates: PLATES,
  ray: 'Template: src/app/widget/widget.html:2',
  cap: 'Not the wrapper. **The component that declares it.**',
};
const TERMINAL = {
  id: 'paste',
  kind: 'terminal',
  dur: 8,
  prompt: 'Make "Archive" a secondary button',
  pasted: 9,
  steps: ['Read src/app/widget/widget.html', 'Update src/app/widget/widget.html'],
  diff: {
    line: 2,
    before: '<button ui-button class="widget__archive">Archive</button>',
    after: '<button ui-button variant="secondary" class="widget__archive">Archive</button>',
  },
  cap: 'Paste it into your agent. **Right file, right context.**',
};

// What the fixture film may show of ng-origin's output: real-output.json and template-check.json, in small. The blocks
// keep ng-origin's order (runtime/src/format/block.ts): Page, Element, Inside, Declared in, Projected into, Find,
// Chain, Context; the Template line (Angular 22) belongs after the projection line, before Find.
const TEMPLATE_LINE = 'Template: src/app/widget/widget.html:2';
const LINE = Object.fromEntries(PLATES.map((p) => [p.label, p.line]));
const ARCHIVE = [
  LINE.Page,
  LINE.Element,
  LINE.Inside,
  LINE['Declared in'],
  LINE['Projected into'],
  'Find: widget.archive',
  LINE.Chain,
  'Context: lang=en',
];
const TRUTH = {
  real: {
    labels: { b: 'button in App', archive: 'button ui-button in Widget' },
    blocks: {
      archive: ARCHIVE.join('\n'),
      appended: [...ARCHIVE, '---', LINE.Page, 'Element: <h3> "Open invoices"', LINE.Chain, 'Context: lang=en'].join(
        '\n',
      ),
    },
    toasts: { b: 'ng-origin: copied App', archive: 'ng-origin: copied Widget' },
  },
  template: { templateLine: TEMPLATE_LINE },
};
const BLOCK_CARD = {
  id: 'block',
  kind: 'code',
  dur: 6,
  file: 'Clipboard',
  block: true,
  src: [LINE['Declared in'], LINE['Projected into'], TEMPLATE_LINE, 'Find: widget.archive'],
  typedLine: 0,
  cap: 'Route, component, inputs, keys. **All the context.**',
};
const plates = (i, line) => PLATES.map((p, k) => (k === i ? { ...p, line } : p));

test('the exploded view and the terminal are scene kinds', () => {
  const { out } = fixture({ more: [EXPLODE, TERMINAL] });
  assert.match(readFileSync(join(out, 'compositions/explode.html'), 'utf8'), /hf-seek/);
  assert.match(readFileSync(join(out, 'compositions/paste.html'), 'utf8'), /\[Pasted text: 9 lines\]/);
});

test('three.js comes along, from the skill, only for a film with an exploded view', () => {
  const { out } = fixture({ more: [EXPLODE] });
  for (const f of ['three.module.js', 'three.core.js']) {
    const own = readFileSync(new URL(`../../node_modules/three/build/${f}`, import.meta.url));
    assert.ok(readFileSync(join(out, 'assets', f)).equals(own), f);
  }
  // the module pulls in its core next to it
  assert.match(readFileSync(join(out, 'assets/three.module.js'), 'utf8'), /from '\.\/three\.core\.js'/);
  assert.ok(!existsSync(join(fixture().out, 'assets/three.module.js')));
});

test('an app beat finds the overlay marks among the measured boxes', () => {
  const box = { x: 731.7, y: 243, w: 76.6, h: 32 };
  const pick = {
    id: 'pick',
    kind: 'app',
    dur: 5,
    wins: [['video/mini']],
    cap: 'Alt+Click. **Copied.**',
    cam: [{ t: 0, cx: 960, cy: 540, z: 1 }],
    overlay: {
      hover: [{ t: 0.8, mark: 'mini.b', label: 'button in App' }],
      pick: { t: 2, mark: 'mini.b', toast: 'ng-origin: copied App' },
    },
  };
  const { out } = fixture({ more: [pick], coords: { mini: { b: box } } });
  const html = readFileSync(join(out, 'compositions/pick.html'), 'utf8');
  assert.match(html, /id="pick-ovo0"[^>]*style="left:489\.7px;top:151px;width:80\.6px;height:36px/);
  assert.match(html, />ng-origin: copied App</);
});

test('refuses a font HyperFrames would fetch from Google Fonts, naming it', () => {
  assert.throws(
    () => fixture({ css: '.ngv body{font-family:system-ui, -apple-system, "Segoe UI", sans-serif}' }),
    /fetch fonts[\s\S]*ui-video\.css: font-family:system-ui, -apple-system, "Segoe UI", sans-serif/,
  );
});

test('every pattern keeps its fonts local', () => {
  const { out } = fixture({ more: [EXPLODE, TERMINAL] });
  const text = walk(out).filter((f) => /\.(html|css)$/.test(f));
  for (const f of text) assert.deepEqual(fontFetches(readFileSync(f, 'utf8')), [], f);
});

// ---------- block truth: what the film shows of ng-origin's output is what ng-origin printed
const APP_WITH = (extra) => ({
  id: 'more',
  kind: 'app',
  dur: 5,
  wins: [['video/mini']],
  cap: 'Menus, dialogs, translations. **Covered.**',
  cam: [{ t: 0, cx: 960, cy: 540, z: 1 }],
  ...extra,
});
const MINI = { mini: { b: { x: 731.7, y: 243, w: 76.6, h: 32 } } };

test('a film whose block lines are real output or the Template line builds', () => {
  const clip = APP_WITH({ clipboard: [{ at: 1.5, lines: ['Context: lang=en', '---', LINE.Page], x: 100, y: 100 }] });
  assert.doesNotThrow(() => fixture({ more: [EXPLODE, BLOCK_CARD, clip] }));
});

test('stops on a plate line ng-origin did not print, naming the scene and the line', () => {
  const made = 'Declared in: Widget (src/app/widget/widget.ts:16)';
  assert.throws(
    () => fixture({ more: [{ ...EXPLODE, plates: plates(2, made) }] }),
    (e) => e.message.includes("scene 'explode'") && e.message.includes(made),
  );
});

test('stops on a landing line that is neither a block line nor the Template line', () => {
  assert.throws(
    () => fixture({ more: [{ ...EXPLODE, ray: 'Template: src/app/widget/widget.html:3' }] }),
    /scene 'explode'[\s\S]*Template: src\/app\/widget\/widget\.html:3/,
  );
});

test('stops on a line of a block card that is not real, and leaves file cards alone', () => {
  const made = 'Declared in: Widget (src/app/widget/widget.component.ts:15)';
  assert.throws(
    () => fixture({ more: [{ ...BLOCK_CARD, src: [PLATES[2].line, made] }] }),
    (e) => e.message.includes("scene 'block'") && e.message.includes(made),
  );
  assert.doesNotThrow(() =>
    fixture({ more: [{ ...BLOCK_CARD, block: false, file: 'widget.html', src: ['<tour-card-shell>'] }] }),
  );
});

test("stops on block lines out of ng-origin's order: Template before the projection line", () => {
  const swapped = [LINE['Declared in'], TEMPLATE_LINE, LINE['Projected into']];
  assert.throws(
    () => fixture({ more: [{ ...BLOCK_CARD, src: swapped }] }),
    (e) => e.message.includes("scene 'block'") && e.message.includes('order') && e.message.includes(TEMPLATE_LINE),
  );
  const clip = (lines) => APP_WITH({ clipboard: [{ at: 1.5, lines, x: 100, y: 100 }] });
  assert.throws(
    () => fixture({ more: [clip(['Find: widget.archive', LINE['Declared in']])] }),
    /scene 'more'[\s\S]*order/,
  );
  // each block of an appended clipboard takes the line at its own slot, before its Chain when it has no Find
  assert.doesNotThrow(() =>
    fixture({ more: [clip([LINE.Page, 'Element: <h3> "Open invoices"', TEMPLATE_LINE, LINE.Chain])] }),
  );
});

test('stops on a clipboard line in an app beat that is not real', () => {
  const made = 'Rendered in: CDK overlay pane';
  assert.throws(
    () => fixture({ more: [APP_WITH({ clipboard: [{ at: 1.5, lines: [made], x: 100, y: 100 }] })] }),
    (e) => e.message.includes("scene 'more'") && e.message.includes(made),
  );
});

test('stops on an overlay label or a toast that is not real output', () => {
  const hover = (label) => [{ t: 0.8, mark: 'mini.b', label }];
  assert.throws(
    () => fixture({ more: [APP_WITH({ overlay: { hover: hover('button in Widget') } })], coords: MINI }),
    /scene 'more'[\s\S]*button in Widget/,
  );
  assert.throws(
    () =>
      fixture({
        more: [
          APP_WITH({
            overlay: { hover: hover('button in App'), pick: { t: 2, mark: 'mini.b', toast: 'ng-origin: copied' } },
          }),
        ],
        coords: MINI,
      }),
    /scene 'more'[\s\S]*ng-origin: copied"/,
  );
});

test('stops when the film shows ng-origin output with no real output to check it against', () => {
  assert.throws(() => fixture({ more: [EXPLODE], truth: null }), /real-output\.json/);
  assert.doesNotThrow(() => fixture({ truth: null }));
});

test('a picture-only build, before the voice exists, has no voice clips', () => {
  const { index, out } = fixture({ voice: null });
  assert.doesNotMatch(index, /id="vo-/);
  assert.deepEqual(readdirSync(join(out, 'assets/voice')), []);
});
