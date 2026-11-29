import type { ElementInfo } from '../element';
import { redact } from '../redact';
import { collapseWhitespace, renderValue, truncate } from './values';

/** The collected facts about a pick. Values are raw: not collapsed, cut or redacted. */
export interface BlockData {
  readonly page: {
    readonly path: string;
    readonly query: string;
    readonly pattern?: string;
    readonly component?: string;
    /** Why the router state could not be read; shown in place of the pattern. */
    readonly routeError?: string;
  };
  readonly outlets: readonly { readonly name: string; readonly component: string }[];
  readonly element: ElementInfo;
  /** Library components, innermost first, e.g. `'MatIconButton <button mat-icon-button>'`. */
  readonly inside: readonly { readonly name: string; readonly package?: string }[];
  /** Inputs of the innermost `inside` component. */
  readonly insideInputs: readonly (readonly [string, unknown])[];
  /** E.g. `'Widget (src/widget.ts:12)'`. */
  readonly declaredIn?: string;
  readonly projectedInto?: string;
  readonly renderedInOverlay: boolean;
  readonly template?: string;
  readonly find: {
    readonly keys: readonly string[] | { readonly failed: string };
    readonly classAnchor?: string;
    readonly cypress?: string;
    readonly testid?: string;
  };
  /** App component class names, `declaredIn` first. */
  readonly chain: readonly string[];
  readonly context: readonly (readonly [string, unknown])[] | { readonly failed: string };
  readonly viewport: { readonly width: number; readonly height: number; readonly breakpoint?: string };
  readonly sensitive: boolean;
}

/** Collapses whitespace, redacts, then cuts at `limit` if given. Redacting first keeps a cut from hiding a token. */
type Clean = (value: string, limit?: number) => string;

const SEPARATOR = ' · ';
const ELLIPSIS = '…';
const NOTE = 'Note: sensitive values redacted';
const TEXT_LIMIT = 80;
const ATTRIBUTE_LIMIT = 80;
const QUERY_LIMIT = 80;
const INPUT_LIMIT = 60;
const MAX_INPUTS = 6;
const MAX_KEYS = 3;
const INSIDE_LEVELS = 2;
const CHAIN_LIMIT = 6;
const CHAIN_EDGE = 3;

/**
 * Turns the facts about a pick into the plain-text origin block. Each value is redacted before it is cut, and each
 * finished line is redacted once more. Any redaction, or a sensitive pick, adds the closing note.
 */
export function formatBlock(data: BlockData, extraPatterns: readonly RegExp[]): string {
  let redacted = false;
  const clean: Clean = (value, limit) => {
    const result = redact(collapseWhitespace(value), extraPatterns);
    redacted ||= result.redacted;
    return limit === undefined ? result.text : truncate(result.text, limit);
  };

  const lines = [
    pageLine(data.page, clean),
    ...data.outlets.map((outlet) => `Outlet ${clean(outlet.name)}: ${clean(outlet.component)}`),
    elementLine(data.element, clean),
    insideLine(data.inside, data.insideInputs, clean),
    data.declaredIn === undefined ? undefined : `Declared in: ${clean(data.declaredIn)}`,
    projectionLine(data, clean),
    data.template === undefined ? undefined : `Template: ${clean(data.template)}`,
    findLine(data.find, clean),
    chainLine(data.chain, clean),
    contextLine(data.context, data.viewport, clean),
  ]
    .filter((line) => line !== undefined)
    // Line by line, so that a configured pattern with `\s` cannot reach across a line break and join two lines.
    .map((line) => {
      const result = redact(line, extraPatterns);
      redacted ||= result.redacted;
      return result.text;
    });

  const block = lines.join('\n');
  const note = redacted || data.sensitive || data.element.sensitive;
  return note ? `${block}\n${NOTE}` : block;
}

function pageLine(page: BlockData['page'], clean: Clean): string {
  const query = clean(page.query, QUERY_LIMIT);
  let line = `Page: ${clean(page.path)}`;
  if (query !== '') {
    line += `?${query}`;
  }
  if (page.pattern !== undefined) {
    line += `${SEPARATOR}route ${clean(page.pattern)}`;
  } else if (page.routeError !== undefined) {
    line += `${SEPARATOR}route ${failure(page.routeError, clean)}`;
  }
  if (page.component !== undefined) {
    line += ` → ${clean(page.component)}`;
  }
  return line;
}

