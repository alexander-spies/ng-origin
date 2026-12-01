// The exploded view: the picked element's Angular layers come apart in depth, a magenta ray runs from the element back
// through them, the wrapper and the library dim, the component that declares the element lights up, and the camera
// dives along the ray onto the line of the template that declares it. A three.js scene inside HyperFrames, the motion
// of the prototype the maintainer approved (Task 2: timing, camera path, plate look, ray, dim and lit states, the
// landing card), with the plates drawn as silhouettes of the tour app's dashboard.
//
// Deterministic by construction: `pose(t)` below is a pure function of time (camera, plate depth, opacity, lit and
// dim); the page runs the very same functions, serialized into the composition, and draws a frame only in HyperFrames'
// `hf-seek` listener from `e.detail.time`. Fonts and textures are built once behind `window.__hf.buildReady`. three.js
// is the skill's own copy, loaded from the project's assets/ (build.mjs copies it), never from a CDN.
import { BRAND, capHtml, esc } from './look.mjs';
import { sounds, whips } from './beats.mjs';
import { TL, caption, composition } from './timeline.mjs';

// The stack, back to front: the route's page shell, the routed page, the declaring component, the wrapper it is
// projected into, the library component, the element. Only the component ends lit; the wrapper and the library dim.
export const ROLES = ['page', 'page', 'component', 'wrapper', 'library', 'element'];
const W = 1920,
  H = 1080;

// ---------------------------------------------------------------- tuning (the prototype's)
// Times in seconds, angles in degrees, distances in world units (1 unit = 90 app px), shifts in screen px.
const P = {
  // explode
  tSep0: 0.3,
  tSep1: 1.65,
  tOrbit0: 0.2,
  tOrbit1: 1.85,
  // labels
  tLabel0: 1.0,
  labelStagger: 0.08,
  labelFade: 0.4,
  tLabelOut0: 3.65,
  tLabelOut1: 4.05,
  // ray (front plate -> component plate)
  tRay0: 1.8,
  tRay1: 2.65,
  dimDur: 0.45,
  litDur: 0.5,
  // dive: one continuous camera path through three keys (overview -> rail -> landing)
  tDive0: 3.6,
  tRail: 4.45,
  tLand: 6.0,
  tFront0: 4.55, // the element fades as the camera nears it
  tFront1: 5.1,
  tUi0: 4.65, // the library's button fades
  tUi1: 5.2,
  tShell0: 4.85, // the wrapper fades
  tShell1: 5.4,
  tRayOut0: 5.0,
  tRayOut1: 5.45,
  tCard0: 5.05,
  tCard1: 5.6,
  // camera
  fov: 35,
  dist0: 17.6,
  yaw1: -42,
  pitch1: 15,
  dist1: 30,
  target1: [-1, -1.5, 4],
  shift1: [-300, 32], // overview: the stack shifted left to leave room for the label column
  driftYaw: -3,
  driftPitch: -1,
  driftDist: -0.04,
  // rail key: the camera just off the ray's axis, looking at the hit point, so the ray reads as a rail into the widget
  railYaw: -16,
  railPitch: 8,
  railDist: 15,
  rayCorePx: 2.6,
  rayGlowPx: 22,
  distEnd: 8.0,
  // depth gaps, back to front
  gaps: [2.6, 2.6, 2.8, 2.8, 2.8],
  // landing card, and where the dive lands: on the card's centre, which lies under the widget's button row (the
  // prototype's widget had its button at the bottom; the tour's has it top right)
  cardW: 3.5,
  cardOff: [0, -0.244],
  quiet: 1, // how far the component's content recedes under the landing card
  // label column, front to back: the tour's button sits at the top of the page, so the front plates (and the ray) end
  // top right, right above the column's first chip; each leader runs to the nearest edge of its plate
  col: { x: 1110, top: 346, gap: 14, order: [5, 4, 3, 2, 1, 0] },
  anchors: [
    [1, 0.8],
    [1, 0.7],
    [1, 0],
    [1, 0.5],
    [1, 0.5],
    [0.5, 1],
  ],
  above: [5], // these leaders rise from the chip's top edge instead of its side
  fontRole: 13,
  fontLine: 19,
};
export const LAND = P.tLand;

// ---------------------------------------------------------------- the tour app's dashboard, in app px (1440x900)
// The picked marks are measure.mjs's boxes (coords.json, state dashboard) minus the window's origin; the rest follows
// the app's CSS (projects/tour). The plates are silhouettes of these regions, not the lifted UI.
const U = 90;
const PAGE = { x: 0, y: 0, w: 1440, h: 900 };
const DASH = { x: 236, y: 70, w: 1188, h: 816 }; // the routed DashboardPage, a little inside the main area
const WID = { x: 252, y: 133, w: 377.3, h: 133 }; // the first widget (tour-widget, its 4 px gutter included)
const SHELL = { x: 256, y: 137, w: 369.3, h: 125 }; // its card-shell
const BTN = { x: 490.9, y: 154, w: 77.5, h: 32 }; // its Archive button
const ELEM = { x: BTN.x - 6, y: BTN.y - 6, w: BTN.w + 12, h: BTN.h + 12 };
const wx = (px) => (px - PAGE.w / 2) / U;
const wy = (py) => (PAGE.h / 2 - py) / U;
const GEO = {
  U,
  PAGE,
  DASH,
  WID,
  SHELL,
  BTN,
  ELEM,
  RECTS: [PAGE, DASH, WID, SHELL, BTN, ELEM],
  HIT: [wx(BTN.x + BTN.w / 2), wy(BTN.y + BTN.h / 2)],
  WCENTER: [wx(WID.x + WID.w / 2), wy(WID.y + WID.h / 2)],
};
const COMP = ROLES.indexOf('component'),
  FRONT = ROLES.length - 1;
const Z_FULL = ROLES.map((_, i) => P.gaps.slice(0, i).reduce((s, g) => s + g, 0));

