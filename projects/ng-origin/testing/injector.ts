import {
  createEnvironmentInjector,
  type EnvironmentInjector,
  type EnvironmentProviders,
  Injector,
  type Provider,
} from '@angular/core';

/**
 * A standalone environment injector for unit tests, without TestBed. It runs its environment initializers.
 *
 * It has environment scope only: its parent is the null injector, so there is no root injector and `providedIn:
 * 'root'` services (such as `Router`) do not resolve. Provide what a test needs, e.g. `{provide: Router, useValue}`.
 */
export function testInjector(providers: (Provider | EnvironmentProviders)[]): EnvironmentInjector {
  return createEnvironmentInjector(providers, Injector.NULL as unknown as EnvironmentInjector);
}
