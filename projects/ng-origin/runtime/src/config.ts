/** Modifier key combination that, held during a click, picks an element. */
export type NgOriginModifier = 'alt' | 'ctrl-shift';

/** Maps a visible text to the translation keys that produced it. */
export type TextKeysResolver = (text: string, element: Element) => readonly string[];

/** Returns extra app context (for example route or user role) to include in the block. */
export type ContextCallback = () => Readonly<Record<string, unknown>>;

/** Options accepted by ng-origin. */
export interface NgOriginConfig {
  /** Modifier key combination for the pick gesture. */
  readonly modifier?: NgOriginModifier;
  /** Selector prefixes that mark a component as part of the app. */
  readonly appPrefixes?: readonly string[];
  /** Maps a selector prefix to the name of the library package it belongs to. */
  readonly libraries?: Readonly<Record<string, string>>;
  /** Named breakpoints, mapping a name to its minimum width in pixels. */
  readonly breakpoints?: Readonly<Record<string, number>>;
  /** Resolves translation keys for a visible text. */
  readonly textKeys?: TextKeysResolver;
  /** Supplies extra context values for the block. */
  readonly context?: ContextCallback;
  /** Patterns whose matches are replaced by a redaction marker. */
  readonly redact?: readonly RegExp[];
}

/** Configuration after defaults have been applied. */
export interface ResolvedConfig {
  /** Modifier key combination for the pick gesture. */
  readonly modifier: NgOriginModifier;
  /** Selector prefixes that mark a component as part of the app. */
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
