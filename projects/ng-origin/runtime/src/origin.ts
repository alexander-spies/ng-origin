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
  /** Raw `data-ng-source-location` of the element or its nearest same-owner ancestor carrying it. */
  readonly sourceLocation?: string;
}

/** Guards every walk against cycles in a broken component tree. */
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

/** Resolves the components around `el`. `pageType` is the routed page component's class, if any. */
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

  const { inside, declaredIn } = walkOwners(el, context);
  const anchorScope = [el];
  if (declaredIn !== undefined) {
    anchorScope.push(...ancestorsInView(el, declaredIn.instance, declaredIn.host, ng));
  }
  const sourceLocation = findSourceLocation(el, ng);

  return {
    inside,
    ...(declaredIn === undefined ? {} : { declaredIn }),
    ...projection(el, inside, declaredIn, context),
    chain: appChain(declaredIn, pageType, context),
    anchorScope,
    ...(sourceLocation === undefined ? {} : { sourceLocation }),
  };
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

/** App components from `declaredIn` upwards, library levels skipped, stopping after the page component. */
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
    const owner = ownerOfHost(current, context.ng);
    current = owner === null ? undefined : context.info(owner);
  }
  return chain;
}

/** The first component host above the element, `Inside` hosts skipped, unless it is `declaredIn`. */
function projection(
  el: Element,
  inside: readonly ComponentInfo[],
  declaredIn: ComponentInfo | undefined,
  context: Context,
): { projectedInto?: ComponentInfo | 'cdk-overlay' } {
  if (el.closest('.cdk-overlay-container') !== null) {
    return { projectedInto: 'cdk-overlay' };
  }

  const insideHosts = inside.map((info) => info.host);
  let node = parentOf(el);
  for (let depth = 0; node !== null && depth < MAX_DEPTH; depth++) {
    if (!insideHosts.includes(node)) {
      const component = context.ng.getComponent(node);
      if (component !== null) {
        return component === declaredIn?.instance ? {} : { projectedInto: context.info(component) };
      }
    }
    node = parentOf(node);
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
  const ownerHost = owner === null ? null : ng.getHostElement(owner);
  for (const ancestor of ancestorsInView(el, owner, ownerHost, ng)) {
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
function ancestorsInView(el: Element, owner: object | null, stop: Element | null, ng: NgFacade): Element[] {
  const found: Element[] = [];
  let node = parentOf(el);
  for (let depth = 0; node !== null && node !== stop && depth < MAX_DEPTH; depth++) {
    if (ng.getOwningComponent(node) === owner) {
      found.push(node);
    }
    node = parentOf(node);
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
