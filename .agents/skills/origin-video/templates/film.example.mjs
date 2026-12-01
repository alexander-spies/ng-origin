// The worked example: the ng-origin tour, as delivered. About 50 s, nine scenes in the order of the design
// (.docs/superpowers/specs/2026-11-30-tour-video-design.md, "Story"). Copy it to .videos/reference/<film>/film.mjs
// together with the inputs it reads from its own folder (real-output.json, template-check.json; see SKILL.md,
// step 1): it imports nothing from the skill, and builds with `node .agents/skills/origin-video/scripts/build.mjs <film>`.
//
// Every label, toast and block line comes from the two files next to this one, never typed here:
// - real-output.json: what ng-origin printed in the running tour app (real-output.mjs): labels, toasts, blocks;
// - template-check.json: the `Template:` line Angular 22 adds, checked on a real Angular 22 app (option B of the
//   design). The film's block is the tour app's archive block with that line where ng-origin prints it: after the
//   projection line, before `Find:` (projects/ng-origin/runtime/src/format/block.ts: … Declared in, Projected into /
//   Rendered in, Template, Find, Chain, Context).
// build.mjs holds every block line, label and toast against these files, and the lines a card shows together against
// ng-origin's order, and stops on anything else.
//
// The overlay follows the pointer, as the real one does with Alt held: each outline starts when the pointer enters its
// element (ctx.enters, from the cursor's eased path) and none shows while the pointer crosses elements real-output.json
// has no label for.
//
// The marks are the selectors of the real ng-origin output (real-output.json, field `marks`); a selector that matches
// several elements resolves to the first match: the first widget.
import { readFileSync } from 'node:fs';

const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const REAL = json('./real-output.json');
const { templateLine: TEMPLATE } = json('./template-check.json');

const lines = (block) => REAL.blocks[block].split('\n');
const line = (block, key) => {
  const l = lines(block).find((x) => x.startsWith(`${key}:`));
  if (!l) throw new Error(`film: no '${key}:' line in real-output.json's ${block} block`);
  return l;
};
// the block the film shows: the archive pick, the Template line at its slot, before the first Find, Chain or Context
const ARCHIVE = lines('archive');
const SLOT = ARCHIVE.findIndex((l) => /^(Find|Chain|Context):/.test(l));
const BLOCK = [...ARCHIVE.slice(0, SLOT), TEMPLATE, ...ARCHIVE.slice(SLOT)];
const at = (key) => BLOCK.findIndex((l) => l.startsWith(`${key}:`));
// a contiguous slice of a real block, from the line with key `from` on, `n` lines
const slice = (block, from, n) => {
  const all = lines(block);
  const i = all.indexOf(from);
  if (i < 0) throw new Error(`film: '${from}' is no line of real-output.json's ${block} block`);
  return all.slice(i, i + n);
};

const MARKS = REAL.marks;
const pick = (...names) => Object.fromEntries(names.map((n) => [n, MARKS[n]]));

// widget.html as the file has it, line 2 before and after the agent's edit (projects/tour/src/app/widget/widget.html)
const ARCHIVE_LINE = {
  line: 2,
  before: '<button ui-button class="widget__archive">Archive</button>',
  after: '<button ui-button variant="secondary" class="widget__archive">Archive</button>',
};

// where real-output.mjs hovered a container: in its padding, where the pointer is over the container itself
const HOVER_AT = { widget: [2, 2], 'card-shell': [8, 8] };

