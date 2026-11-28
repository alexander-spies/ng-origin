export interface SelectorMatch {
  readonly tag: string;
  readonly attributes: readonly string[];
}

/**
 * Picks the alternative of a component's parsed selector list (`ɵcmp.selectors`) that matches `host`.
 * Never throws: malformed input or no match yields the bare tag without attributes.
 */
export function matchSelector(selectors: unknown, host: Element): SelectorMatch {
  const tag = host.localName;
  const fallback: SelectorMatch = { tag, attributes: [] };
  if (!Array.isArray(selectors)) {
    return fallback;
  }

  for (const alternative of selectors as unknown[]) {
    if (!Array.isArray(alternative) || typeof alternative[0] !== 'string') {
      continue;
    }

    const altTag = alternative[0];
    if (altTag !== '' && altTag !== tag) {
      continue;
    }

    const names: string[] = [];
    for (let i = 1; i < alternative.length && typeof alternative[i] === 'string'; i += 2) {
      names.push(alternative[i] as string);
    }

    if (names.every((name) => host.hasAttribute(name))) {
      return { tag, attributes: names };
    }
  }

  return fallback;
}

/** Renders a match as an opening tag, e.g. `<button mat-flat-button>`. */
export function formatSelector(match: SelectorMatch): string {
  return `<${[match.tag, ...match.attributes].join(' ')}>`;
}

/** Resolves the npm package of a library component from the tag or attribute prefix; longest prefix wins. */
export function packageFor(match: SelectorMatch, libraries: Readonly<Record<string, string>>): string | undefined {
  const map: Record<string, string> = { 'mat-': '@angular/material', 'cdk-': '@angular/cdk', ...libraries };
  const names = [match.tag, ...match.attributes];

  let bestKey: string | undefined;
  for (const key of Object.keys(map)) {
    if (
      key !== '' &&
      names.some((name) => name.startsWith(key)) &&
      (bestKey === undefined || key.length > bestKey.length)
    ) {
      bestKey = key;
    }
  }

  return bestKey === undefined ? undefined : map[bestKey];
}
