import type { DebugInfo, NgFacade, TypeInfo } from '../runtime/src/ng-facade';

// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- mirrors `NgFacade.describeType`
type ComponentType = Function;

export interface FakeNg {
  readonly ng: NgFacade;
  type(name: string): ComponentType;
  instance(name: string): object;
}

/**
 * Builds an `NgFacade` from fixture attributes under `root` (open shadow roots included):
 *
 * - `data-component="Name"` marks the host of component `Name`.
 * - `data-owner="Name"` on every element (hosts included) names the component whose template holds it.
 * - `data-app="file.ts:12"` on a host makes the component an app component (it gets debug info).
 * - `data-selectors='[["ui-link"]]'` and `data-inputs='{"link":"/x"}'` on a host, as JSON.
 *
 * Each name gets one named class and one instance. `getOwningComponent(instance)` returns the owner of that
 * instance's host. Names are collected when `fakeNg` is called.
 */
export function fakeNg(root: ParentNode): FakeNg {
  const instances = new Map<string, object>();
  const hosts = new Map<object, Element>();

  const register = (name: string): object => {
    let instance = instances.get(name);
    if (instance === undefined) {
      const type = { [name]: class {} }[name];
      instance = new type();
      instances.set(name, instance);
    }
    return instance;
  };

  for (const el of elementsUnder(root)) {
    const component = el.getAttribute('data-component');
    if (component !== null) {
      const instance = register(component);
      if (hosts.has(instance)) {
        throw new Error(`fakeNg: more than one host for ${component}`);
      }
      hosts.set(instance, el);
    }
    const owner = el.getAttribute('data-owner');
    if (owner !== null) {
      register(owner);
    }
  }

  const named = (name: string | null): object | null => (name === null ? null : (instances.get(name) ?? null));
  const ownerOf = (el: Element): object | null => named(el.getAttribute('data-owner'));
  const hostOfType = (type: ComponentType): Element | undefined => {
    const instance = instances.get(type.name);
    return instance !== undefined && instance.constructor === type ? hosts.get(instance) : undefined;
  };

  const ng: NgFacade = {
    getComponent: (el) => named(el.getAttribute('data-component')),
    getOwningComponent: (target) => {
      if (target instanceof Element) {
        return ownerOf(target);
      }
      const host = hosts.get(target);
      return host === undefined ? null : ownerOf(host);
    },
    getHostElement: (instance) => hosts.get(instance) ?? null,
    getInputs: (instance) => parseJson(hosts.get(instance)?.getAttribute('data-inputs'), {}) as Record<string, unknown>,
    describeType: (type): TypeInfo => {
      const host = hostOfType(type);
      const app = host?.getAttribute('data-app');
      const selectors = parseJson(host?.getAttribute('data-selectors'), []);
      return app == null ? { selectors } : { debugInfo: debugInfo(type.name, app), selectors };
    },
  };

  const known = (name: string): object => {
    const instance = instances.get(name);
    if (instance === undefined) {
      throw new Error(`fakeNg: no component named ${name}`);
    }
    return instance;
  };

  return { ng, type: (name) => known(name).constructor, instance: known };
}

function elementsUnder(root: ParentNode): Element[] {
  const out: Element[] = [];
  const add = (el: Element): void => {
    out.push(el);
    if (el.shadowRoot) {
      collect(el.shadowRoot);
    }
  };
  const collect = (scope: ParentNode): void => Array.from(scope.querySelectorAll('*')).forEach(add);
  if (root instanceof Element) {
    add(root);
  }
  collect(root);
  return out;
}

function debugInfo(className: string, location: string): DebugInfo {
  const colon = location.lastIndexOf(':');
  return colon < 0
    ? { className, filePath: location }
    : { className, filePath: location.slice(0, colon), lineNumber: Number(location.slice(colon + 1)) };
}

function parseJson(text: string | null | undefined, fallback: unknown): unknown {
  return text == null ? fallback : JSON.parse(text);
}
