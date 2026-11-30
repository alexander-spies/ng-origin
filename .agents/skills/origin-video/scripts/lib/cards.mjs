// The title and the end card, kept plain: on the brand's ground the shield and the name come in, one magenta shine runs
// across them, then the title brings its tagline and the end card types its command. The shapes are read from the brand
// kit's horizontal logo at build time, never copied: the shield (three paths and a circle) and nine glyph outlines.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRAND, esc, n2, words } from './look.mjs';
import { sounds } from './beats.mjs';
import { ROOT } from './paths.mjs';
import { TL, composition } from './timeline.mjs';

const LOGO = join(ROOT, 'docs/assets/brand/logo-horizontal-dark.svg');

// The lockup as the brand file draws it: `mark` is the shield's inner markup in its own 512 box, placed by `at` and
// `k` (translate and scale); `glyphs` are the nine letters' paths with their own transforms.
// The furthest x a path reaches, in its own units (absolute M L H C commands; control points count, which only errs wide).
const maxX = (d) => {
  let m = -Infinity;
  for (const [, cmd, args] of d.matchAll(/([MLHCZ])([^MLHCZ]*)/g)) {
    const n = args.match(/-?[\d.]+/g)?.map(Number) ?? [];
    if (cmd === 'H') m = Math.max(m, ...n);
    else for (let i = 0; i < n.length; i += 2) m = Math.max(m, n[i]);
  }
  return m;
};

export function readLogo(file = LOGO) {
  const svg = readFileSync(file, 'utf8');
  // the shield group ends at the `</g>` that the wordmark's first glyph follows
  const g = svg.match(
    /<g transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)">([\s\S]*?)<\/g>(?=\s*<path [^>]*transform=)/,
  );
  if (!g) throw new Error(`${file}: no shield group`);
  const [, x, y, k, mark] = g;
  const glyphs = [
    ...svg.matchAll(
      /<path d="([^"]+)" transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+) -?[\d.]+\)"[^>]*fill="#FFFFFF"\/>/g,
    ),
  ];
  if (glyphs.length !== 9) throw new Error(`${file}: expected nine wordmark glyphs, found ${glyphs.length}`);
  const side = 512 * Number(k); // the shield's box: the symbol is a square in its 512 box
  const x0 = Number(x) - 8,
    y0 = Number(y) - 8;
  // the ink box: from the shield's left to the furthest glyph edge, each glyph placed by its own transform
  const right = Math.max(...glyphs.map((m) => Number(m[2]) + maxX(m[1]) * Number(m[4]))) + 8;
  return {
    mark: mark.trim(),
    markAt: `translate(${x} ${y}) scale(${k})`,
    glyphs: glyphs.map((m) => m[0]),
    box: { x: x0, y: y0, w: n2(right - x0), h: n2(side + 16) },
    shield: { x: Number(x), y: Number(y), side },
  };
}

