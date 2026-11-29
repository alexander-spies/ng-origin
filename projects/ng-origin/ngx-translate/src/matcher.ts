export type FlatTranslations = readonly (readonly [key: string, value: string])[];

const MAX_KEYS = 3;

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

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
 * Returns up to three translation keys whose value matches the element text: exact matches first,
 * then values with `{{ param }}` placeholders, then values the text starts with.
 */
export function matchTextKeys(text: string, entries: FlatTranslations): string[] {
  const needle = collapse(text);
  if (!needle) {
    return [];
  }
  const exact: string[] = [];
  const parameterized: string[] = [];
  const prefixed: { key: string; length: number }[] = [];
  const placeholder = /{{\s*[^}]+?\s*}}/g;
  const boundary = /[\s\p{P}]/u;

  for (const [key, rawValue] of entries) {
    const value = collapse(rawValue);
    if (!value || !value.replace(placeholder, '').trim()) {
      continue;
    }
    if (value === needle) {
      exact.push(key);
      continue;
    }
    if (placeholder.test(value)) {
      placeholder.lastIndex = 0;
      const pattern = value.split(placeholder).map(escapeRegExp).join('(.+?)');
      if (new RegExp(`^${pattern}$`, 'u').test(needle)) {
        parameterized.push(key);
        continue;
      }
    }
    placeholder.lastIndex = 0;
    if (needle.startsWith(value) && boundary.test(needle.charAt(value.length))) {
      prefixed.push({ key, length: value.length });
    }
  }

  exact.sort(byKey);
  parameterized.sort(byKey);
  prefixed.sort((a, b) => b.length - a.length || byKey(a.key, b.key));
  return [...exact, ...parameterized, ...prefixed.map((p) => p.key)].slice(0, MAX_KEYS);
}
