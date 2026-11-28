import { DestroyRef, type EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import { Router, ROUTES } from '@angular/router';
import { validateConfig } from './config';
import { buildDescription, type DescribeDeps } from './describe';
import { createNgFacade, type NgFacade } from './ng-facade';
import { readRoute, type RouteInfo } from './route';
import { toRouteNode } from './router-adapter';

/** `window.ngOrigin`, for tests and scripts. */
export interface NgOriginGlobal {
  /** The last copied block, or null before the first pick. */
  readonly last: string | null;
  /** The block for `element`, without copying it and without changing `last`. Throws a TypeError for non-elements. */
  describe(element: Element): string;
}

/**
 * Checks the config and defines `window.ngOrigin`. On a bad config it logs one error and does not start. App callbacks
 * run in the injection context of `injector`, the environment injector the provider was registered in.
 *
 * @internal
 */
export function start(config: unknown, injector: EnvironmentInjector): void {
  const checked = validateConfig(config);
  if (!checked.ok) {
    console.error(checked.message);
    return;
  }
  if (Object.hasOwn(window, 'ngOrigin')) {
    console.warn('ng-origin: already started, keeping the first instance');
    return;
  }

  // `last` changes only when a pick copies a block.
  const state: { last: string | null } = { last: null };
  const deps: Omit<DescribeDeps, 'ng'> = {
    config: checked.config,
    route: routeReader(injector),
    inContext: (fn) => runInInjectionContext(injector, fn),
    viewport: () => ({ width: window.innerWidth, height: window.innerHeight }),
  };
  let ng: NgFacade | undefined;
  const describe = (element: Element): string => {
    // Angular may publish `window.ng` after start; once found, it is kept.
    ng ??= createNgFacade(window);
    return buildDescription(element, { ...deps, ng }).text;
  };

  const ngOrigin: NgOriginGlobal = {
    get last() {
      return state.last;
    },
    describe(element) {
      if (!(element instanceof Element)) {
        throw new TypeError('ngOrigin.describe expects an Element');
      }
      return describe(element);
    },
  };
  Object.defineProperty(window, 'ngOrigin', { configurable: true, value: ngOrigin });

  // Undoes what this start set up once the app's injector is destroyed, so that a later start can run.
  const teardown = (): void => {
    const win = window as { ngOrigin?: unknown };
    if (win.ngOrigin === ngOrigin) {
      delete win.ngOrigin;
    }
  };
  injector.get(DestroyRef).onDestroy(teardown);
}

/**
 * Reads the route through the app's router when the app provides routes, else from `location`. Without routes no
 * `Router` is injected, so none is created as a side effect. The reader never throws; the first failure is logged once.
 */
function routeReader(injector: EnvironmentInjector): () => RouteInfo {
  const fromLocation = (): RouteInfo => readRoute(location.pathname + location.search, undefined);
  if (runInInjectionContext(injector, () => inject(ROUTES, { optional: true })) === null) {
    return fromLocation;
  }
  let router: Router | undefined;
  let warned = false;
  return () => {
    try {
      router ??= runInInjectionContext(injector, () => inject(Router));
      return readRoute(router.url, toRouteNode(router.routerState.snapshot.root));
    } catch (error) {
      // Injecting the `Router` throws once the injector is destroyed, and copying a router state of an unexpected shape
      // (another Angular version, a replaced router) throws on missing parts. The URL from `location` still names the
      // page.
      if (!warned) {
        warned = true;
        console.warn('ng-origin: could not read the router state', error);
      }
      return fromLocation();
    }
  };
}