// ---------------------------------------------------------------- the pure function of time (Node and the page)
function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
function seg(t, a, b) {
  return clamp01((t - a) / (b - a));
}
function lerp(a, b, x) {
  return a + (b - a) * x;
}
function ioCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
function oCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}
function ioSine(x) {
  return -(Math.cos(Math.PI * x) - 1) / 2;
}
// the time at which the ray's head crosses a fraction f of its path (the inverse of ioSine)
function rayCross(f) {
  return P.tRay0 + (Math.acos(1 - 2 * f) / Math.PI) * (P.tRay1 - P.tRay0);
}
// the camera as [yaw, pitch, log distance, target x, y, z, lens shift x, y]
function overviewCam(t) {
  const o = ioCubic(seg(t, P.tOrbit0, P.tOrbit1));
  const drift = ioSine(seg(t, P.tOrbit1 - 0.4, P.tDive0));
  return [
    lerp(0, P.yaw1, o) + P.driftYaw * drift,
    lerp(0, P.pitch1, o) + P.driftPitch * drift,
    lerp(Math.log(P.dist0), Math.log(P.dist1), o) + P.driftDist * drift,
    P.target1[0] * o,
    P.target1[1] * o,
    P.target1[2] * o,
    P.shift1[0] * o,
    P.shift1[1] * o,
  ];
}
// the dive: overview at tDive0 -> rail at tRail -> landing at tLand, a cubic Hermite through the three keys with zero
// speed at both ends and a Catmull-Rom tangent at the rail
function diveCam(t) {
  const zW = Z_FULL[COMP];
  const keys = [
    { t: P.tDive0, v: overviewCam(P.tDive0) },
    { t: P.tRail, v: [P.railYaw, P.railPitch, Math.log(P.railDist), GEO.HIT[0], GEO.HIT[1], zW, 0, 0] },
    {
      t: P.tLand,
      v: [0, 0, Math.log(P.distEnd), GEO.WCENTER[0] + P.cardOff[0], GEO.WCENTER[1] + P.cardOff[1], zW, 0, 0],
    },
  ];
  const [k0, k1, k2] = keys;
  const out = [];
  for (let c = 0; c < k0.v.length; c++) {
    const m1 = (k2.v[c] - k0.v[c]) / (k2.t - k0.t);
    const [a, b, ma, mb] = t < k1.t ? [k0, k1, 0, m1] : [k1, k2, m1, 0];
    const h = b.t - a.t,
      x = clamp01((t - a.t) / h);
    const x2 = x * x,
      x3 = x2 * x;
    out.push(
      (2 * x3 - 3 * x2 + 1) * a.v[c] + (x3 - 2 * x2 + x) * h * ma + (-2 * x3 + 3 * x2) * b.v[c] + (x3 - x2) * h * mb,
    );
  }
  return out;
}

/**
 * The scene at t seconds: { camera: { position, target, shift, fov }, plates: { role, z, opacity, lit, dim, quiet,
 * slot, label }[], ray: { head, zHead, opacity }, ring, card }. Pure: the same t gives the same pose, in any order.
 */
export function pose(t) {
  const sep = ioCubic(seg(t, P.tSep0, P.tSep1));
  const z = Z_FULL.map((zf) => zf * sep);
  const head = ioSine(seg(t, P.tRay0, P.tRay1));
  const span = Z_FULL[FRONT] - Z_FULL[COMP];
  const crossT = (i) => rayCross((Z_FULL[FRONT] - Z_FULL[i]) / span);
  const lit = oCubic(seg(t, P.tRay1, P.tRay1 + P.litDur));
  const push = ioCubic(seg(t, P.tDive0, P.tLand));
  const card = oCubic(seg(t, P.tCard0, P.tCard1));
  const slot = seg(sep, 0.2, 0.75);
  const labelsOut = ioSine(seg(t, P.tLabelOut0, P.tLabelOut1));
  // the plates the camera passes on its way in fade as it nears them
  const passed = { wrapper: [P.tShell0, P.tShell1], library: [P.tUi0, P.tUi1], element: [P.tFront0, P.tFront1] };
  let pages = 0;
  const plates = ROLES.map((role, i) => {
    const dim = i > COMP && i < FRONT ? oCubic(seg(t, crossT(i), crossT(i) + P.dimDur)) : 0;
    const out = passed[role] ? ioSine(seg(t, ...passed[role])) : 0;
    const opacity =
      role === 'page'
        ? lerp(1, [0.28, 0.32][pages++], push)
        : role === 'component'
          ? 1
          : role === 'element'
            ? 1 - out
            : (1 - 0.78 * dim) * (1 - out);
    // the labels come in front to back, once the layers have come apart
    const l0 = P.tLabel0 + (ROLES.length - 1 - i) * P.labelStagger;
    const label = oCubic(seg(t, l0, l0 + P.labelFade)) * (1 - 0.68 * dim) * (1 - labelsOut);
    return {
      role,
      z: z[i],
      opacity,
      lit: role === 'component' ? lit : 0,
      dim,
      quiet: role === 'component' ? P.quiet * card : 0,
      slot: role === 'component' ? slot * (1 - lit) : slot,
      label,
    };
  });
  const [yaw, pitch, logD, tx, ty, tz, sx, sy] = t < P.tDive0 ? overviewCam(t) : diveCam(t);
  const d = Math.exp(logD),
    cp = Math.cos((pitch * Math.PI) / 180);
  const camera = {
    position: [
      tx + d * Math.sin((yaw * Math.PI) / 180) * cp,
      ty + d * Math.sin((pitch * Math.PI) / 180),
      tz + d * Math.cos((yaw * Math.PI) / 180) * cp,
    ],
    target: [tx, ty, tz],
    shift: [sx, sy],
    fov: P.fov,
  };
  return {
    t,
    camera,
    plates,
    ray: {
      head,
      zHead: lerp(z[FRONT], z[COMP], head),
      opacity: (1 - ioSine(seg(t, P.tRayOut0, P.tRayOut1))) * (head > 0 ? 1 : 0),
    },
    ring: oCubic(seg(t, P.tRay1 - 0.05, P.tRay1 + 0.4)),
    card,
  };
}

