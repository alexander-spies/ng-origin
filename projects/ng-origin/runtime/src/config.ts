/**
 * Modifier key combination that, held during a click, picks an element: `'alt'` (Alt+Click) or `'ctrl-shift'`
 * (Ctrl+Shift+Click). With Shift added to Alt (Alt+Shift+Click), or Alt added to Ctrl+Shift (Ctrl+Shift+Alt+Click),
 * the click appends the block to the last copied text instead.
 */
export type NgOriginModifier = 'alt' | 'ctrl-shift';

/**
 * Maps a visible text to the translation keys that produced it.
 *
 * Called when an element is picked, inside the injection context of the environment injector that `provideNgOrigin`
 * was registered in, so `inject()` works. `text` is the element's visible text with whitespace collapsed. It is not
 * called for form fields or for elements without text. Only the first 3 keys are used.
 */
export type TextKeysResolver = (text: string, element: Element) => readonly string[];

/**
 * Returns extra app context (for example route or user role) to include in the block.
 *
 * Called when an element is picked, inside the injection context of the environment injector that `provideNgOrigin`
 * was registered in, so `inject()` works. It must return a plain object, such as an object literal: spread state typed
 * by an interface or held in a class instance into one. Values that cannot be written as text are skipped.
 */
export type ContextCallback = () => Readonly<Record<string, unknown>>;

/** Options accepted by ng-origin. An option set to `undefined` counts as not set. */
export interface NgOriginConfig {
  /** Modifier key combination for the pick gesture. */
  readonly modifier?: NgOriginModifier | undefined;
  /**
   * Prefixes of the app's own CSS classes. The longest class that starts with one becomes the class anchor in the Find
   * line. Each prefix must be non-empty.
   */
  readonly appPrefixes?: readonly string[] | undefined;
  /**
   * Maps a selector prefix to the name of the library package it belongs to. Prefixes and package names must be
   * non-empty.
   */
  readonly libraries?: Readonly<Record<string, string>> | undefined;
  /** Named breakpoints, mapping a name to its minimum width in pixels. */
  readonly breakpoints?: Readonly<Record<string, number>> | undefined;
  /** Resolves translation keys for a visible text. */
  readonly textKeys?: TextKeysResolver | undefined;
  /** Supplies extra context values for the block. */
  readonly context?: ContextCallback | undefined;
  /**
   * Patterns whose matches are replaced by a redaction marker, on top of the built-in secret patterns. Every match is
   * replaced, with or without the `g` flag.
   */
  readonly redact?: readonly RegExp[] | undefined;
}

/** Configuration after defaults have been applied. */
export interface ResolvedConfig {
  /** Modifier key combination for the pick gesture. */
  readonly modifier: NgOriginModifier;
  /** Prefixes of the app's own CSS classes, for the class anchor. */
  readonly appPrefixes: readonly string[];
  /** Maps a selector prefix to the name of the library package it belongs to. */
  readonly libraries: Readonly<Record<string, string>>;
  /** Named breakpoints, mapping a name to its minimum width in pixels. */
  readonly breakpoints: Readonly<Record<string, number>>;
  /** Resolves translation keys for a visible text, if configured. */
  readonly textKeys?: TextKeysResolver;
  /** Supplies extra context values for the block, if configured. */
  readonly context?: ContextCallback;
  /** Patterns whose matches are replaced by a redaction marker. */
  readonly redact: readonly RegExp[];
}

/** The checked config with defaults applied, or the first wrong option with its console message. */
export type ConfigValidation =
  | { readonly ok: true; readonly config: ResolvedConfig }
  | { readonly ok: false; readonly option: string; readonly message: string };

type Draft = { -readonly [K in keyof ResolvedConfig]: ResolvedConfig[K] };

/** What an option must be, and a reader that returns the checked value, or undefined when the value is wrong. */
type OptionReader<T> = readonly [expected: string, read: (value: unknown) => T | undefined];

