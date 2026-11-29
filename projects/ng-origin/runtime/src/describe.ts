import { activeBreakpoint } from './breakpoint';
import { isPlainObject, type ResolvedConfig } from './config';
import { readElement } from './element';
import { type BlockData, formatBlock } from './format/block';
import type { DebugInfo, NgFacade } from './ng-facade';
import { type ComponentInfo, type OriginInfo, resolveOrigin } from './origin';
import type { RouteInfo } from './route';
import { formatSelector, matchSelector, packageFor, type SelectorMatch } from './selector';
import { formatSourceLocation } from './source-location';

/** What a description is built from. The Angular integration supplies the real values; tests supply fakes. */
export interface DescribeDeps {
  /** Angular's dev-mode debugging API; undefined when it is not available (degraded block). */
  readonly ng: NgFacade | undefined;
  readonly config: ResolvedConfig;
  readonly route: () => RouteInfo;
  /** Runs app callbacks in the injection context. */
  readonly inContext: <T>(fn: () => T) => T;
  readonly viewport: () => { readonly width: number; readonly height: number };
}

export interface Description {
  /** The origin block. */
  readonly text: string;
  /** Class name of the `Declared in` component. */
  readonly declaredInName?: string;
  /** The innermost `Inside` selector without angle brackets, else the element's tag. */
  readonly labelName: string;
}

type Libraries = ResolvedConfig['libraries'];
type CallbackResult<T> = T | { readonly failed: string };

const MAX_KEYS = 3;

/** Collects everything known about `el` and formats the origin block. Runs the app callbacks through `inContext`. */
export function buildDescription(el: Element, deps: DescribeDeps): Description {
  const { ng, config } = deps;
  const route = deps.route();
  const element = readElement(el);
  const origin = ng === undefined ? undefined : resolveOrigin(el, ng, route.pageType);
  const innermost = origin?.inside[0];
  const projectedInto = origin?.projectedInto;
  const viewport = deps.viewport();

  const data: BlockData = {
    page: {
      path: route.path,
      query: route.query,
      pattern: route.pattern,
      component: typeName(route.pageType, ng),
      routeError: route.routeError,
    },
    outlets: route.outlets.flatMap((outlet) => {
      const component = typeName(outlet.type, ng);
      return component === undefined ? [] : [{ name: outlet.name, component }];
    }),
    element,
    inside: (origin?.inside ?? []).map((info) => {
      const match = selectorOf(info);
      return { name: libraryName(info, match), package: match && packageFor(match, config.libraries) };
    }),
    insideInputs: ng === undefined || innermost === undefined ? [] : Object.entries(ng.getInputs(innermost.instance)),
    declaredIn: origin?.declaredIn && componentName(origin.declaredIn, config.libraries),
    projectedInto:
      projectedInto === undefined || projectedInto === 'cdk-overlay'
        ? undefined
        : componentName(projectedInto, config.libraries),
    renderedInOverlay: projectedInto === 'cdk-overlay',
    template: origin?.sourceLocation === undefined ? undefined : formatSourceLocation(origin.sourceLocation),
    find: {
      keys: textKeys(el, element.text, deps),
      ...anchors(origin?.anchorScope ?? [el], config.appPrefixes),
    },
    chain: (origin?.chain ?? []).map((info) => info.typeInfo.debugInfo?.className ?? runtimeName(info.type)),
    context: contextPairs(deps),
    viewport: {
      width: viewport.width,
      height: viewport.height,
      breakpoint: activeBreakpoint(viewport.width, config.breakpoints),
    },
    sensitive: element.sensitive,
  };

  const declaredInName = origin?.declaredIn?.typeInfo.debugInfo?.className;
  return {
    text: formatBlock(data, config.redact),
    labelName: labelName(el, origin),
    ...(declaredInName === undefined ? {} : { declaredInName }),
  };
}

/** The hover label `<name> in <Declared in name>`, or `<name>` alone. Never calls app callbacks. */
export function hoverLabel(el: Element, deps: Pick<DescribeDeps, 'ng' | 'config'>): string {
  const origin = deps.ng === undefined ? undefined : resolveOrigin(el, deps.ng, undefined);
  const name = labelName(el, origin);
  const declaredIn = origin?.declaredIn?.typeInfo.debugInfo?.className;
  return declaredIn === undefined ? name : `${name} in ${declaredIn}`;
}

function labelName(el: Element, origin: OriginInfo | undefined): string {
  const match = origin?.inside[0] && selectorOf(origin.inside[0]);
  return match === undefined ? el.localName : formatSelector(match).slice(1, -1);
}

/** The selector alternative matching the component's host; undefined without a host. */
function selectorOf(info: ComponentInfo): SelectorMatch | undefined {
  return info.host === null ? undefined : matchSelector(info.typeInfo.selectors, info.host);
}

/** `ClassName (file:line)` for app components; `Type <selector> (package)` for library components. */
function componentName(info: ComponentInfo, libraries: Libraries): string {
  const debugInfo = info.typeInfo.debugInfo;
  if (debugInfo !== undefined) {
    return appName(debugInfo);
  }
  const match = selectorOf(info);
  const pkg = match && packageFor(match, libraries);
  const name = libraryName(info, match);
  return pkg === undefined ? name : `${name} (${pkg})`;
}