function elementLine(element: ElementInfo, clean: Clean): string {
  let line = `Element: <${element.tag}>`;
  const text = element.text === undefined ? '' : clean(element.text, TEXT_LIMIT);
  if (text !== '') {
    line += ` "${text}"`;
  }
  for (const [name, value] of element.attributes) {
    line += `${SEPARATOR}${name}=${clean(value, ATTRIBUTE_LIMIT)}`;
  }
  return line;
}

function insideLine(inside: BlockData['inside'], inputs: BlockData['insideInputs'], clean: Clean): string | undefined {
  if (inside.length === 0) {
    return undefined;
  }
  const shown = inside.slice(0, INSIDE_LEVELS);
  const names = shown.map((level, i) => {
    const name = clean(level.name);
    const next = shown[i + 1];
    const packageEnds = next === undefined || next.package !== level.package;
    return level.package !== undefined && packageEnds ? `${name} (${clean(level.package)})` : name;
  });
  const more = inside.length > shown.length ? ` in ${ELLIPSIS}` : '';
  return [`Inside: ${names.join(' in ')}${more}`, ...inputItems(inputs, clean)].join(SEPARATOR);
}

function inputItems(inputs: BlockData['insideInputs'], clean: Clean): string[] {
  const items: string[] = [];
  for (const [name, value] of inputs) {
    if (items.length === MAX_INPUTS) {
      break;
    }
    const text = renderValue(value);
    if (text === undefined || value === false || isEmptyObject(value)) {
      continue;
    }
    const shown = clean(text, INPUT_LIMIT);
    if (shown !== '') {
      items.push(`${clean(name)}=${shown}`);
    }
  }
  return items;
}

/**
 * True for `[]` and `{}`. Other objects without own keys cannot be rendered anyway. False when the keys cannot be read:
 * `renderValue` skips such a value.
 */
function isEmptyObject(value: unknown): boolean {
  try {
    return typeof value === 'object' && value !== null && Object.keys(value).length === 0;
  } catch {
    return false;
  }
}

function projectionLine(data: BlockData, clean: Clean): string | undefined {
  if (data.renderedInOverlay) {
    return 'Rendered in: CDK overlay';
  }
  return data.projectedInto === undefined ? undefined : `Projected into: ${clean(data.projectedInto)}`;
}

function findLine(find: BlockData['find'], clean: Clean): string | undefined {
  const items =
    'failed' in find.keys ? [failure(find.keys.failed, clean)] : find.keys.slice(0, MAX_KEYS).map((key) => clean(key));
  if (find.classAnchor !== undefined) {
    items.push(`.${clean(find.classAnchor)}`);
  }
  if (find.cypress !== undefined) {
    items.push(`data-cypress=${clean(find.cypress)}`);
  }
  if (find.testid !== undefined) {
    items.push(`data-testid=${clean(find.testid)}`);
  }
  return items.length === 0 ? undefined : `Find: ${items.join(SEPARATOR)}`;
}

function chainLine(chain: readonly string[], clean: Clean): string | undefined {
  if (chain.length < 2) {
    return undefined;
  }
  const shown =
    chain.length > CHAIN_LIMIT ? [...chain.slice(0, CHAIN_EDGE), ELLIPSIS, ...chain.slice(-CHAIN_EDGE)] : chain;
  return `Chain: ${shown.map((name) => clean(name)).join(' > ')}`;
}

function contextLine(context: BlockData['context'], viewport: BlockData['viewport'], clean: Clean): string {
  const items = 'failed' in context ? [failure(context.failed, clean)] : contextPairs(context, clean);
  const breakpoint = viewport.breakpoint === undefined ? '' : ` (${clean(viewport.breakpoint)})`;
  items.push(`viewport=${viewport.width}×${viewport.height}${breakpoint}`);
  return `Context: ${items.join(SEPARATOR)}`;
}

function contextPairs(pairs: readonly (readonly [string, unknown])[], clean: Clean): string[] {
  const items: string[] = [];
  for (const [key, value] of pairs) {
    const text = renderValue(value);
    if (text !== undefined) {
      items.push(`${clean(key)}=${clean(text)}`);
    }
  }
  return items;
}

function failure(message: string, clean: Clean): string {
  return `(failed: ${clean(message)})`;
}
