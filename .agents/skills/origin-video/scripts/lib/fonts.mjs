// Fonts stay on this machine. HyperFrames' compiler (0.9.2; its references/format.md, "Fonts") fetches from Google Fonts
// every family it does not find as an @font-face in the page: system names such as "Segoe UI" or Helvetica are aliased
// to a bundled family, and even a bundled one (Inter, Roboto, …) is supplemented from Google Fonts. It also puts Inter in
// front of a font-family (or a font custom property) whose first family is generic. It has no switch to turn that off.
// So the film names only its own faces ('Inter Origin', 'JBM Origin', look.mjs FONTS), through var(--sans) and
// var(--mono), which the window sets; generic families stay behind those, or in a `font` shorthand, which the compiler
// leaves alone and does not fetch.
import { FONTS } from './look.mjs';

// what the compiler takes for a generic family, as it lists them
const GENERIC = new Set([
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'emoji',
  'math',
  'fangsong',
  '-apple-system',
  'blinkmacsystemfont',
]);
const KEYWORD = /^(inherit|initial|unset|revert|revert-layer)$/i;
const MONO = /mono|menlo|monaco|consolas|courier/i;
// the film's window defines both (look.mjs .win; verify-lift and measure define them too)
const FILM_VARS = new Set(['--sans', '--mono']);

// font-family, the font shorthand, and custom properties that hold a family (--font, --app-font, --font-sans, …)
const DECL = /(?<![\w-])(font-family|font|--[\w-]*font[\w-]*)(\s*:\s*)([^;{}]*)/g;
const familyProp = (prop) =>
  prop === 'font-family' ||
  (prop.startsWith('--') &&
    /font(-family)?(-[\w]+)?$/.test(prop) &&
    !/(size|weight|style|feature|variation|stretch|display|smoothing|kerning|synthesis|optical|height|line)/.test(
      prop,
    ));
// the family part of a font shorthand: what follows the size (and line height); '' for `font: inherit` and the like
const SHORTHAND =
  /^(.*?(?:^|\s)[-+]?[\d.]+(?:px|em|rem|%|pt|pc|cm|mm|in|q|vh|vw|vmin|vmax|ex|ch|lh)(?:\s*\/\s*\S+)?\s+)(\S.*)$/i;

// a comma list at the top level (commas inside var() stay)
function split(value) {
  const parts = [];
  let depth = 0,
    cur = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}
const unquote = (s) => s.replace(/^['"]|['"]$/g, '').trim();

// a value split into its text, an `!important` and the whitespace after it
function parts(raw) {
  const m = raw.match(/^(.*?)(\s*!important)?(\s*)$/s);
  return { value: m[1].trim(), important: m[2] ?? '', tail: m[3] };
}

function mapStack(value) {
  if (!value || KEYWORD.test(value) || value.startsWith('var(')) return value;
  return MONO.test(value) ? 'var(--mono, monospace)' : 'var(--sans, sans-serif)';
}

function rewrite(css) {
  return css.replace(DECL, (whole, prop, sep, raw) => {
    const { value, important, tail } = parts(raw);
    if (prop === 'font') {
      const m = value.match(SHORTHAND);
      return m ? `${prop}${sep}${m[1]}${mapStack(m[2])}${important}${tail}` : whole;
    }
    if (prop !== 'font-family' && (!familyProp(prop) || /^[-+]?[\d.#]/.test(value))) return whole;
    return `${prop}${sep}${mapStack(value)}${important}${tail}`;
  });
}

/**
 * Maps every font stack of a lift onto the film's faces: a monospace stack onto var(--mono, monospace), any other onto
 * var(--sans, sans-serif). Keywords (inherit, …) and var() stay. `html: true` rewrites the inline styles and <style>
 * elements of lifted HTML, where quotes are &quot;, and leaves its text alone.
 */
export function localFonts(text, { html = false } = {}) {
  if (!html) return rewrite(text);
  return text
    .replace(/ style="([^"]*)"/g, (_, s) => ` style="${rewrite(s.replace(/&quot;/g, '"')).replace(/"/g, '&quot;')}"`)
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g, (_, a, css, z) => a + rewrite(css) + z);
}

// the families a page declares with @font-face
const declared = (text) =>
  new Set(
    [...text.matchAll(/@font-face\s*\{[^}]*?font-family\s*:\s*([^;}]+)/g)].map((m) => unquote(m[1]).toLowerCase()),
  );
const FILM_FACES = declared(FONTS);

// would this family list make the compiler fetch? `genericFirst`: a generic first family gets Inter put in front
function fetches(value, known, genericFirst) {
  const families = split(value);
  if (!families.length || KEYWORD.test(families[0])) return false;
  const [first] = families;
  const v = first.match(/^var\(\s*(--[\w-]+)\s*(?:,(.*))?\)$/s);
  if (v) {
    const fallback = v[2]?.trim();
    // the film's variables resolve to its faces; another variable may fall back to its fallback
    if (!FILM_VARS.has(v[1]) && fallback && fetches(fallback, known, genericFirst)) return true;
    return families.slice(1).some((f) => fetchable(f, known));
  }
  if (genericFirst && GENERIC.has(unquote(first).toLowerCase())) return true;
  return families.some((f) => fetchable(f, known));
}
function fetchable(family, known) {
  const name = unquote(family).toLowerCase();
  return !!name && !name.startsWith('var(') && !GENERIC.has(name) && !KEYWORD.test(name) && !known.has(name);
}

/**
 * The font declarations in a page or stylesheet that would make HyperFrames fetch from Google Fonts: a family that is
 * neither generic nor declared with @font-face here or in the film's FONTS, or a generic first family in a font-family.
 * Returns them as written ('font-family: system-ui, "Segoe UI", sans-serif').
 */
export function fontFetches(text) {
  const known = new Set([...FILM_FACES, ...declared(text)]);
  const body = text.replace(/@font-face\s*\{[^}]*\}/g, '').replace(/&quot;/g, '"');
  const found = [];
  for (const [, prop, sep, raw] of body.matchAll(DECL)) {
    const { value } = parts(raw);
    let bad = false;
    if (prop === 'font') {
      const m = value.match(SHORTHAND);
      bad = !!m && fetches(m[2], known, false);
    } else if (familyProp(prop) && !/^[-+]?[\d.#]/.test(value)) bad = fetches(value, known, true);
    if (bad) found.push(`${prop}${sep}${value}`);
  }
  return found;
}
