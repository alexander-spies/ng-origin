/** Minimal view of an activated route; `toRouteNode` adapts Angular's `ActivatedRouteSnapshot` into it. */
export interface RouteNode {
  readonly outlet: string;
  readonly routeConfig?: { readonly path?: string } | null;
  readonly component?: unknown;
  readonly children: readonly RouteNode[];
}

export interface RouteInfo {
  /** URL up to the first '?'. */
  readonly path: string;
  /** Raw text after the first '?' (may include '#fragment'); '' if none. */
  readonly query: string;
  /** Joined route config paths of the primary chain; undefined without a router. */
  readonly pattern?: string;
  readonly pageType?: unknown;
  readonly outlets: readonly { readonly name: string; readonly type: unknown }[];
  /** Why the router state could not be read. Path and query then come from `location`. */
  readonly routeError?: string;
}

const PRIMARY = 'primary';

function primaryChild(node: RouteNode): RouteNode | undefined {
  return node.children.find((child) => child.outlet === PRIMARY);
}

/** Deepest component along `start` and its primary children. */
function deepestComponent(start: RouteNode): unknown {
  let found: unknown;
  for (let node: RouteNode | undefined = start; node; node = primaryChild(node)) {
    if (node.component !== undefined && node.component !== null) {
      found = node.component;
    }
  }
  return found;
}

function collectNamedOutlets(node: RouteNode, out: { name: string; type: unknown }[]): void {
  for (const child of node.children) {
    if (child.outlet !== PRIMARY) {
      const type = deepestComponent(child);
      if (type !== undefined) {
        out.push({ name: child.outlet, type });
      }
    }
    collectNamedOutlets(child, out);
  }
}

export function readRoute(url: string, root: RouteNode | undefined): RouteInfo {
  const questionMark = url.indexOf('?');
  const path = questionMark < 0 ? url : url.slice(0, questionMark);
  const query = questionMark < 0 ? '' : url.slice(questionMark + 1);

  if (!root) {
    return { path, query, pattern: undefined, pageType: undefined, outlets: [] };
  }

  const segments: string[] = [];
  let pageType: unknown;
  for (let node = primaryChild(root); node; node = primaryChild(node)) {
    const routePath = node.routeConfig?.path;
    if (routePath) {
      segments.push(routePath);
    }
    if (node.component !== undefined && node.component !== null) {
      pageType = node.component;
    }
  }

  const outlets: { name: string; type: unknown }[] = [];
  collectNamedOutlets(root, outlets);

  return { path, query, pattern: segments.length > 0 ? segments.join('/') : '/', pageType, outlets };
}