export default {
  kind: 'tour',
  line: 'Alt+Click any element. **Copy where it comes from.**',
  command: 'npm i -D ng-origin',
  builds: { tour: { scope: 'ngo', css: 'ui-tour.css' } },
  marks: {
    'tour/dashboard': pick('archive', 'menu-trigger', 'widget', 'card-shell', 'link', 'second-target'),
    'tour/menu-open': pick('menu-trigger', 'menu-item', 'widget'),
    'tour/appended-target': pick('archive', 'second-target', 'widget'),
  },
  music: { file: 'circuit-synthwave.mp3', from: 15.485 },

  scenes({ box, mid, enters, leaves }) {
    const P = (r, dx, dy, t) => ({ t, ...mid(r, dx, dy) });
    // the time the pointer of `cur` enters a box (after `from`); stops when it never does
    const reach = (cur, b, from, what) => {
      const t = enters(cur, b, from);
      if (t === null) throw new Error(`film: the pointer never reaches ${what}`);
      return t;
    };
    const corner = (r, [dx, dy], t) => ({ t, x: r.x + dx, y: r.y + dy });
    const L = REAL.labels;

    // 1 hook: Alt held, the outline follows the pointer: the link, then (after crossing the page header and the gap above
    // the cards, which real-output.json has no labels for: no outline) the first card's widget, its card-shell, Archive
    const hook = (() => {
      const link = box('dashboard.link'),
        wid = box('dashboard.widget'),
        shell = box('dashboard.card-shell'),
        title = box('dashboard.second-target'),
        arc = box('dashboard.archive');
      const cur = [
        { t: 0, x: 1620, y: 192 },
        { t: 0.95, x: 1620, y: 192 },
        corner(wid, HOVER_AT.widget, 1.8),
        corner(wid, HOVER_AT.widget, 2.15),
        corner(shell, HOVER_AT['card-shell'], 2.55),
        // along the card-shell's top padding, above its title, then down onto Archive
        corner(shell, [229, 11], 2.95),
        P(arc, 0, 0, 3.2),
        P(arc, 0, 0, 5),
      ];
      const T = { link: 0.35, leave: leaves(cur, link, 0.35) };
      T.widget = reach(cur, wid, T.leave, 'the widget');
      T.shell = reach(cur, shell, T.widget, 'the card-shell');
      T.archive = reach(cur, arc, T.shell, 'Archive');
      // on its way inside the card the pointer stays in the card-shell's own padding, off its title
      if (enters(cur, title, T.shell, T.archive) !== null)
        throw new Error('film: the hook pointer crosses the card title before Archive');
      return {
        cam: [{ t: 0, cx: 1000, cy: 450, z: 1.12, hold: 0.05, drift: [0, -2, 0.014] }],
        cur,
        vis: [0.35, 0.6],
        overlay: {
          hover: [
            { t: T.link, mark: 'dashboard.link', label: L.link },
            { t: T.leave, mark: null },
            { t: T.widget, mark: 'dashboard.widget', label: L.widget },
            { t: T.shell, mark: 'dashboard.card-shell', label: L['card-shell'] },
            { t: T.archive, mark: 'dashboard.archive', label: L.archive },
          ],
        },
      };
    })();

    // 3 pick: the camera pushes in on Archive, Alt+Click; the app does not archive anything (the click never reaches
    // it); the camera follows the copy to the toast in the window's corner, above the caption
    const pickBeat = (() => {
      const arc = box('dashboard.archive');
      const CLICK = 1.75;
      const cur = [P(arc, 110, 80, 0), P(arc, 110, 80, 0.5), P(arc, 4, 3, 1.3), P(arc, 4, 3, 4)];
      return {
        cam: [
          { t: 0, cx: 960, cy: 540, z: 1, hold: 0.1 },
          { t: 1.3, cx: 805, cy: 410, z: 1.7, hold: 0.65 },
          { t: 2.5, cx: 1150, cy: 855, z: 1.4 },
        ],
        cur,
        vis: [0.5, 0.8],
        clicks: [{ t: CLICK, ...mid(arc, 4, 3) }],
        overlay: {
          // Alt goes down once the pointer is on Archive: the outline shows from there
          hover: [{ t: reach(cur, arc, 0, 'Archive'), mark: 'dashboard.archive', label: L.archive }],
          pick: { t: CLICK, mark: 'dashboard.archive', toast: REAL.toasts.archive },
        },
      };
    })();

    // 7 more: in the CDK menu, Alt+Click on Edit: what it copied names the overlay and the translation key; Escape;
    // Alt+Shift+Click on the card's title appends a second block; the camera pulls back to the toast
    const more = (() => {
      const item = box('menu-open.menu-item'),
        title = box('appended-target.second-target');
      const T = { click: 1.5, close: 4.0, append: 5.1 };
      const onTitle = { x: title.x + 43, y: title.y + title.h / 2 };
      const cur = [
        P(item, 70, 60, 0),
        P(item, 70, 60, 0.6),
        P(item, 0, 0, 1.1),
        P(item, 0, 0, T.close),
        { t: 4.6, ...onTitle },
        { t: 8.8, ...onTitle },
      ];
      // Alt is down only on the item, and again (with Shift) only on the title: outlines from when the pointer enters them
      T.item = reach(cur, item, 0, 'the menu item');
      T.title = reach(cur, title, T.close, 'the card title');
      if (T.item >= T.click || T.title >= T.append) throw new Error('film: a click comes before the pointer is there');
      return {
        cam: [
          { t: 0, cx: 880, cy: 450, z: 1.5, hold: T.append + 0.15 },
          { t: T.append + 0.75, cx: 960, cy: 762, z: 0.92 },
        ],
        cur,
        vis: [0.6, 0.9],
        clicks: [
          { t: T.click, ...mid(item) },
          { t: T.append, ...onTitle },
        ],
        fades: [{ win: 1, at: T.close }],
        overlay: {
          hover: [
            { t: T.item, mark: 'menu-open.menu-item', label: L['menu-item'] },
            { t: T.close, mark: null },
            { t: T.title, mark: 'appended-target.second-target', label: L['second-target'] },
          ],
          pick: { t: T.append, mark: 'appended-target.second-target', toast: REAL.toasts.appended },
        },
        clipboard: [
          {
            at: T.click + 0.2,
            until: T.close,
            lines: slice('menuItem', 'Rendered in: CDK overlay', 2),
            lit: [0, 1],
            x: 1000,
            y: 440,
          },
          {
            at: T.append + 0.35,
            lines: slice('appended', line('archive', 'Context'), 4),
            lit: [1],
            x: 330,
            y: 360,
          },
        ],
      };
    })();

    return [
      {
        id: 'hook',
        kind: 'app',
        dur: 5,
        wins: [['tour/dashboard']],
        cap: 'Hold Alt. **See where it comes from.**',
        ...hook,
      },
      { id: 'title', kind: 'title', dur: 4.1 },
      {
        id: 'pick',
        kind: 'app',
        dur: 4,
        wins: [['tour/dashboard']],
        cap: 'Alt+Click. **Copied.**',
        vo: { at: 1, text: "One click, and it's on your clipboard." },
        ...pickBeat,
      },
      {
        id: 'explode',
        kind: 'explode',
        dur: 7.4,
        plates: [
          { label: 'Page', line: line('archive', 'Page'), role: 'page' },
          { label: 'DashboardPage', line: line('archive', 'Chain'), role: 'page' },
          { label: 'Widget', line: line('archive', 'Declared in'), role: 'component' },
          { label: 'CardShell', line: line('archive', 'Projected into'), role: 'wrapper' },
          { label: 'UiButton', line: line('archive', 'Inside'), role: 'library' },
          { label: 'button', line: line('archive', 'Element'), role: 'element' },
        ],
        ray: TEMPLATE,
        cap: 'Not the wrapper. **The component that declares it.**',
        vo: { at: 1.2, text: 'Past the wrapper and the library, straight to the component and its template.' },
      },
      {
        id: 'block',
        kind: 'code',
        dur: 6,
        file: 'Clipboard',
        block: true,
        src: BLOCK,
        fs: 22,
        width: Math.ceil(Math.max(...BLOCK.map((l) => l.length)) * 22 * 0.6 + 60 + 10),
        // Declared in and Template light up; the wrapper's line between them stays as it is
        lit: { lines: [at('Declared in'), at('Template')], at: 1.5 },
        cap: 'Route, component, inputs, keys. **All the context.**',
        vo: { at: 1.5, text: "It's plain text, so any coding agent can read it." },
      },
      {
        id: 'paste',
        kind: 'terminal',
        dur: 7.4,
        prompt: 'Make "Archive" a secondary button',
        pasted: BLOCK.length,
        steps: ['Read src/app/widget/widget.html', 'Update src/app/widget/widget.html'],
        diff: ARCHIVE_LINE,
        cap: 'Paste it into your agent. **Right file, right context.**',
        vo: { at: 1.2, text: 'Paste it with your prompt, and the agent opens the right file straight away.' },
      },
      {
        id: 'more',
        kind: 'app',
        dur: 8.8,
        wins: [['tour/menu-open'], ['tour/appended-target']],
        cap: 'Menus, dialogs, translations. **Covered.**',
        vo: {
          at: 1,
          text: 'It works inside menus and overlays too, and names the translation key. Hold Shift to add a second block.',
        },
        ...more,
      },
      { id: 'devmode', kind: 'kinetic', dur: 2.8, text: 'Dev mode only. **Production builds drop it.**' },
      { id: 'end', kind: 'end', dur: 5.5, vo: { at: 1.55, text: "One command, one provider, and you're set." } },
    ];
  },
};