const PURE = [clamp01, seg, lerp, ioCubic, oCubic, ioSine, rayCross, overviewCam, diveCam, pose];

// ---------------------------------------------------------------- the page: plates, labels, card (browser only)
// Neutral greys for every silhouette; magenta only for the ray, the lit component and the landing accent.
const G = {
  sheet: 'rgba(34, 34, 38, 0.62)',
  sheetEdge: 'rgba(255, 255, 255, 0.13)',
  card: '#212125',
  cardEdge: '#2F2F35',
  bar: '#38383F',
  barLo: '#2C2C32',
  barHi: '#4A4A52',
  slot: 'rgba(255, 255, 255, 0.20)',
  C: { magenta: BRAND.magenta, surface: BRAND.surface, text: BRAND.text, muted: BRAND.muted, ground: BRAND.ground },
};
const PAD = 40; // app px of transparent margin around every plate (room for border and glow)

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function fillRR(ctx, x, y, w, h, r, color) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}
function strokeRR(ctx, x, y, w, h, r, color, lw, dash) {
  rr(ctx, x, y, w, h, r);
  ctx.setLineDash(dash || []);
  ctx.lineWidth = lw;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.setLineDash([]);
}
function bar(ctx, x, y, w, h, color) {
  fillRR(ctx, x, y, w, h, h / 2, color);
}
function dot(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
function plateCanvas(rect, scale, draw, opts) {
  const c = document.createElement('canvas');
  c.width = Math.round((rect.w + 2 * PAD) * scale);
  c.height = Math.round((rect.h + 2 * PAD) * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  ctx.translate(PAD, PAD);
  draw(ctx, rect.w, rect.h, opts || {});
  return c;
}
// the "…" trigger beside a widget's button
function trigger(ctx, x, y, color) {
  strokeRR(ctx, x, y, 32, 32, 6, color, 2);
  for (let i = 0; i < 3; i++) dot(ctx, x + 10 + i * 6, y + 16, 1.8, color);
}
// a widget card of the dashboard: title, value, note; Archive and the trigger top right (card-shell's actions)
function widgetCard(ctx, x, y, w, h, k) {
  fillRR(ctx, x, y, w, h, 10, G.card);
  strokeRR(ctx, x, y, w, h, 10, G.cardEdge, 2);
  bar(ctx, x + 21, y + 24, [89, 125, 97][k], 10, G.bar);
  fillRR(ctx, x + 21, y + 46, [34, 124, 34][k], 26, 5, G.barHi);
  bar(ctx, x + 21, y + 90, [125, 135, 100][k], 10, G.barLo);
  const tx = x + w - 17 - 32;
  const bw = GEO.BTN.w;
  fillRR(ctx, tx - 8 - bw, y + 17, bw, 32, 6, G.bar);
  bar(ctx, tx - 8 - bw + 16, y + 28, bw - 32, 10, G.barHi);
  trigger(ctx, tx, y + 17, G.bar);
}

// ---- the page shell: top bar (logo, name, search, avatar), sidebar (five items, the first active)
function drawPage(ctx, w, h, o) {
  const D = GEO.DASH;
  if (o.slots) {
    strokeRR(ctx, D.x, D.y, D.w, D.h, 14, G.slot, 2, [14, 10]);
    return;
  }
  fillRR(ctx, 0, 0, w, h, 18, G.C.surface);
  ctx.save();
  rr(ctx, 0, 0, w, h, 18);
  ctx.clip();
  ctx.fillStyle = '#202024';
  ctx.fillRect(0, 0, w, 56);
  ctx.fillStyle = '#1D1D21';
  ctx.fillRect(0, 56, 220, h - 56);
  ctx.fillStyle = '#2A2A30';
  ctx.fillRect(0, 55, w, 2);
  ctx.fillRect(219, 56, 2, h - 56);
  ctx.restore();
  fillRR(ctx, 24, 16, 24, 24, 6, G.barHi);
  bar(ctx, 58, 22, 74, 12, G.bar);
  strokeRR(ctx, 244, 10, 420, 36, 8, G.bar, 2);
  bar(ctx, 258, 23, 190, 10, G.barLo);
  dot(ctx, 1400, 28, 16, G.bar);
  [74, 53, 70, 50, 53].forEach((bw, i) => {
    const y = 90 + i * 39;
    if (i === 0) {
      fillRR(ctx, 12, y - 18, 196, 35, 6, '#27272D');
      bar(ctx, 24, y - 6, bw, 12, G.barHi);
    } else bar(ctx, 24, y - 6, bw, 12, G.barLo);
  });
  strokeRR(ctx, 0, 0, w, h, 18, '#2E2E34', 2);
}

// ---- the routed page: heading and link, three widget cards (the picked one is the next plate's slot), a wide line
// chart and the "Recent invoices" list
function drawDashboard(ctx, w, h, o) {
  const D = GEO.DASH,
    Wd = GEO.WID;
  const X = (x) => x - D.x,
    Y = (y) => y - D.y;
  if (o.slots) {
    strokeRR(ctx, X(Wd.x), Y(Wd.y), Wd.w, Wd.h, 12, G.slot, 2, [12, 9]);
    return;
  }
  fillRR(ctx, 0, 0, w, h, 14, G.sheet);
  strokeRR(ctx, 0, 0, w, h, 14, G.sheetEdge, 2);
  bar(ctx, X(252), Y(88), 176, 20, G.barHi);
  bar(ctx, X(1308), Y(95), 100, 12, G.bar);
  const S = GEO.SHELL;
  [1, 2].forEach((k) => widgetCard(ctx, X(S.x + k * 389.33), Y(S.y), S.w, S.h, k));
  // the chart: title, four grid lines, the revenue line (the app's polyline, viewBox 600x220 on 710x506)
  const cx = X(256),
    cy = Y(288);
  fillRR(ctx, cx, cy, 752, 580, 10, G.card);
  strokeRR(ctx, cx, cy, 752, 580, 10, G.cardEdge, 2);
  bar(ctx, X(277), Y(312), 150, 10, G.bar);
  ctx.fillStyle = G.barLo;
  [20, 80, 140, 200].forEach((v) => ctx.fillRect(X(277), Y(341 + v * 2.3), 710, 2));
  const pts = [170, 150, 160, 120, 130, 95, 110, 70, 85, 50, 60, 30];
  ctx.beginPath();
  pts.forEach((v, i) => {
    const px = X(277 + ((i * 600) / 11) * 1.1833),
      py = Y(341 + v * 2.3);
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
  ctx.lineWidth = 4;
  ctx.strokeStyle = G.barHi;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // the list: title, seven rows of a dot, a name, a status line and an amount
  const lx = X(1028);
  fillRR(ctx, lx, cy, 376, 580, 10, G.card);
  strokeRR(ctx, lx, cy, 376, 580, 10, G.cardEdge, 2);
  bar(ctx, X(1049), Y(312), 100, 10, G.bar);
  for (let i = 0; i < 7; i++) {
    const yc = Y(358 + i * 50);
    dot(ctx, X(1063), yc, 14, G.bar);
    bar(ctx, X(1089), yc - 12, [120, 95, 90, 100, 80, 85, 70][i], 11, G.bar);
    bar(ctx, X(1089), yc + 5, [90, 120, 90, 105, 90, 90, 120][i], 9, G.barLo);
    const aw = [48, 44, 46, 32, 44, 32, 44][i];
    bar(ctx, X(1383) - aw, yc - 6, aw, 11, G.bar);
  }
}

// ---- the component that declares the element: its own template's content (title, value, note, the trigger) and,
// lit, the button as the template declares it: <button ui-button>Archive</button>
function drawWidget(ctx, w, h, o) {
  const Wd = GEO.WID,
    B = GEO.BTN;
  const b = { x: B.x - Wd.x, y: B.y - Wd.y, w: B.w, h: B.h };
  if (o.slots) {
    strokeRR(ctx, b.x, b.y, b.w, b.h, 6, G.slot, 2, [8, 6]);
    return;
  }
  const lit = !!o.lit;
  if (lit) {
    ctx.save();
    ctx.shadowColor = 'rgba(255, 0, 200, 0.35)';
    ctx.shadowBlur = 22;
    fillRR(ctx, 0, 0, w, h, 12, 'rgba(30, 22, 30, 0.92)');
    ctx.restore();
    strokeRR(ctx, 0, 0, w, h, 12, G.C.magenta, 2.5);
  } else {
    fillRR(ctx, 0, 0, w, h, 12, G.sheet);
    strokeRR(ctx, 0, 0, w, h, 12, G.sheetEdge, 2);
  }
  // quiet: the content recedes under the landing card; what lies right under the card goes entirely
  ctx.globalAlpha = o.quiet ? 0.3 : 1;
  const b1 = lit ? G.barHi : G.bar,
    b2 = lit ? G.bar : G.barLo;
  bar(ctx, 25, 28, 89, 10, b1);
  if (!o.quiet) {
    fillRR(ctx, 25, 50, 34, 26, 5, b1);
    bar(ctx, 25, 94, 125, 10, b2);
  }
  trigger(ctx, b.x + b.w + 8, b.y, b1);
  ctx.globalAlpha = 1;
  if (lit) {
    strokeRR(ctx, b.x, b.y, b.w, b.h, 6, G.C.magenta, 2);
    ctx.fillStyle = G.C.muted;
    ctx.font = '600 13px "Inter Origin"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(o.text, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
}

// ---- the wrapper: card-shell's frame, its actions row top right and, while apart, its two projection slots
function drawCardShell(ctx, w, h, o) {
  const S = GEO.SHELL,
    B = GEO.BTN;
  const a = { x: B.x - S.x - 6, y: B.y - S.y - 6, w: B.w + 8 + 32 + 12, h: B.h + 12 };
  if (o.slots) {
    strokeRR(ctx, a.x, a.y, a.w, a.h, 8, G.slot, 2, [8, 6]);
    strokeRR(ctx, 14, 14, a.x - 28, h - 28, 8, G.slot, 2, [8, 6]);
    return;
  }
  fillRR(ctx, 0, 0, w, h, 10, 'rgba(255, 255, 255, 0.035)');
  fillRR(ctx, a.x, a.y, a.w, a.h, 8, 'rgba(255, 255, 255, 0.06)');
  strokeRR(ctx, 0, 0, w, h, 10, '#55555E', 2.5);
}

// ---- the library's button shape, with the element's text
function drawUiButton(ctx, w, h, o) {
  fillRR(ctx, 0, 0, w, h, 6, '#3C3C45');
  strokeRR(ctx, 0.75, 0.75, w - 1.5, h - 1.5, 5.5, '#55555E', 1.5);
  ctx.fillStyle = G.C.text;
  ctx.font = '600 13px "Inter Origin"';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(o.text, w / 2, h / 2 + 1);
}

// ---- the element: the picked <button>'s box
function drawElement(ctx, w, h) {
  fillRR(ctx, 0, 0, w, h, 9, 'rgba(245, 242, 247, 0.09)');
  strokeRR(ctx, 1, 1, w - 2, h - 2, 8, 'rgba(245, 242, 247, 0.9)', 2);
}

// a label chip: the role small and spaced, the block line (wrapped where it was given wrapped) under it
function labelCanvas(role, lines, lit) {
  const S = 2,
    rolePx = P.fontRole,
    linePx = P.fontLine,
    padX = 14,
    padY = 11,
    gap = 7,
    lead = 5;
  const m = document.createElement('canvas').getContext('2d');
  m.font = `600 ${rolePx}px "Inter Origin"`;
  m.letterSpacing = '1.8px';
  const roleW = m.measureText(role.toUpperCase()).width;
  m.font = `500 ${linePx}px "JBM Origin"`;
  m.letterSpacing = '0px';
  const lineW = Math.max(...lines.map((l) => m.measureText(l).width));
  const w = Math.ceil(padX * 2 + Math.max(roleW, lineW)),
    h = padY * 2 + rolePx + gap + lines.length * linePx + (lines.length - 1) * lead;
  const c = document.createElement('canvas');
  c.width = w * S;
  c.height = h * S;
  const ctx = c.getContext('2d');
  ctx.scale(S, S);
  fillRR(ctx, 0.5, 0.5, w - 1, h - 1, 8, 'rgba(13, 17, 23, 0.9)');
  strokeRR(ctx, 0.5, 0.5, w - 1, h - 1, 8, lit ? 'rgba(255, 0, 200, 0.8)' : 'rgba(255, 255, 255, 0.12)', 1);
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${rolePx}px "Inter Origin"`;
  ctx.letterSpacing = '1.8px';
  ctx.fillStyle = lit ? G.C.magenta : G.C.muted;
  ctx.fillText(role.toUpperCase(), padX, padY + rolePx - 2);
  ctx.font = `500 ${linePx}px "JBM Origin"`;
  ctx.letterSpacing = '0px';
  ctx.fillStyle = G.C.text;
  lines.forEach((l, k) => ctx.fillText(l, padX, padY + rolePx + gap + (k + 1) * linePx + k * lead - 4));
  return { canvas: c, w, h };
}

// the landing card: the line's key small and spaced, the location in mono, its line number in magenta
function cardCanvas(card) {
  const S = 2.5,
    padX = 40,
    rolePx = 20,
    filePx = 44,
    gap = 14,
    padY = 30;
  const m = document.createElement('canvas').getContext('2d');
  m.font = `500 ${filePx}px "JBM Origin"`;
  const tw = m.measureText(card.dir + card.file + card.at).width;
  const w = Math.ceil(padX * 2 + 10 + tw),
    h = padY * 2 + rolePx + gap + filePx;
  const c = document.createElement('canvas');
  c.width = Math.round(w * S);
  c.height = Math.round(h * S);
  const ctx = c.getContext('2d');
  ctx.scale(S, S);
  fillRR(ctx, 0, 0, w, h, 14, G.C.surface);
  strokeRR(ctx, 0.75, 0.75, w - 1.5, h - 1.5, 13, 'rgba(255, 255, 255, 0.12)', 1.5);
  ctx.save();
  rr(ctx, 0, 0, w, h, 14);
  ctx.clip();
  ctx.fillStyle = G.C.magenta;
  ctx.fillRect(0, 0, 8, h);
  ctx.restore();
  ctx.font = `600 ${rolePx}px "Inter Origin"`;
  ctx.letterSpacing = '3px';
  ctx.fillStyle = G.C.muted;
  ctx.fillText(card.key, padX + 10, padY + rolePx - 3);
  ctx.letterSpacing = '0px';
  ctx.font = `500 ${filePx}px "JBM Origin"`;
  let x = padX + 10;
  const y = padY + rolePx + gap + filePx - 8;
  [
    [card.dir, G.C.muted],
    [card.file, G.C.text],
    [card.at, G.C.magenta],
  ].forEach(([s, color]) => {
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
    x += ctx.measureText(s).width;
  });
  return { canvas: c, w, h };
}

function ringCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.shadowColor = 'rgba(255, 0, 200, 0.6)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(128, 128, 78, 0, Math.PI * 2);
  ctx.lineWidth = 7;
  ctx.strokeStyle = G.C.magenta;
  ctx.stroke();
  ctx.shadowBlur = 0;
  dot(ctx, 128, 128, 16, G.C.magenta);
  return c;
}

const SHADERS = {
  vert: `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  // premultiplied textures: base -> lit -> quiet cross-fades, slot outlines on top, global opacity
  tex: `
  uniform sampler2D uA; uniform sampler2D uB; uniform sampler2D uC; uniform sampler2D uD;
  uniform float uMix; uniform float uQuiet; uniform float uSlot; uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec4 c = mix(mix(texture2D(uA, vUv), texture2D(uB, vUv), uMix), texture2D(uD, vUv), uQuiet);
    vec4 s = texture2D(uC, vUv) * uSlot;
    gl_FragColor = (s + c * (1.0 - s.a)) * uOpacity;
  }`,
  // the ray: the segment uA..uB as a screen-space strip of constant pixel width, a thin core in a soft glow
  rayVert: `
  uniform vec3 uA; uniform vec3 uB; uniform vec2 uRes; uniform float uWidth;
  attribute float aEnd; attribute float aSide;
  varying float vSide;
  void main() {
    vec4 ca = projectionMatrix * viewMatrix * vec4(uA, 1.0);
    vec4 cb = projectionMatrix * viewMatrix * vec4(uB, 1.0);
    vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRes;
    float l = length(d);
    vec2 dir = l > 1e-4 ? d / l : vec2(1.0, 0.0);
    vec4 c = mix(ca, cb, aEnd);
    c.xy += vec2(-dir.y, dir.x) * aSide * uWidth / uRes * c.w;
    vSide = aSide;
    gl_Position = c;
  }`,
  ray: `
  uniform vec3 uColor; uniform float uOpacity; uniform float uWidth; uniform float uCorePx;
  varying float vSide;
  void main() {
    float px = abs(vSide) * uWidth * 0.5;
    float core = 1.0 - smoothstep(uCorePx * 0.5 - 0.6, uCorePx * 0.5 + 0.6, px);
    float d = abs(vSide);
    float glow = exp(-d * d * 5.0) * 0.2;
    float a = clamp(core + glow, 0.0, 1.0) * uOpacity;
    gl_FragColor = vec4(uColor * a, a);
  }`,
  // a flat colour quad (leader lines) or disc (anchor dots) for the label layer
  solid: `
  uniform vec3 uColor; uniform float uOpacity; uniform float uDisc;
  varying vec2 vUv;
  void main() {
    float a = uOpacity;
    if (uDisc > 0.5) { float d = length(vUv - 0.5) * 2.0; a *= 1.0 - smoothstep(1.0 - fwidth(d) * 1.5, 1.0, d); }
    gl_FragColor = vec4(uColor * a, a);
  }`,
};

// Builds the scene once (fonts, textures, meshes) and returns { render(t) }, which draws pose(t).
async function build(canvas, cfg) {
  await Promise.all([
    document.fonts.load(`600 ${P.fontRole}px "Inter Origin"`),
    document.fonts.load(`500 ${P.fontLine}px "JBM Origin"`),
  ]);
  THREE.ColorManagement.enabled = false; // flat graphic look: the hex values drawn are the hex values shown
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(new THREE.Color(G.C.ground), 1);
  renderer.autoClear = false;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(P.fov, W / H, 0.05, 400);
  const hud = new THREE.Scene();
  const hudCam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -10, 10);
  const PREMUL = {
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  };
  const tex = (cnv) => {
    const t = new THREE.CanvasTexture(cnv);
    t.premultiplyAlpha = true;
    t.anisotropy = aniso;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  const EMPTY = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  EMPTY.needsUpdate = true;
  const texMaterial = (a, b, c, d) =>
    new THREE.ShaderMaterial({
      ...PREMUL,
      uniforms: {
        uA: { value: a },
        uB: { value: b || a },
        uC: { value: c || EMPTY },
        uD: { value: d || b || a },
        uMix: { value: 0 },
        uQuiet: { value: 0 },
        uSlot: { value: 0 },
        uOpacity: { value: 1 },
      },
      vertexShader: SHADERS.vert,
      fragmentShader: SHADERS.tex,
    });
  const solidMaterial = (color, disc) =>
    new THREE.ShaderMaterial({
      ...PREMUL,
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 1 }, uDisc: { value: disc ? 1 : 0 } },
      vertexShader: SHADERS.vert,
      fragmentShader: SHADERS.solid,
    });
  const wx = (px) => (px - GEO.PAGE.w / 2) / GEO.U,
    wy = (py) => (GEO.PAGE.h / 2 - py) / GEO.U;

  // plates, back to front, each with its silhouette (and lit, quiet and slot versions where it has them)
  const PLATES = [
    { draw: drawPage, scale: 1.25, slots: true },
    { draw: drawDashboard, scale: 1.5, slots: true },
    { draw: drawWidget, scale: 5, slots: true, lit: true },
    { draw: drawCardShell, scale: 4, slots: true },
    { draw: drawUiButton, scale: 8 },
    { draw: drawElement, scale: 8 },
  ].map((p, i) => ({ ...p, ...cfg.plates[i], rect: GEO.RECTS[i] }));
  const text = cfg.text;
  const plates = PLATES.map((p, i) => {
    const base = tex(plateCanvas(p.rect, p.scale, p.draw, { text }));
    const lit = p.lit ? tex(plateCanvas(p.rect, p.scale, p.draw, { lit: true, text })) : null;
    const quiet = p.lit ? tex(plateCanvas(p.rect, p.scale, p.draw, { lit: true, quiet: true, text })) : null;
    const slots = p.slots ? tex(plateCanvas(p.rect, p.scale, p.draw, { slots: true, text })) : null;
    const geo = new THREE.PlaneGeometry((p.rect.w + 2 * PAD) / GEO.U, (p.rect.h + 2 * PAD) / GEO.U);
    const mesh = new THREE.Mesh(geo, texMaterial(base, lit, slots, quiet));
    mesh.renderOrder = i;
    mesh.position.set(wx(p.rect.x + p.rect.w / 2), wy(p.rect.y + p.rect.h / 2), 0);
    scene.add(mesh);
    return mesh;
  });

  // label chips (origin bottom-left), each tied to its plate by a two-part leader (stub and run) and an anchor dot
  const labels = PLATES.map((p, i) => {
    const L = labelCanvas(p.role, p.lines, false);
    const L2 = p.lit ? labelCanvas(p.role, p.lines, true) : null;
    const lgeo = new THREE.PlaneGeometry(L.w, L.h);
    lgeo.translate(L.w / 2, L.h / 2, 0);
    const chip = new THREE.Mesh(lgeo, texMaterial(tex(L.canvas), L2 ? tex(L2.canvas) : null));
    chip.renderOrder = 30 + i;
    const stub = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), solidMaterial(G.C.muted));
    const run = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), solidMaterial(G.C.muted));
    const anchor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), solidMaterial(G.C.muted, true));
    stub.renderOrder = run.renderOrder = 20 + i;
    anchor.renderOrder = 26 + i;
    hud.add(chip, stub, run, anchor);
    return { chip, stub, run, anchor, w: L.w, h: L.h };
  });

  // the ray: one segment between each pair of plates from the element back to the component
  const COMPI = ROLES.indexOf('component'),
    FRONTI = ROLES.length - 1;
  const HIT = GEO.HIT;
  const raySegs = [];
  for (let k = FRONTI; k > COMPI; k--) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('aEnd', new THREE.Float32BufferAttribute([0, 0, 1, 1], 1));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute([-1, 1, -1, 1], 1));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...PREMUL,
        side: THREE.DoubleSide,
        uniforms: {
          uA: { value: new THREE.Vector3() },
          uB: { value: new THREE.Vector3() },
          uRes: { value: new THREE.Vector2(W, H) },
          uWidth: { value: P.rayGlowPx },
          uCorePx: { value: P.rayCorePx },
          uColor: { value: new THREE.Color(G.C.magenta) },
          uOpacity: { value: 0 },
        },
        vertexShader: SHADERS.rayVert,
        fragmentShader: SHADERS.ray,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = k - 0.5; // after the plate behind it, before the plate in front of it
    m.userData = { front: k, back: k - 1 };
    scene.add(m);
    raySegs.push(m);
  }
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), texMaterial(tex(ringCanvas())));
  ring.renderOrder = COMPI + 0.2;
  scene.add(ring);
  const K = cardCanvas(cfg.card);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(P.cardW, (P.cardW * K.h) / K.w), texMaterial(tex(K.canvas)));
  card.renderOrder = COMPI + 0.4;
  scene.add(card);

  const v = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3();
  const MAGENTA = new THREE.Color(G.C.magenta),
    MUTED = new THREE.Color(G.C.muted),
    col = new THREE.Color();
  // a world point on the label layer (origin at the frame's centre, y up, px)
  const project = (x, y, z, out) => {
    out.set(x, y, z).project(camera);
    return out.set((out.x * W) / 2, (out.y * H) / 2, 0);
  };
  const place = (mesh, x0, y0, x1, y1, thickness) => {
    const dx = x1 - x0,
      dy = y1 - y0;
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
    mesh.rotation.set(0, 0, Math.atan2(dy, dx));
    mesh.scale.set(Math.max(Math.hypot(dx, dy), 0.001), thickness, 1);
  };

  function render(t) {
    const s = pose(Math.min(cfg.dur, Math.max(0, Number(t) || 0)));
    s.plates.forEach((p, i) => {
      const m = plates[i],
        u = m.material.uniforms;
      m.position.z = p.z;
      u.uOpacity.value = p.opacity;
      u.uMix.value = p.lit;
      u.uQuiet.value = p.quiet;
      u.uSlot.value = PLATES[i].slots ? p.slot : 0;
      m.visible = p.opacity > 0.001;
    });
    const c = s.camera;
    camera.position.set(...c.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(...c.target);
    // lens shift: frames the stack beside the label column without changing the perspective
    camera.setViewOffset(W, H, -c.shift[0], c.shift[1], W, H);
    camera.updateMatrixWorld(true);

    raySegs.forEach((m) => {
      const zf = s.plates[m.userData.front].z,
        zb = s.plates[m.userData.back].z;
      const zEnd = Math.max(zb, s.ray.zHead);
      const op = s.ray.opacity;
      if (zf - zEnd <= 1e-4 || op <= 0.001) {
        m.visible = false;
        return;
      }
      // clip the segment to the space in front of the camera, which rides close to the ray in the dive
      const near = 0.3;
      const za = a.set(HIT[0], HIT[1], zf).applyMatrix4(camera.matrixWorldInverse).z;
      const zb2 = b.set(HIT[0], HIT[1], zEnd).applyMatrix4(camera.matrixWorldInverse).z;
      if (za > -near && zb2 > -near) {
        m.visible = false;
        return;
      }
      let zFront = zf,
        zBack = zEnd;
      if (za > -near) zFront = zf + (zEnd - zf) * ((za + near) / (za - zb2));
      if (zb2 > -near) zBack = zf + (zEnd - zf) * ((za + near) / (za - zb2));
      m.visible = true;
      m.material.uniforms.uA.value.set(HIT[0], HIT[1], zFront);
      m.material.uniforms.uB.value.set(HIT[0], HIT[1], zBack);
      m.material.uniforms.uOpacity.value = op;
    });

    const zW = s.plates[COMPI].z;
    ring.position.set(HIT[0], HIT[1], zW + 0.004);
    const rs = 0.55 + 0.45 * s.ring;
    ring.scale.set(rs, rs, 1);
    ring.material.uniforms.uOpacity.value = s.ring * (1 - s.card);
    ring.visible = s.ring * (1 - s.card) > 0.001;
    card.position.set(GEO.WCENTER[0] + P.cardOff[0], GEO.WCENTER[1] + P.cardOff[1], zW + 0.02);
    const cs = 0.94 + 0.06 * s.card;
    card.scale.set(cs, cs, 1);
    card.material.uniforms.uOpacity.value = s.card;
    card.visible = s.card > 0.001;

    // labels: a column of chips on the right, each tied to its plate by a leader line
    let top = P.col.top;
    P.col.order.forEach((i) => {
      const L = labels[i],
        p = s.plates[i],
        rect = PLATES[i].rect;
      const op = p.label;
      const shown = op > 0.001;
      [L.chip, L.stub, L.run, L.anchor].forEach((m) => {
        m.visible = shown;
      });
      const rowTop = top;
      top += L.h + P.col.gap;
      if (!shown) return;
      const hx = P.col.x - W / 2,
        hyTop = H / 2 - rowTop;
      L.chip.position.set(hx, hyTop - L.h, 0);
      L.chip.material.uniforms.uOpacity.value = op;
      L.chip.material.uniforms.uMix.value = p.lit;
      const [au, av] = P.anchors[i];
      const q = project(wx(rect.x + au * rect.w), wy(rect.y + av * rect.h), p.z, v);
      if (P.above.includes(i)) {
        const bx = Math.min(Math.max(q.x, hx + 14), hx + L.w - 14),
          by = hyTop + 4;
        place(L.stub, bx, by, bx, by, 1.5);
        place(L.run, bx, by, q.x, q.y, 1.5);
      } else {
        const midY = hyTop - L.h / 2;
        place(L.stub, hx - 6, midY, P.col.x - W / 2 - 30, midY, 1.5);
        place(L.run, P.col.x - W / 2 - 30, midY, q.x, q.y, 1.5);
      }
      L.anchor.position.set(q.x, q.y, 0);
      col.copy(MUTED).lerp(MAGENTA, p.lit);
      [L.stub, L.run, L.anchor].forEach((m) => {
        m.material.uniforms.uColor.value.copy(col);
        m.material.uniforms.uOpacity.value = op * (m === L.anchor ? 0.95 : 0.55 + 0.35 * p.lit);
      });
    });

    renderer.clear();
    renderer.render(scene, camera);
    renderer.render(hud, hudCam);
  }
  return { render };
}