function libraryName(info: ComponentInfo, match: SelectorMatch | undefined): string {
  const name = runtimeName(info.type);
  return match === undefined ? name : `${name} ${formatSelector(match)}`;
}

/**
 * The runtime class name, without the single leading underscore that bundlers add to classes with static fields
 * (esbuild: `var MatButton = class _MatButton { static ɵfac … }`). Used for every component written without source
 * information.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- a component type is `instance.constructor`
function runtimeName(type: Function): string {
  const name = type.name;
  return /^_[A-Z]/.test(name) ? name.slice(1) : name;
}

/** Uses the class name from the source information, which survives name mangling. */
function appName(debugInfo: DebugInfo): string {
  const { className, filePath, lineNumber } = debugInfo;
  if (!filePath) {
    return className;
  }
  return lineNumber === undefined ? `${className} (${filePath})` : `${className} (${filePath}:${lineNumber})`;
}

/** Names a page or outlet component type, which comes without a host: app components with their source. */
function typeName(type: unknown, ng: NgFacade | undefined): string | undefined {
  if (typeof type !== 'function') {
    return undefined;
  }
  const debugInfo = ng?.describeType(type).debugInfo;
  return debugInfo === undefined ? runtimeName(type) : appName(debugInfo);
}

/** Class and test-id anchors, each from the first element of the scope that has one. */
function anchors(scope: readonly Element[], appPrefixes: readonly string[]): Omit<BlockData['find'], 'keys'> {
  return {
    classAnchor: firstDefined(scope, (node) => longestAppClass(node, appPrefixes)),
    cypress: firstDefined(scope, (node) => node.getAttribute('data-cypress') ?? undefined),
    testid: firstDefined(scope, (node) => node.getAttribute('data-testid') ?? undefined),
  };
}

function firstDefined(scope: readonly Element[], read: (node: Element) => string | undefined): string | undefined {
  for (const node of scope) {
    const value = read(node);
    if (value !== undefined) {
      return value;
    }
  }
  return undefined;
}

/** Reads `classList`, which unlike `className` is a plain string list on SVG elements too. */
function longestAppClass(node: Element, appPrefixes: readonly string[]): string | undefined {
  let longest: string | undefined;
  for (const name of Array.from(node.classList)) {
    const isApp = appPrefixes.some((prefix) => prefix !== '' && name.startsWith(prefix));
    if (isApp && (longest === undefined || name.length > longest.length)) {
      longest = name;
    }
  }
  return longest;
}

function textKeys(el: Element, text: string | undefined, deps: DescribeDeps): CallbackResult<readonly string[]> {
  const resolve = deps.config.textKeys;
  if (resolve === undefined || text === undefined) {
    return [];
  }
  return guard('textKeys', () => {
    const keys: unknown = deps.inContext(() => resolve(text, el));
    if (!Array.isArray(keys)) {
      throw new Error(`textKeys must return an array of strings, got ${describeKind(keys)}`);
    }
    // `findIndex` also visits the holes of a sparse array, which `every` would skip.
    const other = keys.findIndex((key) => typeof key !== 'string');
    if (other >= 0) {
      throw new Error(`textKeys must return an array of strings, got Array containing ${describeKind(keys[other])}`);
    }
    return (keys as string[]).slice(0, MAX_KEYS);
  });
}

function contextPairs(deps: DescribeDeps): CallbackResult<readonly (readonly [string, unknown])[]> {
  const context = deps.config.context;
  if (context === undefined) {
    return [];
  }
  return guard('context', () => {
    const value: unknown = deps.inContext(() => context());
    if (!isPlainObject(value)) {
      throw new Error(`context must return a plain object, got ${describeKind(value)}`);
    }
    return Object.entries(value);
  });
}

/** Runs an app callback step; a failure becomes `{ failed }` for the block and is logged with its stack. */
function guard<T>(name: 'context' | 'textKeys', run: () => T): CallbackResult<T> {
  try {
    return run();
  } catch (error) {
    console.error(`ng-origin: ${name} callback failed`, error);
    return { failed: messageOf(error) };
  }
}

/** The message of a thrown value, for a `(failed: …)` item; the error's name when it has no message. Never throws. */
export function messageOf(error: unknown): string {
  try {
    if (!(error instanceof Error)) {
      return String(error);
    }
    return String(error.message) || String(error.name) || 'unknown error';
  } catch {
    return 'unknown error';
  }
}

/**
 * What a callback returned, for its error message: `null`, a `typeof` name such as `string` or `undefined`, `Array`,
 * or the class name of an object such as `Map`, `Promise` or an app class. Never throws.
 */
function describeKind(value: unknown): string {
  if (value === null) {
    return 'null';
  }
  if (typeof value !== 'object') {
    return typeof value;
  }
  try {
    if (Array.isArray(value)) {
      return 'Array';
    }
    const proto = Object.getPrototypeOf(value) as { readonly constructor?: { readonly name?: unknown } } | null;
    const name = proto?.constructor?.name;
    return typeof name === 'string' && name !== '' ? name : 'object';
  } catch {
    return 'object';
  }
}
