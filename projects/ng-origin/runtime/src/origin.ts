import type { NgFacade, TypeInfo } from './ng-facade';

export interface ComponentInfo {
  readonly instance: object;
  /** `instance.constructor`. */
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- the type of `instance.constructor`
  readonly type: Function;
  readonly host: Element | null;
  readonly typeInfo: TypeInfo;
}

/** Where a picked element comes from. Values are raw: neither truncated, redacted nor formatted. */
export interface OriginInfo {
  /** Library components the element sits in (or is the host of), innermost first, all levels. */
  readonly inside: readonly ComponentInfo[];
  /** The first app component up the owner chain. */
  readonly declaredIn?: ComponentInfo;
  readonly projectedInto?: ComponentInfo | 'cdk-overlay';
  /** App components from `declaredIn` up to the page component, or up to the root without one. */
  readonly chain: readonly ComponentInfo[];
  /** The element, then its ancestors in the view of `declaredIn`, nearest first. */
  readonly anchorScope: readonly Element[];
  /** Raw `data-ng-source-location` of the origin element or its nearest same-owner ancestor carrying it. */
  readonly sourceLocation?: string;
}

/** Guards the owner walks against cycles in a broken component tree. DOM walks need no limit. */
const MAX_DEPTH = 50;

const SOURCE_LOCATION = 'data-ng-source-location';

interface Context {
  readonly ng: NgFacade;
  info(instance: object): ComponentInfo;
}

/** App components carry dev-mode debug info; library components do not. */
export function isAppComponent(info: ComponentInfo): boolean {
  return info.typeInfo.debugInfo !== undefined;
}

/**
 * Resolves the components around `el`. `pageType` is the routed page component's class, if any.
 *
 * Nodes Angular did not render from a template (an icon's inline SVG, `[innerHTML]` markup, inserted nodes) have no
 * owner. Everything but the anchor scope is then resolved from the nearest Angular-rendered ancestor.
 */
export function resolveOrigin(el: Element, ng: NgFacade, pageType: unknown): OriginInfo {
  const infos = new Map<object, ComponentInfo>();
  const context: Context = {
    ng,
    info(instance) {
      let info = infos.get(instance);
      if (info === undefined) {
        const type = instance.constructor;
        info = { instance, type, host: ng.getHostElement(instance), typeInfo: ng.describeType(type) };
        infos.set(instance, info);
      }
      return info;
    },
  };

  const originEl = originElement(el, ng);
  const { inside, declaredIn } = originEl === null ? { inside: [] } : walkOwners(originEl, context);
  const anchorScope = [el];
  if (declaredIn !== undefined) {
    anchorScope.push(...ancestorsInView(el, declaredIn.instance, declaredIn.host, ng));
  }
  const sourceLocation = originEl === null ? undefined : findSourceLocation(originEl, ng);

  return {
    inside,
    ...(declaredIn === undefined ? {} : { declaredIn }),
    ...projection(el, originEl, inside, declaredIn, context),
    chain: appChain(declaredIn, pageType, context),
    anchorScope,
    ...(sourceLocation === undefined ? {} : { sourceLocation }),
  };
}

/** `el` or its nearest ancestor that is a component host or has an owner; null if there is none. */
function originElement(el: Element, ng: NgFacade): Element | null {
  for (let node: Element | null = el; node !== null; node = parentOf(node)) {
    if (ng.getComponent(node) !== null || ng.getOwningComponent(node) !== null) {
      return node;
    }
  }
  return null;
}

/** Collects library levels from the element upwards until the first app owner. */
function walkOwners(el: Element, context: Context): { inside: ComponentInfo[]; declaredIn?: ComponentInfo } {
  const inside: ComponentInfo[] = [];
  const hosted = context.ng.getComponent(el);
  const hostedInfo = hosted === null ? undefined : context.info(hosted);
  if (hostedInfo !== undefined && !isAppComponent(hostedInfo)) {
    inside.push(hostedInfo);
  }

  let owner = context.ng.getOwningComponent(el);
  for (let depth = 0; owner !== null && depth < MAX_DEPTH; depth++) {
    const info = context.info(owner);
    if (isAppComponent(info)) {
      return { inside, declaredIn: info };
    }
    inside.push(info);
    owner = ownerOfHost(info, context.ng);
  }
  return { inside };
}

