import {
  createEnvironmentInjector,
  type EnvironmentInjector,
  type EnvironmentProviders,
  Injector,
  type Provider,
} from '@angular/core';

/** A standalone environment injector for unit tests, without TestBed. It runs its environment initializers. */
export function testInjector(providers: (Provider | EnvironmentProviders)[]): EnvironmentInjector {
  return createEnvironmentInjector(providers, Injector.NULL as unknown as EnvironmentInjector);
}
