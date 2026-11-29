export type FlatTranslations = readonly (readonly [key: string, value: string])[];

const MAX_KEYS = 3;
// Longer texts are matched exactly only. The placeholder and prefix tiers would mostly find noise in them, and the
// matcher runs synchronously in the pick's pointerdown handler.
const MAX_FUZZY_LENGTH = 200;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Flattens nested translation objects into `[dotKey, string]` pairs. Only string leaves are kept;
 * arrays, functions and all other values are skipped without being called or stringified.
 */
export function flattenTranslations(translations: unknown): FlatTranslations {
  const result: [string, string][] = [];
  const active = new WeakSet<object>();
  const walk = (node: unknown, prefix: string): void => {
    if (!isPlainObject(node) || active.has(node)) {
      return;
    }
    active.add(node);
    for (const name of Object.keys(node)) {
      const key = prefix ? `${prefix}.${name}` : name;
      const value = node[name];
      if (typeof value === 'string') {
        result.push([key, value]);
      } else if (isPlainObject(value)) {
        walk(value, key);
      }
    }
    active.delete(node);
  };
  walk(translations, '');
  return result;
}

function byKey(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Whether `text` is the literal `parts` of a value in order, with each placeholder between them standing for at least
 * one character. Every middle part is taken at its leftmost possible position, which leaves the most room for the
 * parts after it, so no other placement needs to be tried. Linear in the text length, unlike a regex with a lazy group
 * per placeholder, which backtracks.
 */
function fillsPlaceholders(text: string, parts: readonly string[]): boolean {
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!text.startsWith(first) || !text.endsWith(last)) {
    return false;
  }
  const end = text.length - last.length;
  let cursor = first.length;
  for (let i = 1; i < parts.length - 1; i++) {
    const at = text.indexOf(parts[i], cursor + 1);
    if (at < 0) {
      return false;
    }
    cursor = at + parts[i].length;
  }
  return cursor < end;
}

/**
 * Returns up to three translation keys whose value matches the element text: exact matches first, then values with
 * `{{ param }}` placeholders, then values the text starts with. Values without a letter or digit outside their
 * placeholders are ignored. Texts longer than 200 characters are matched exactly only.
 */
export function matchTextKeys(text: string, entries: FlatTranslations): string[] {
  const needle = collapse(text);
  if (!needle) {
    return [];
  }
  const fuzzy = needle.length <= MAX_FUZZY_LENGTH;
  const exact: string[] = [];
  const parameterized: string[] = [];
  const prefixed: { key: string; length: number }[] = [];
  const placeholder = /{{\s*[^}]+?\s*}}/;
  const letterOrDigit = /[\p{L}\p{N}]/u;
  const boundary = /[\s\p{P}]/u;

  for (const [key, rawValue] of entries) {
    const value = collapse(rawValue);
    const parts = value.split(placeholder);
    // Values such as `{{name}}` or `{{lastName}}, {{firstName}}` would match almost any text.
    if (!letterOrDigit.test(parts.join(''))) {
      continue;
    }
    if (value === needle) {
      exact.push(key);
      continue;
    }
    if (!fuzzy) {
      continue;
    }
    if (parts.length > 1 && fillsPlaceholders(needle, parts)) {
      parameterized.push(key);
      continue;
    }
    if (needle.startsWith(value) && boundary.test(needle.charAt(value.length))) {
      prefixed.push({ key, length: value.length });
    }
  }

  exact.sort(byKey);
  parameterized.sort(byKey);
  prefixed.sort((a, b) => b.length - a.length || byKey(a.key, b.key));
  return [...exact, ...parameterized, ...prefixed.map((p) => p.key)].slice(0, MAX_KEYS);
}
