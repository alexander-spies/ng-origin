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
 * In dev mode, unless `localStorage` item `ng-origin` is `off`, the initializer loads the runtime as a separate chunk
 * and starts it. With dev mode off it does nothing and the runtime is never loaded. Register it under `isDevMode()` to
 * keep ng-origin out of production bundles entirely.
 */
export function provideNgOrigin(config?: NgOriginConfig): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    if (typeof ngDevMode === 'undefined' || ngDevMode) {
      if (isSwitchedOff()) {
        return;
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
            runtime.start(config, injector);
          }
        })
        .catch((error: unknown) => {
          console.error('ng-origin: failed to start', error);
        });
    }
  });
}

/** The kill switch. A `localStorage` that cannot be read counts as not switched off. */
function isSwitchedOff(): boolean {
  try {
    return localStorage.getItem('ng-origin') === 'off';
  } catch {
    return false;
  }
}