const white = (s) => s.replace(/#FF00C8|#FFFFFF/gi, '#fff');
const BAND_W = 260;

// The lockup as one inline SVG, `width` px wide with its centre at (960, cy): the shield, the nine letters (each in its
// own group, to come in one by one), and a mask of both under which one band of magenta light runs.
function lockup({ id, width, cy }) {
  const L = readLogo();
  const { x, y, w, h } = L.box;
  const s = width / w;
  const height = n2(h * s),
    left = n2((1920 - width) / 2),
    top = n2(cy - height / 2);
  const letters = L.glyphs.map((p) => `<g class="l-ch">${p}</g>`).join('');
  const svg = `<svg class="l-svg" id="${id}-svg" viewBox="${x} ${y} ${w} ${h}" style="left:${left}px;top:${top}px;width:${width}px;height:${height}px" data-layout-allow-occlusion>
          <defs>
            <linearGradient id="${id}-bg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${BRAND.magenta}" stop-opacity="0"/><stop offset=".5" stop-color="#FF7AE2" stop-opacity=".95"/><stop offset="1" stop-color="${BRAND.magenta}" stop-opacity="0"/></linearGradient>
            <mask id="${id}-mask" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}">
              <g transform="${L.markAt}">${white(L.mark)}</g>${L.glyphs.map(white).join('')}
            </mask>
          </defs>
          <g id="${id}-mark"><g transform="${L.markAt}">${L.mark}</g></g>
          <g id="${id}-word">${letters}</g>
          <g mask="url(#${id}-mask)"><g id="${id}-band"><rect x="${x - BAND_W}" y="${y}" width="${BAND_W}" height="${h}" fill="url(#${id}-bg)" transform="skewX(-20)"/></g></g>
        </svg>`;
  const sh = L.shield;
  return {
    svg,
    x,
    w,
    // the shield's centre and side on the stage
    mark: {
      cx: n2(left + (sh.x + sh.side / 2 - x) * s),
      cy: n2(top + (sh.y + sh.side / 2 - y) * s),
      side: n2(sh.side * s),
    },
    // how far the band runs: from left of the lockup to past its right edge, the skew's lean (about 90 units) included
    run: [0, w + BAND_W + 120],
  };
}

const LOCKUP_CSS = `
.l-svg{position:absolute;overflow:visible}
`;

// the shield settles out of a soft blur, the letters follow one after another; nothing moves on once they have landed
const arrive = (tl, id, at) => {
  tl.ft(
    `#${id}-mark`,
    { opacity: 0, y: 8, filter: 'blur(10px)' },
    { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.75, ease: 'expo.out' },
    at,
  );
  tl.ft(
    `#${id}-word .l-ch`,
    { opacity: 0, y: 6, filter: 'blur(8px)' },
    { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.6, stagger: 0.035, ease: 'expo.out' },
    at + 0.15,
  );
};
// the one shine, from the shield's left edge to the end of the name
const shine = (tl, id, L, at, dur = 0.8) =>
  tl.ft(`#${id}-band`, { x: L.run[0] }, { x: L.run[1], duration: dur, ease: 'power2.inOut' }, at);

// The second of the title where shield, name and line hold together: the web version's first frame and the thumbnail.
export const TITLE_LOCKUP = 2.4;

/**
 * The title: on the brand's ground the shield and the name come in (letters one by one from a soft blur), one magenta
 * shine runs across them, the line comes in under them. Nothing moves on once it has landed (2.8 s, the lockup at
 * TITLE_LOCKUP). `fold: true` adds a restrained opening: a 2 px magenta outline rectangle folds into the shield.
 * spec: { id, dur, line, fold? } — `line` is the tagline (Inter, its **closing part** in magenta).
 */
export function title({ id, dur, line, fold = false }) {
  const CY = 430;
  const L = lockup({ id, width: 1000, cy: CY });
  const s = sounds();
  const IN = fold ? 0.45 : 0.15,
    SHINE = 1.2;
  const style = `${LOCKUP_CSS}
.t-line-txt{position:absolute;left:0;right:0;top:${CY + 218}px;margin:0;text-align:center;font-size:46px;font-weight:500;letter-spacing:-.01em;color:${BRAND.text}}
.t-line-txt .w{display:inline-block;white-space:pre}
.t-fold{position:absolute;left:${L.mark.cx}px;top:${L.mark.cy}px;border:2px solid ${BRAND.magenta};border-radius:2px;opacity:0}
`;
  const body = `    <div class="ground"></div>
    <div class="fill" id="${id}-all" data-layout-allow-overflow>
        ${L.svg}
        ${fold ? `<div class="t-fold" id="${id}-fold"></div>` : ''}
        <p class="t-line-txt" id="${id}-line">${words(line)}</p>
    </div>`;
  const tl = new TL();
  if (fold) {
    const { side } = L.mark;
    const box = (kw, kh, o) => ({
      width: n2(side * kw),
      height: n2(side * kh),
      xPercent: -50,
      yPercent: -50,
      opacity: o,
    });
    tl.ft(`#${id}-fold`, box(2.8, 1.5, 0), { ...box(2.8, 1.5, 1), duration: 0.2, ease: 'power2.out' }, 0.05);
    tl.ft(
      `#${id}-fold`,
      box(2.8, 1.5, 1),
      { ...box(0.96, 0.96, 0), duration: 0.5, ease: 'power3.inOut', immediateRender: false },
      0.25,
    );
  }
  arrive(tl, id, IN);
  shine(tl, id, L, SHINE);
  tl.ft(
    `#${id}-line .w`,
    { opacity: 0, filter: 'blur(8px)', y: 12 },
    { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.3, stagger: 0.07, ease: 'expo.out' },
    1.6,
  );
  s.add('whoosh', IN - 0.05, 0.3);
  s.add('whoosh-short', SHINE + 0.1, 0.22);
  return { html: composition({ id, dur, style, body, tl }), sfx: s.list };
}

/**
 * The end card, as plain as the title: shield and name come in, one shine runs across them, the command types itself
 * into its pill (JetBrains Mono); an optional `line` of small mono text under it. No thanks, no address unless given.
 * spec: { id, dur, command, line? }
 */
export function end({ id, dur, command, line }) {
  const CY = 360;
  const L = lockup({ id, width: 800, cy: CY });
  const s = sounds();
  const IN = 0.1,
    SHINE = 0.85,
    CMD = 1.3,
    T0 = CMD + 0.28;
  const cmdChars = [...command].map((ch, i) => `<span id="${id}-k${i}" style="opacity:0">${esc(ch)}</span>`).join('');
  const style = `${LOCKUP_CSS}
.e-cmdrow{position:absolute;left:0;right:0;top:${CY + 190}px;text-align:center}
.e-cmd{display:inline-block;position:relative;margin:0;padding:22px 48px;border:2px solid ${BRAND.magenta};border-radius:10px;background:${BRAND.surface};font-family:'JBM Origin',monospace;font-size:46px;font-weight:500;color:${BRAND.text};white-space:pre}
.e-caret{display:inline-block;width:3px;height:48px;margin-left:4px;vertical-align:-8px;background:${BRAND.magenta}}
.e-line{position:absolute;left:0;right:0;top:${CY + 330}px;margin:0;text-align:center;font-family:'JBM Origin',monospace;font-size:30px;color:${BRAND.muted}}
`;
  const body = `    <div class="ground"></div>
    <div class="fill" id="${id}-all" data-layout-allow-overflow>
        ${L.svg}
        <div class="e-cmdrow"><p class="e-cmd" id="${id}-cmd">${cmdChars}<span class="e-caret" id="${id}-caret"></span></p></div>
        ${line ? `<p class="e-line" id="${id}-line">${esc(line)}</p>` : ''}
    </div>`;
  const tl = new TL();
  arrive(tl, id, IN);
  shine(tl, id, L, SHINE);
  // the command, typed into its pill at 34 characters a second
  tl.ft(
    `#${id}-cmd`,
    { opacity: 0, y: 24, scale: 0.94 },
    { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(1.8)' },
    CMD,
  );
  [...command].forEach((_, i) => tl.set(`#${id}-k${i}`, { opacity: 1 }, T0 + i / 34));
  const TE = T0 + command.length / 34;
  for (let k = 0; k < 6; k++) tl.set(`#${id}-caret`, { opacity: k % 2 ? 1 : 0 }, TE + 0.25 + k * 0.5);
  if (line)
    tl.ft(`#${id}-line`, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, TE + 0.1);
  s.add('whoosh', 0.05, 0.3);
  s.add('whoosh-short', SHINE + 0.1, 0.22);
  s.add('typing', T0, 0.32, n2(TE - T0 + 0.05));
  return { html: composition({ id, dur, style, body, tl }), sfx: s.list };
}
