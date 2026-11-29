import { isSignal } from '@angular/core';

/** Source information Angular attaches to app component classes in dev mode. */
export interface DebugInfo {
  readonly className: string;
  readonly filePath?: string;
  readonly lineNumber?: number;
}

/** What the runtime reads from a component type. */
export interface TypeInfo {
  /** Present for app components only. */
  readonly debugInfo?: DebugInfo;
  /** The parsed selector list (`ɵcmp.selectors`), not validated. */
  readonly selectors: unknown;
}

/**
 * Narrow view of Angular's dev-mode debugging API. The real implementation reads `window.ng` and `type.ɵcmp`;
 * unit tests use a fake.
 */
export interface NgFacade {
  /** The component instance whose host is `el`, else null. */
  getComponent(el: Element): object | null;
  /** The component whose template declares `target` (an element, or a component instance via its host). */
  getOwningComponent(target: Element | object): object | null;
  getHostElement(instance: object): Element | null;
  /** Binding name → current value, with signals unwrapped. */
  getInputs(instance: object): Readonly<Record<string, unknown>>;
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- a component type is `instance.constructor`
  describeType(type: Function): TypeInfo;
}

interface NgGlobal {
  getComponent(el: Element): unknown;
  getOwningComponent(target: Element | object): unknown;
  getHostElement(instance: object): unknown;
  getDirectiveMetadata(instance: object): unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asObject(value: unknown): object | null {
  return typeof value === 'object' && value !== null ? value : null;
}

/**
 * Builds the facade over Angular's dev-mode `window.ng`, or returns undefined when it is not published (production
 * builds, non-Angular pages). No method throws. Angular's debug API throws for objects it cannot find in the app; the
 * method then returns what it returns for an unmanaged node, and its first failure is logged with `console.warn`.
 */
export function createNgFacade(win: Window): NgFacade | undefined {
  const candidate = (win as unknown as { ng?: unknown }).ng;
  if (
    !isRecord(candidate) ||
    typeof candidate['getComponent'] !== 'function' ||
    typeof candidate['getOwningComponent'] !== 'function' ||
    typeof candidate['getHostElement'] !== 'function' ||
    typeof candidate['getDirectiveMetadata'] !== 'function'
  ) {
    return undefined;
  }
  const ng = candidate as unknown as NgGlobal;
  // What failed already: each part warns on its first failure only, as a pick calls the same methods many times.
  const warned = new Set<string>();
  const warnOnce = (part: string, error: unknown): void => {
    if (!warned.has(part)) {
      warned.add(part);
      console.warn(`ng-origin: ${part} failed; component data may be missing`, error);
    }
  };

  return {
    getComponent(el) {
      try {
        return asObject(ng.getComponent(el));
      } catch (error) {
        warnOnce('window.ng.getComponent', error);
        return null;
      }
    },
    getOwningComponent(target) {
      try {
        return asObject(ng.getOwningComponent(target));
      } catch (error) {
        warnOnce('window.ng.getOwningComponent', error);
        return null;
      }
    },
    getHostElement(instance) {
      try {
        const host = ng.getHostElement(instance);
        return host instanceof Element ? host : null;
      } catch (error) {
        warnOnce('window.ng.getHostElement', error);
        return null;
      }
    },
    getInputs(instance) {
      const result: Record<string, unknown> = {};
      let inputs: unknown;
      try {
        const metadata = ng.getDirectiveMetadata(instance);
        inputs = isRecord(metadata) ? metadata['inputs'] : undefined;
      } catch (error) {
        warnOnce('window.ng.getDirectiveMetadata', error);
        return result;
      }
      if (!isRecord(inputs)) return result;
      for (const binding of Object.keys(inputs)) {
        try {
          const property = inputs[binding];
          if (typeof property !== 'string') continue;
          const value = (instance as Record<string, unknown>)[property];
          result[binding] = isSignal(value) ? value() : value;
        } catch {
          // Expected, so not logged: an input getter or signal may throw, for example a required input that is not set
          // yet (NG0950). That input is skipped.
        }
      }
      return result;
    },
    // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- a component type is `instance.constructor`
    describeType(type: Function): TypeInfo {
      try {
        const cmp = (type as unknown as { ɵcmp?: unknown }).ɵcmp;
        if (!isRecord(cmp)) return { selectors: undefined };
        const selectors = cmp['selectors'];
        const info = cmp['debugInfo'];
        if (!isRecord(info) || typeof info['className'] !== 'string' || info['className'] === '') {
          return { selectors };
        }
        const filePath = info['filePath'];
        const lineNumber = info['lineNumber'];
        return {
          selectors,
          debugInfo: {
            className: info['className'],
            ...(typeof filePath === 'string' ? { filePath } : {}),
            ...(typeof lineNumber === 'number' && Number.isFinite(lineNumber) ? { lineNumber } : {}),
          },
        };
      } catch (error) {
        // `ɵcmp` may be a getter that throws, for example a JIT component that cannot be compiled.
        warnOnce('reading ɵcmp', error);
        return { selectors: undefined };
      }
    },
  };
}
