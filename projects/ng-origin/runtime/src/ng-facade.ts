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