// Wires the scene to HyperFrames: built once behind buildReady, drawn in the hf-seek listener at the scene's own time
// (the film's time minus the scene's start, which its host in index.html carries).
function start(cfg) {
  const canvas = document.getElementById(`${cfg.id}-gl`);
  const host = document.getElementById(cfg.id);
  const t0 = Number(host && host.getAttribute('data-start')) || 0;
  let built = null,
    want = 0;
  const ready = build(canvas, cfg).then((s) => {
    built = s;
    built.render(want);
  });
  window.__hf = window.__hf || {};
  window.__hf.buildReady = window.__hf.buildReady || {};
  window.__hf.buildReady[`explode-${cfg.id}`] = ready;
  window.addEventListener('hf-seek', (e) => {
    const local = e.detail.time - t0;
    if (local < -0.5 || local > cfg.dur + 0.5) return;
    want = Math.min(cfg.dur, Math.max(0, local));
    if (built) built.render(want);
    else e.detail.waitUntil(ready);
  });
}

const PAGE_FNS = [
  rr,
  fillRR,
  strokeRR,
  bar,
  dot,
  plateCanvas,
  trigger,
  widgetCard,
  drawPage,
  drawDashboard,
  drawWidget,
  drawCardShell,
  drawUiButton,
  drawElement,
  labelCanvas,
  cardCanvas,
  ringCanvas,
  build,
  start,
];

