import { collapseWhitespace } from './format/values';

/** Raw facts about a picked element. Values are neither truncated nor redacted. */
export interface ElementInfo {
  readonly tag: string;
  readonly text?: string;
  readonly attributes: readonly (readonly [name: string, value: string])[];
  readonly sensitive: boolean;
}

function allowedAttributes(): string[] {
  return 'id role type name aria-label title href data-cypress data-testid'.split(' ');
}

/** Reads tag, text, allowlisted attributes and the sensitivity flag. Never reads form values. */
export function readElement(el: Element): ElementInfo {
  const attributes: [string, string][] = [];
  for (const name of allowedAttributes()) {
    const value = el.getAttribute(name);
    if (value !== null) {
      attributes.push([name, value]);
    }
  }
  const text = textAllowed(el) ? readText(el) : undefined;
  return {
    tag: el.localName,
    ...(text === undefined ? {} : { text }),
    attributes,
    sensitive: isSensitive(el),
  };
}

function textAllowed(el: Element): boolean {
  const tag = el.localName;
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return false;
  }
  const editable = el.getAttribute('contenteditable');
  return editable === null || editable.trim().toLowerCase() === 'false';
}

function readText(el: Element): string | undefined {
  let own = '';
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3) {
      own += node.nodeValue ?? '';
    }
  }
  const text = collapseWhitespace(own) || collapseWhitespace(el.textContent ?? '');
  return text === '' ? undefined : text;
}

function isSensitive(el: Element): boolean {
  if ((el.getAttribute('type') ?? '').trim().toLowerCase() === 'password') {
    return true;
  }
  const tokens = (el.getAttribute('autocomplete') ?? '').toLowerCase().split(/\s+/);
  return tokens.some(
    (t) => t === 'current-password' || t === 'new-password' || t === 'one-time-code' || t.startsWith('cc-'),
  );
}