/**
 * App components from `declaredIn` upwards, library levels skipped, stopping after the page component. Crosses hosts
 * that no template declares, such as routed components, so that the chain reaches the root component.
 */
function appChain(declaredIn: ComponentInfo | undefined, pageType: unknown, context: Context): ComponentInfo[] {
  const chain: ComponentInfo[] = [];
  let current = declaredIn;
  for (let depth = 0; current !== undefined && depth < MAX_DEPTH; depth++) {
    if (isAppComponent(current)) {
      chain.push(current);
    }
    if (current.type === pageType) {
      break;
    }
    const parent = parentComponent(current, context.ng);
    current = parent === null ? undefined : context.info(parent);
  }
  return chain;
}

/**
 * The component above `info` in the component tree: the owner of its host. A host that no template declares (a routed
 * component, or one created through a `ViewContainerRef`) has no owner. It then belongs to the component around its
 * DOM position: the component hosted by, or else owning, its nearest ancestor that is a host or has an owner.
 */
function parentComponent(info: ComponentInfo, ng: NgFacade): object | null {
  const owner = ownerOfHost(info, ng);
  if (owner !== null || info.host === null) {
    return owner;
  }
  const parent = parentOf(info.host);
  const around = parent === null ? null : originElement(parent, ng);
  return around === null ? null : (ng.getComponent(around) ?? ng.getOwningComponent(around));
}

/**
 * `'cdk-overlay'` when `el` is in the CDK overlay container. Otherwise the first component host above the origin
 * element, `Inside` hosts skipped, unless it is `declaredIn`. Nothing without `declaredIn`.
 */
function projection(
  el: Element,
  originEl: Element | null,
  inside: readonly ComponentInfo[],
  declaredIn: ComponentInfo | undefined,
  context: Context,
): { projectedInto?: ComponentInfo | 'cdk-overlay' } {
  if (el.closest('.cdk-overlay-container') !== null) {
    return { projectedInto: 'cdk-overlay' };
  }
  if (originEl === null || declaredIn === undefined) {
    return {};
  }

  const insideHosts = inside.map((info) => info.host);
  for (let node = parentOf(originEl); node !== null; node = parentOf(node)) {
    if (!insideHosts.includes(node)) {
      const component = context.ng.getComponent(node);
      if (component !== null) {
        return component === declaredIn.instance ? {} : { projectedInto: context.info(component) };
      }
    }
  }
  return {};
}

/** The element's own source location, else that of its nearest ancestor in the same view carrying one. */
function findSourceLocation(el: Element, ng: NgFacade): string | undefined {
  const own = el.getAttribute(SOURCE_LOCATION);
  if (own !== null) {
    return own;
  }

  const owner = ng.getOwningComponent(el);
  if (owner === null) {
    return undefined;
  }
  for (const ancestor of ancestorsInView(el, owner, ng.getHostElement(owner), ng)) {
    const location = ancestor.getAttribute(SOURCE_LOCATION);
    if (location !== null) {
      return location;
    }
  }
  return undefined;
}

/**
 * Ancestors of `el`, nearest first, whose owner is `owner`, up to but excluding `stop`. Ancestors owned by other
 * components are skipped, not stopping points.
 */
function ancestorsInView(el: Element, owner: object, stop: Element | null, ng: NgFacade): Element[] {
  const found: Element[] = [];
  for (let node = parentOf(el); node !== null && node !== stop; node = parentOf(node)) {
    if (ng.getOwningComponent(node) === owner) {
      found.push(node);
    }
  }
  return found;
}

function ownerOfHost(info: ComponentInfo, ng: NgFacade): object | null {
  return info.host === null ? null : ng.getOwningComponent(info.host);
}

/** The parent element, crossing an open shadow root to its host. */
function parentOf(node: Element): Element | null {
  const parent = node.parentNode;
  return node.parentElement ?? (parent instanceof ShadowRoot ? parent.host : null);
}
