import { DestroyRef, type EnvironmentInjector, inject, NgZone, runInInjectionContext } from '@angular/core';
import { Router, ROUTES } from '@angular/router';
import { copyText } from './clipboard';
import { validateConfig } from './config';
import { buildDescription, type DescribeDeps, type Description, hoverLabel, messageOf } from './describe';
import { createNgFacade, type NgFacade } from './ng-facade';
import { createOverlay } from './overlay/overlay';
import { installPicker, type PickMode } from './picker';
import { readRoute, type RouteInfo } from './route';
import { toRouteNode } from './router-adapter';

const APPEND_SEPARATOR = '\n---\n';

/** `window.ngOrigin`, for tests and scripts. */
export interface NgOriginGlobal {
  /** The last copied text (blocks joined by `---` after appends), or null before the first pick. */
  readonly last: string | null;
  /** The block for `element`, without copying it and without changing `last`. Throws a TypeError for non-elements. */
  describe(element: Element): string;
}

/**
 * Checks the config, defines `window.ngOrigin` and installs the picker with its overlay. On a bad config it logs one
 * error and does not start. App callbacks run in the injection context of `injector`, the environment injector the
 * provider was registered in. Destroying that injector removes all of it again.
 *
 * Not public API: `ng-origin/runtime` exports it as `ɵstart`, for `provideNgOrigin` only.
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
  // Angular may publish `window.ng` after start; once found, it is kept.
  const facade = (): NgFacade | undefined => (ng ??= createNgFacade(window));
  let ngMissingWarned = false;
  const describe = (element: Element): Description => buildDescription(element, { ...deps, ng: facade() });

  // Frozen, so that scripts cannot replace `describe`; the `last` getter still reads the current state.
  const ngOrigin: NgOriginGlobal = Object.freeze({
    get last() {
      return state.last;
    },
    describe(element: Element) {
      if (!(element instanceof Element)) {
        throw new TypeError('ngOrigin.describe expects an Element');
      }
      return describe(element).text;
    },
  });
  Object.defineProperty(window, 'ngOrigin', { configurable: true, value: ngOrigin });

  const overlay = createOverlay(document);
  // Cleared by the teardown: a copy that finishes later must not bring the destroyed overlay back.
  let running = true;
  const toast = (text: string): void => {
    if (!running) {
      return;
    }
    try {
      overlay.showToast(text);
    } catch (error) {
      console.error('ng-origin: could not show the toast', error);
    }
  };
  const pick = (element: Element, mode: PickMode): void => {
    if (facade() === undefined && !ngMissingWarned) {
      // Hover labels and `ngOrigin.describe` stay quiet: a pick is what the user asked for.
      ngMissingWarned = true;
      console.warn('ng-origin: window.ng not available; blocks have no component data');
    }
    const description = describe(element);
    // Append as the first action copies the block alone.
    const previous = mode === 'append' ? state.last : null;
    const text = previous === null ? description.text : previous + APPEND_SEPARATOR + description.text;
    // Stored before copying, so that the block is in `ngOrigin.last` even when copying fails.
    state.last = text;
    void copyText(text, document)
      .then((ok) => toast(toastText(ok, previous !== null, description.declaredInName)))
      .catch((error: unknown) => {
        // `copyText` resolves to false instead of rejecting; this only keeps an unexpected error from going unhandled.
        console.error('ng-origin: copy failed', error);
        toast(toastText(false, false, undefined));
      });
  };
  const uninstall = installPicker({
    win: window,
    modifier: checked.config.modifier,
    overlay,
    label: (element) => hoverLabel(element, { ng: facade(), config: checked.config }),
    pick,
    runOutside: (fn) => {
      // Outside the zone, pointer moves trigger no change detection in zone-based apps.
      const zone = injector.get(NgZone, null);
      if (zone) {
        zone.runOutsideAngular(fn);
      } else {
        fn();
      }
    },
  });

  // Undoes what this start set up once the app's injector is destroyed, so that a later start can run. A failing step
  // is logged and the others still run: an error thrown here would also stop the injector's other destroy hooks.
  const removeGlobal = (): void => {
    const win = window as { ngOrigin?: unknown };
    if (win.ngOrigin === ngOrigin) {
      delete win.ngOrigin;
    }
  };
  const teardown = (): void => {
    running = false;
    for (const step of [uninstall, () => overlay.destroy(), removeGlobal]) {
      try {
        step();
      } catch (error) {
        console.error('ng-origin: teardown failed', error);
      }
    }
  };
  injector.get(DestroyRef).onDestroy(teardown);
}

/** `ng-origin: copied <Declared in>`, `ng-origin: appended <Declared in>`, or the copy failure. */
function toastText(ok: boolean, appended: boolean, declaredInName: string | undefined): string {
  if (!ok) {
    return 'ng-origin: copy failed, see ngOrigin.last';
  }
  const done = appended ? 'ng-origin: appended' : 'ng-origin: copied';
  return declaredInName ? `${done} ${declaredInName}` : done;
}

/**
 * Reads the route through the app's router when the app provides routes, else from `location`. Without routes no
 * `Router` is injected, so none is created as a side effect. The reader never throws: a failure is carried in
 * `routeError` for the block, and the first one is logged with its stack.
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
      return { ...fromLocation(), routeError: messageOf(error) };
    }
  };
}