// ---------------------------------------------------------------- Node: the composition
// JetBrains Mono at the label size advances 0.6 em; a line longer than the column wraps
const COL_CHARS = Math.floor((W - 40 - P.col.x - 28) / (P.fontLine * 0.6));

/** A block line in lines of at most `max` characters: broken before ' (' or ' · ' where it can, else at a space. */
export function wrap(line, max) {
  if (line.length <= max) return [line];
  let at = -1;
  for (const re of [/ \(/g, / · /g, / /g]) {
    for (const m of line.matchAll(re)) if (m.index <= max && m.index > 0) at = m.index;
    if (at > 0) break;
  }
  if (at < 0) return [line];
  return [line.slice(0, at), ...wrap(line.slice(at + 1), max)];
}

// 'Template: src/app/widget/widget.html:2' -> the card's key, directory, file and line
function landing(ray) {
  const m = String(ray).match(/^([^:]+):\s+(.*\/)?([^/]+?)(:\d+(?::\d+)?)?$/);
  if (!m) throw new Error(`explode: ray '${ray}' is no '<Key>: <path>:<line>' block line`);
  return { key: m[1].toUpperCase(), dir: m[2] ?? '', file: m[3], at: m[4] ?? '' };
}

// JSON for inside a <script>: no '<' that could close it
const scriptJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

/**
 * The exploded view of the picked element. spec: { id, dur, plates, ray, cap }
 * - plates: back to front, { label, line, role }: `label` names the layer (the canvas's description), `line` is its
 *   line of the real block (verbatim; a long one wraps), roles page, page, component, wrapper, library, element;
 * - ray: the block line the dive lands on, 'Template: src/app/widget/widget.html:2';
 * - cap: the caption. The motion lands at LAND (6 s) and holds; dur takes the hold and the whip out.
 */
export function explode({ id, dur, plates, ray, cap }) {
  const roles = (plates ?? []).map((p) => p.role);
  if (roles.join() !== ROLES.join())
    throw new Error(`explode: plates need the roles ${ROLES.join(', ')}, back to front (got ${roles.join(', ')})`);
  if (!(dur >= LAND + 0.3)) throw new Error(`explode: dur must be at least ${LAND + 0.3} s, to land and cut`);
  const cfg = {
    id,
    dur,
    plates: plates.map((p) => ({ role: p.role, label: p.label, lines: wrap(p.line, COL_CHARS) })),
    card: landing(ray),
    // the picked element's text, which its button shape shows: the quoted part of its line (Element: <button> "Archive")
    text: plates[FRONT].line.match(/"([^"]*)"/)?.[1] ?? '',
  };
  const s = sounds();
  const tl = new TL();
  const style = `
.x-gl{position:absolute;left:0;top:0;width:${W}px;height:${H}px}
`;
  const body = `    <div class="ground"></div>
    <div class="fill" id="${id}-enter" data-layout-ignore>
      <canvas id="${id}-gl" width="${W}" height="${H}" class="x-gl" role="img" aria-label="${esc(`Exploded view: ${plates.map((p) => p.label).join(', ')}`)}"></canvas>
    </div>
    ${capHtml(id, cap)}`;
  whips(tl, s, `#${id}-enter`, id, dur);
  caption(tl, id, 0.3);
  s.add('whoosh', P.tSep0, 0.3);
  s.add('click-soft', P.tRay1, 0.35);
  s.add('whoosh', P.tDive0, 0.35);
  const consts = { W, H, P, GEO, ROLES, COMP, FRONT, Z_FULL, G, PAD, SHADERS };
  const module = [
    `import * as THREE from './assets/three.module.js';`,
    ...Object.entries(consts).map(([k, v]) => `const ${k} = ${scriptJson(v)};`),
    ...[...PURE, ...PAGE_FNS].map(String),
    `const CFG = ${scriptJson(cfg)};`,
    'start(CFG);',
  ].join('\n');
  return { html: composition({ id, dur, style, body, tl, module }), sfx: s.list };
}
