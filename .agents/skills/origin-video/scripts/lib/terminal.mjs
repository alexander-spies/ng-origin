// A neutral terminal agent for the paste beat: the user's instruction typed after a plain `>`, the pasted block as the
// placeholder a terminal agent shows for a long paste, then the agent's steps (`Read <file>`, `Update <file>`) and the
// two-line diff of its edit in the error and success colours. Generic on purpose: no agent's or vendor's name, colours
// or logo, only the brand palette. Every line is verbatim and never wraps; a line too long for the card runs out under
// a fade on the right.
import { BRAND, capHtml, esc, n2 } from './look.mjs';
import { sounds, whips } from './beats.mjs';
import { TL, caption, composition } from './timeline.mjs';

// JetBrains Mono advances 0.6 em per character
const FS = 20,
  LH = 34,
  CW = FS * 0.6,
  PADX = 36;

/**
 * spec: { id, dur, prompt, pasted, steps, diff, cap, t0 = 1.4 }
 * - prompt: the instruction the user types (34 characters a second from t0), e.g. 'Make "Archive" a secondary button';
 * - pasted: how many lines the pasted block has, shown as `[Pasted text: N lines]` after the instruction;
 * - steps: the agent's lines, verb first, e.g. ['Read src/app/widget/widget.html', 'Update src/app/widget/widget.html'];
 * - diff: { line, before, after }: the edited line as the file has it before and after, verbatim.
 */
export function terminal({ id, dur, prompt, pasted, steps, diff, cap, t0 = 1.4 }) {
  const s = sounds();
  const tl = new TL();
  const paste = ` [Pasted text: ${pasted} lines]`;
  const no = String(diff.line);
  // lengths in characters: '> ' + instruction + placeholder + caret; '  ' + step; '    ' + 'N - ' + line
  const longest = Math.max(
    2 + prompt.length + paste.length + 1,
    ...steps.map((l) => 2 + l.length),
    ...[diff.before, diff.after].map((l) => 4 + no.length + 3 + l.length),
  );
  const W = Math.min(1680, Math.max(960, Math.ceil(longest * CW + 2 * PADX)));
  const overflow = longest * CW + 2 * PADX > W;
  const rows = 1 + steps.length + 2;
  const H = 40 + 26 + rows * LH + LH / 2 + 30;
  const TOP = Math.round(470 - H / 2);

  const style = `
.t-term{position:absolute;left:${n2(960 - W / 2)}px;top:${TOP}px;width:${W}px;box-sizing:border-box;border-radius:14px;overflow:hidden;background:${BRAND.surface};
 box-shadow:0 30px 80px rgb(0 0 0 / 50%),0 0 0 1px rgb(245 242 247 / 12%);font-family:'JBM Origin',monospace;font-size:${FS}px;line-height:${LH}px;font-weight:500;color:${BRAND.text};transform-origin:50% 60%}
.t-bar{display:flex;gap:8px;align-items:center;height:40px;padding:0 18px;border-bottom:1px solid rgb(245 242 247 / 8%)}
.t-bar i{width:12px;height:12px;border-radius:50%;background:rgb(167 160 178 / 35%)}
.t-body{padding:26px ${PADX}px 30px;white-space:pre}
.t-in{height:${LH}px;margin-bottom:${LH / 2}px}
.t-glyph{color:${BRAND.muted}}
.t-type,.t-paste{display:inline-block;vertical-align:top;overflow:hidden;white-space:pre}
.t-paste{color:${BRAND.muted}}
.t-caret{display:inline-block;vertical-align:top;width:${n2(CW)}px;height:24px;margin-top:5px;background:${BRAND.muted}}
.t-step{height:${LH}px;padding-left:${n2(2 * CW)}px}
.t-verb{font-weight:700}
.t-path{color:${BRAND.muted}}
.t-del,.t-add{height:${LH}px;padding-left:${n2(4 * CW)}px}
.t-del{color:${BRAND.err};background:rgb(255 107 129 / 10%)}
.t-add{color:${BRAND.ok};background:rgb(54 194 138 / 10%)}
.t-no{color:${BRAND.muted}}
.t-fade{position:absolute;right:0;top:40px;bottom:0;width:110px;background:linear-gradient(90deg,transparent,${BRAND.surface})}
`;
  const stepHtml = steps
    .map((l, i) => {
      const [verb, ...rest] = l.split(' ');
      return `<div class="t-step" id="${id}-s${i}" style="opacity:0"><span class="t-verb">${esc(verb)}</span> <span class="t-path">${esc(rest.join(' '))}</span></div>`;
    })
    .join('');
  const diffRow = (cls, sign, line, i) =>
    `<div class="${cls}" id="${id}-d${i}" style="opacity:0"><span class="t-no">${no}</span> ${sign} ${esc(line)}</div>`;
  const body = `    <div class="ground"></div>
    <div class="persp"><div class="fill" id="${id}-enter" data-layout-ignore>
      <div class="t-term" id="${id}-card" data-layout-allow-overflow>
        <div class="t-bar"><i></i><i></i><i></i></div>
        <div class="t-body"><div class="t-in"><span class="t-glyph">&gt;</span> <span class="t-type" id="${id}-p">${esc(prompt)}</span><span class="t-paste" id="${id}-paste">${esc(paste)}</span><span class="t-caret" id="${id}-caret" style="opacity:0"></span></div>${stepHtml}${diffRow('t-del', '-', diff.before, 0)}${diffRow('t-add', '+', diff.after, 1)}</div>
        ${overflow ? '<span class="t-fade"></span>' : ''}
      </div>
    </div></div>
    ${capHtml(id, cap)}`;

  // the card comes up with a slight tilt and settles
  tl.ft(
    `#${id}-card`,
    { opacity: 0, rotationX: 16, y: 60, z: -160 },
    { opacity: 1, rotationX: 0, y: 0, z: 0, duration: 0.8, ease: 'expo.out' },
    0.1,
  );
  caption(tl, id, 0.3);
  // the instruction types itself at 34 characters a second behind the caret
  const n = prompt.length;
  const typeS = n / 34;
  tl.ft(`#${id}-p`, { width: 0 }, { width: n2(n * CW), duration: n2(typeS), ease: `steps(${n})` }, t0);
  tl.ft(`#${id}-caret`, { opacity: 0 }, { opacity: 1, duration: 0.05 }, t0 - 0.2);
  s.add('typing', t0, 0.32, typeS + 0.05);
  // then the block is pasted, the line goes off, and the agent works: read, update, the diff
  const PASTE = t0 + typeS + 0.3,
    ENTER = PASTE + 0.5;
  tl.ft(`#${id}-paste`, { width: 0 }, { width: n2(paste.length * CW), duration: 0.04, ease: 'none' }, PASTE);
  s.add('click-soft', PASTE, 0.4);
  tl.ft(`#${id}-caret`, { opacity: 1 }, { opacity: 0, duration: 0.05, immediateRender: false }, ENTER);
  s.add('key-press', ENTER - 0.02, 0.4);
  const show = (sel, at) =>
    tl.ft(sel, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' }, at);
  steps.forEach((_, i) => show(`#${id}-s${i}`, ENTER + 0.45 + i * 0.6));
  const DIFF = ENTER + 0.45 + (steps.length - 1) * 0.6 + 0.35;
  show(`#${id}-d0`, DIFF);
  show(`#${id}-d1`, DIFF + 0.15);
  s.add('click-soft', DIFF, 0.25);
  whips(tl, s, `#${id}-enter`, id, dur);
  return { html: composition({ id, dur, style, body, tl }), sfx: s.list };
}
