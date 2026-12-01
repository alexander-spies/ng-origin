// ng-origin's overlay as the film draws it. The real one lives in a shadow root in the top layer, which the lift does
// not take along, so app beats draw it at the measured boxes, with the look and placement of
// projects/ng-origin/runtime/src/overlay/overlay.ts:
// - the outline: 2 px solid #FF00C8 around the element, 2 px outside it (rect - 2, size + 4, border-box);
// - the label: 12px/16px monospace, white on #1A1A1A, padding 2px 6px, at the outline's left (never left of the
//   viewport) with its bottom 4 px above the element, or 4 px under it when the element is within 24 px of the
//   viewport's top;
// - the toast: 16 px from the viewport's bottom right, 13px/18px monospace, white on #1A1A1A, a 2 px #FF00C8 border,
//   shown for 2 s. The real outline jumps from element to element; so does the film's.
// The overlay layer is the app's viewport, the film's window (WIN), and clips at its edges as the viewport does. Boxes
// come in stage space (coords.json); labels and the toast's text from real output (real-output.json `labels` and
// `toasts`, where the tool names the declaring component), never from imagination.
import { BRAND, WIN, esc, n2 } from './look.mjs';

export const TOAST_MS = 2000;
const LABEL_FLIP_TOP = 24;

const CSS = `
.ngo-ov{position:absolute;left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px;overflow:hidden;border-radius:12px;pointer-events:none}
.ngo-ovo{position:absolute;box-sizing:border-box;border:2px solid ${BRAND.magenta}}
.ngo-ovl{position:absolute;box-sizing:content-box;padding:2px 6px;font:12px/16px monospace;color:#fff;background:${BRAND.surface};white-space:nowrap;max-width:${n2(WIN.w * 0.9)}px;overflow:hidden;text-overflow:ellipsis;letter-spacing:normal}
.ngo-ovt{position:absolute;right:16px;bottom:16px;box-sizing:content-box;padding:8px 12px;font:13px/18px monospace;color:#fff;background:${BRAND.surface};border:2px solid ${BRAND.magenta};letter-spacing:normal}
`;

// overlay.ts showOutline, in the viewport's coordinates
function place(box) {
  const left = box.x - WIN.x,
    top = box.y - WIN.y;
  return {
    outline: { left: n2(left - 2), top: n2(top - 2), width: n2(box.w + 4), height: n2(box.h + 4) },
    label: {
      left: n2(Math.max(left - 2, 0)),
      top: n2(top < LABEL_FLIP_TOP ? top + box.h + 4 : top - LABEL_FLIP_TOP),
    },
  };
}

const px = (o) =>
  Object.entries(o)
    .map(([k, v]) => `${k}:${v}px`)
    .join(';');

/**
 * The overlay's elements for a beat: an outline and a label per hover step (all hidden until their step), and the
 * toast with `toastText` when the beat has a pick.
 * steps: { t, box: { x, y, w, h } | null, label }[] in stage space; a step without a box hides the outline.
 */
export function overlayHtml(id, steps = [], toastText) {
  const parts = steps.flatMap((s, i) => {
    if (!s.box) return [];
    const p = place(s.box);
    return [
      `          <div class="ngo-ovo" id="${id}-ovo${i}" style="${px(p.outline)};opacity:0"></div>`,
      `          <div class="ngo-ovl" id="${id}-ovl${i}" style="${px(p.label)};opacity:0">${esc(s.label)}</div>`,
    ];
  });
  return `        <style>${CSS}</style>
        <div class="ngo-ov" id="${id}-ov" data-layout-ignore>
${parts.join('\n')}
${toastText ? `          <div class="ngo-ovt" id="${id}-ovt" style="opacity:0">${esc(toastText)}</div>\n` : ''}        </div>`;
}

/** The outline and its label move from box to box at each step's time, as the real one follows the pointer. */
export function hoverTrack(tl, id, steps) {
  steps.forEach((s, i) => {
    const next = steps[i + 1];
    if (next && next.t <= s.t) throw new Error(`overlay: hover steps must go forward in time (${s.t} s, ${next.t} s)`);
    if (!s.box) return;
    const sel = `#${id}-ovo${i}, #${id}-ovl${i}`;
    tl.set(sel, { opacity: 1 }, s.t);
    if (next) tl.set(sel, { opacity: 0 }, next.t);
  });
}

/** The toast at `at`, for the 2 s the tool keeps it. */
export function toast(tl, id, at) {
  tl.set(`#${id}-ovt`, { opacity: 1 }, at);
  tl.set(`#${id}-ovt`, { opacity: 0 }, at + TOAST_MS / 1000);
}

/**
 * An app beat's `overlay: { hover: [{ t, mark, label }], pick?: { t, mark, toast } }` as hover steps: marks are
 * measured boxes ('state.mark'), `mark: null` hides the outline (Alt let go). The pick must land on the mark the outline
 * is on, and bring the toast's real text.
 */
export function overlaySteps(overlay, box) {
  const steps = (overlay.hover ?? []).map((h) => ({
    t: h.t,
    mark: h.mark,
    label: h.label,
    box: h.mark ? box(h.mark) : null,
  }));
  const { pick } = overlay;
  if (pick) {
    if (!pick.toast)
      throw new Error(`overlay.pick.toast: the toast's text after the pick, from real-output.json (toasts)`);
    const on = steps.filter((s) => s.t <= pick.t).at(-1)?.mark ?? null;
    if (on !== pick.mark)
      throw new Error(
        `overlay.pick on '${pick.mark}' at ${pick.t} s, but the outline is on '${on}' then: hover the mark before the pick`,
      );
  }
  return steps;
}
