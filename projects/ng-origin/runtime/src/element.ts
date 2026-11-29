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
    if (value !== null && collapseWhitespace(value) !== '') {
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

function isEditableRoot(el: Element): boolean {
  const editable = el.getAttribute('contenteditable');
  return editable !== null && editable.trim().toLowerCase() !== 'false';
}

function isControl(el: Element): boolean {
  const tag = el.localName;
  return tag === 'input' || tag === 'textarea' || tag === 'select' || isEditableRoot(el);
}

function textAllowed(el: Element): boolean {
  if (el.closest('select') !== null) {
    return false;
  }
  for (let node: Element | null = el; node !== null; node = node.parentElement) {
    if (isControl(node)) {
      return false;
    }
  }
  return true;
}

function collectText(el: Element): string {
  let text = '';
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3) {
      text += node.nodeValue ?? '';
    } else if (node.nodeType === 1 && !isControl(node as Element)) {
      text += collectText(node as Element);
    }
  }
  return text;
}

function readText(el: Element): string | undefined {
  let own = '';
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3) {
      own += node.nodeValue ?? '';
    }
  }
  const text = collapseWhitespace(own) || collapseWhitespace(collectText(el));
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
