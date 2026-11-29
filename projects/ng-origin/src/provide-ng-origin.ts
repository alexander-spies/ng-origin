import {
  DestroyRef,
  EnvironmentInjector,
  type EnvironmentProviders,
  inject,
  provideEnvironmentInitializer,
} from '@angular/core';
import type { NgOriginConfig } from 'ng-origin/runtime';

declare const ngDevMode: unknown;

/**
 * Adds ng-origin to an app: Alt+Click (or the configured modifier) on an element copies where it comes from. Works in
 * the `providers` of `bootstrapApplication` and of an NgModule.
 *
 * In dev mode, unless the `localStorage` item `ng-origin` is `off`, the initializer loads the runtime as a separate
 * chunk and starts it. It does nothing during a server render, and nothing with dev mode off. Optimized builds drop the
 * runtime and all of the tool's strings; when the app calls this function, even under an `isDevMode()` guard, only this
 * small provider shell stays in the bundle.
 */
export function provideNgOrigin(config?: NgOriginConfig): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    // Everything that names ng-origin stays inside this block, so that optimized builds drop it with the block.
    if (typeof ngDevMode === 'undefined' || ngDevMode) {
      // Server render: there is no page to pick from.
      if (typeof window === 'undefined' || typeof document === 'undefined') {
        return;
      }
      // Kill switch.
      try {
        if (localStorage.getItem('ng-origin') === 'off') {
          return;
        }
      } catch {
        // `localStorage` cannot be read (blocked storage): start as if the item were absent.
      }
      const injector = inject(EnvironmentInjector);
      // Registered before the import, so that an injector destroyed while the runtime loads is not started.
      let destroyed = false;
      inject(DestroyRef).onDestroy(() => {
        destroyed = true;
      });
      import('ng-origin/runtime')
        .then((runtime) => {
          if (!destroyed) {
            runtime.ɵstart(config, injector);
          }
        })
        .catch((error: unknown) => {
          console.error('ng-origin: failed to start', error);
        });
    }
  });
}
