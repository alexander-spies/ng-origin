import { inject, InjectionToken, provideEnvironmentInitializer, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { testInjector } from './injector';

describe('testInjector', () => {
  it('runs environment initializers', () => {
    const initializer = vi.fn();
    testInjector([provideEnvironmentInitializer(initializer)]);
    expect(initializer).toHaveBeenCalledOnce();
  });

  it('serves its providers to inject() in its injection context', () => {
    const TOKEN = new InjectionToken<string>('TOKEN');
    const injector = testInjector([{ provide: TOKEN, useValue: 'value' }]);
    expect(runInInjectionContext(injector, () => inject(TOKEN))).toBe('value');
  });
});