/** One reader per option, so a new option cannot be added without its check. */
type OptionReaders = { readonly [K in keyof NgOriginConfig]-?: OptionReader<NonNullable<ResolvedConfig[K]>> };

/**
 * Checks a config that may come from untyped code and applies the defaults. Unknown options are errors; options set
 * to `undefined` count as not set. Lists and maps are copied, so later changes by the app skip no check.
 */
export function validateConfig(config: unknown): ConfigValidation {
  const resolved: Draft = { modifier: 'alt', appPrefixes: [], libraries: {}, breakpoints: {}, redact: [] };
  if (config === undefined) {
    return { ok: true, config: resolved };
  }
  if (!isPlainObject(config)) {
    return { ok: false, option: 'config', message: 'ng-origin: invalid config: expected a plain object' };
  }

  const readers = optionReaders();
  for (const [option, value] of Object.entries(config)) {
    if (!Object.hasOwn(readers, option)) {
      return { ok: false, option, message: `ng-origin: unknown config option "${option}"` };
    }
    const key = option as keyof OptionReaders;
    const expected = value === undefined ? undefined : setOption(resolved, key, readers[key], value);
    if (expected !== undefined) {
      return { ok: false, option, message: `ng-origin: invalid config option "${option}": expected ${expected}` };
    }
  }
  return { ok: true, config: resolved };
}

/** Stores the checked value of `option` in `draft`; returns what was expected when the value is wrong. */
function setOption<K extends keyof OptionReaders>(
  draft: Draft,
  option: K,
  [expected, read]: OptionReader<NonNullable<ResolvedConfig[K]>>,
  value: unknown,
): string | undefined {
  const checked = read(value);
  if (checked === undefined) {
    return expected;
  }
  draft[option] = checked;
  return undefined;
}

function optionReaders(): OptionReaders {
  return {
    modifier: ['"alt" or "ctrl-shift"', (value) => (value === 'alt' || value === 'ctrl-shift' ? value : undefined)],
    appPrefixes: [
      'an array of non-empty strings',
      (value) => arrayOf(value, (item): item is string => typeof item === 'string' && item !== ''),
    ],
    libraries: [
      'a plain object of non-empty package names by non-empty prefix',
      (value) => {
        const libraries = recordOf(value, (item): item is string => typeof item === 'string' && item !== '');
        // An empty prefix would never match, and an empty package name would be written as `()`.
        return libraries === undefined || Object.hasOwn(libraries, '') ? undefined : libraries;
      },
    ],
    breakpoints: [
      'a plain object of widths >= 0',
      (value) =>
        recordOf(value, (item): item is number => typeof item === 'number' && Number.isFinite(item) && item >= 0),
    ],
    textKeys: ['a function', (value) => (typeof value === 'function' ? (value as TextKeysResolver) : undefined)],
    context: ['a function', (value) => (typeof value === 'function' ? (value as ContextCallback) : undefined)],
    redact: ['an array of RegExp', (value) => arrayOf(value, (item): item is RegExp => item instanceof RegExp)],
  };
}

/** A copy of `value` if it is an array whose items all pass `isItem`. Holes count as `undefined` items. */
function arrayOf<T>(value: unknown, isItem: (item: unknown) => item is T): T[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const items: unknown[] = Array.from(value);
  return items.every(isItem) ? items : undefined;
}

/** A copy of `value` if it is a plain object whose values all pass `isValue`. */
function recordOf<T>(value: unknown, isValue: (item: unknown) => item is T): Record<string, T> | undefined {
  if (!isPlainObject(value)) {
    return undefined;
  }
  const entries = Object.entries(value);
  return entries.every((entry): entry is [string, T] => isValue(entry[1])) ? Object.fromEntries(entries) : undefined;
}

/** True for object literals and objects without a prototype; false for arrays, functions and class instances. */
export function isPlainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
