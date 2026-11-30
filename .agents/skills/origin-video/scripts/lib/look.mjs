// The films' look: brand colours, local fonts, the CSS every scene shares, the cursor and the word-by-word caption.
// Paths are relative to the generated HyperFrames project (`assets/…`), which the build fills.

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const n2 = (n) => Math.round(n * 100) / 100;

// The brand kit's colours (docs/assets/brand/PALETTE.md). Nothing else is painted: no gradients, no spectrum.
export const BRAND = {
  ground: '#0D1117',
  magenta: '#FF00C8',
  surface: '#1A1A1A',
  text: '#F5F2F7',
  muted: '#A7A0B2',
  ok: '#36C28A',
  err: '#FF6B81',
};

// Own family names, so HyperFrames finds no 'Inter' to fetch from Google Fonts; the lifted CSS gets them through
// --sans and --mono on the window. Both are the full official releases (Inter 4.1, JetBrains Mono 2.304, OFL).
export const FONTS = `@font-face{font-family:'Inter Origin';font-weight:100 900;font-display:block;src:url('assets/fonts/InterVariable.woff2') format('woff2')}
@font-face{font-family:'JBM Origin';font-weight:100 800;font-display:block;src:url('assets/fonts/JetBrainsMono[wght].woff2') format('woff2')}`;

// The film app's window on the 1920x1080 stage: the app's 1440x900 viewport, lifted. measure.mjs writes the marks in
// stage space, so a mark's box minus this origin is where the app itself sees it.
export const WIN = { x: 240, y: 90, w: 1440, h: 900 };

export const BASE = `
#root{position:absolute;inset:0;overflow:hidden;font-family:'Inter Origin',sans-serif;color:${BRAND.text}}
.ground{position:absolute;inset:0;background:${BRAND.ground}}
.fill{position:absolute;inset:0}
.persp{position:absolute;inset:0;perspective:2200px}
.cam{position:absolute;left:0;top:0;width:1920px;height:1080px}
.win{--sans:'Inter Origin';--mono:'JBM Origin';position:absolute;top:${WIN.y}px;left:${WIN.x}px;width:${WIN.w}px;height:${WIN.h}px;overflow:hidden;border-radius:12px;
 box-shadow:0 40px 120px rgb(0 0 0 / 55%),0 0 0 1px rgb(245 242 247 / 10%)}
.win *,.win *::before,.win *::after{transition:none!important;animation:none!important}
.scrim{position:absolute;right:0;bottom:0;left:0;height:324px;background:linear-gradient(to bottom,transparent,rgb(13 17 23 / 88%) 50%,rgb(13 17 23 / 94%))}
.cap{position:absolute;top:930px;right:0;left:0;margin:0;font-size:52px;font-weight:700;line-height:1.1;text-align:center;letter-spacing:-.02em;color:${BRAND.text}}
.cap .w{display:inline-block;white-space:pre}
.em{color:${BRAND.magenta}}
.hi{position:absolute;border:2px solid ${BRAND.magenta};border-radius:4px;box-shadow:0 0 0 6px rgb(255 0 200 / 16%)}
.cur{position:absolute;left:0;top:0;width:0;height:0}
.cur-z,.cur-p{position:absolute;left:0;top:0;width:0;height:0}
.cur-p{opacity:0}
.cur svg{position:absolute;left:-4px;top:-3px;width:34px;height:34px;filter:drop-shadow(0 3px 6px rgb(0 0 0 / 45%))}
.rip{position:absolute;width:70px;height:70px;margin:-35px 0 0 -35px;border-radius:50%;border:3px solid ${BRAND.magenta};box-shadow:0 0 18px rgb(255 0 200 / 50%)}
.flash{position:absolute;inset:0;background:${BRAND.text}}
`;

export const CURSOR = `<svg viewBox="0 0 24 24"><path d="M3 2.5 L3 19.5 L7.4 15.4 L10.3 21.8 L13.4 20.4 L10.6 14.1 L16.6 14.1 Z" fill="#fff" stroke="#0D1117" stroke-width="1.3" stroke-linejoin="round"/></svg>`;

// Word spans for a line with its **closing part** in brand magenta.
export const words = (text) =>
  text
    .split('**')
    .flatMap((p, i) =>
      p
        .split(/(?<= )/)
        .filter(Boolean)
        .map((w) => `<span class="w${i % 2 ? ' em' : ''}">${esc(w)}</span>`),
    )
    .join('');

// The caption of a scene: a scrim over the lower third and one line, word by word.
export const capHtml = (id, text) =>
  `<div class="scrim" id="${id}-scrim"></div><p class="cap" id="${id}-cap">${words(text)}</p>`;
