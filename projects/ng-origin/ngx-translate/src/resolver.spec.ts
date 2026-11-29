import { runInInjectionContext } from '@angular/core';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { describe, expect, it, vi } from 'vitest';
import { testInjector } from '../../testing/injector';
import { ngxTranslateTextKeys } from './resolver';

const el = document.createElement('span');

describe('ngxTranslateTextKeys', () => {
  it('ngx-translate 17: resolves keys for the current language', () => {
    const injector = testInjector([provideTranslateService()]);
    const service = injector.get(TranslateService);
    service.setTranslation('de', { home: { actions: { viewAll: 'Alle anzeigen' } } });
    service.use('de');
    const resolver = ngxTranslateTextKeys();
    expect(runInInjectionContext(injector, () => resolver('Alle anzeigen (57)', el))).toEqual(['home.actions.viewAll']);
  });

  it('follows a language switch', () => {
    const injector = testInjector([provideTranslateService()]);
    const service = injector.get(TranslateService);
    service.setTranslation('de', { a: 'Alle anzeigen' });
    service.setTranslation('en', { b: 'Show all' });
    service.use('de');
    service.use('en');
    const resolver = ngxTranslateTextKeys();
    expect(runInInjectionContext(injector, () => resolver('Show all', el))).toEqual(['b']);
  });

  it('returns nothing when no language is loaded', () => {
    const injector = testInjector([provideTranslateService()]);
    const resolver = ngxTranslateTextKeys();
    expect(runInInjectionContext(injector, () => resolver('Show all', el))).toEqual([]);
  });

  it('ngx-translate 18 shape: uses service.getTranslations', () => {
    const injector = testInjector([
      {
        provide: TranslateService,
        useValue: { getCurrentLang: () => 'de', getTranslations: () => ({ a: 'Hallo' }) },
      },
    ]);
    const resolver = ngxTranslateTextKeys();
    expect(runInInjectionContext(injector, () => resolver('Hallo', el))).toEqual(['a']);
  });

  it('resolves nothing with dev mode off', () => {
    vi.stubGlobal('ngDevMode', false);
    try {
      const injector = testInjector([]);
      const resolver = ngxTranslateTextKeys();
      // No TranslateService is provided: a resolver that looked anything up would throw.
      expect(runInInjectionContext(injector, () => resolver('Hallo', el))).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('throws when the service is missing', () => {
    const injector = testInjector([]);
    const resolver = ngxTranslateTextKeys();
    expect(() => runInInjectionContext(injector, () => resolver('x', el))).toThrow(
      new Error('TranslateService is not provided in the injector provideNgOrigin was registered in'),
    );
  });

  it('caches the flattened map per translations object', () => {
    let ownKeysCalls = 0;
    const translations = new Proxy(
      { a: 'Hallo' },
      {
        ownKeys(target) {
          ownKeysCalls++;
          return Reflect.ownKeys(target);
        },
      },
    );
    const injector = testInjector([
      {
        provide: TranslateService,
        useValue: { getCurrentLang: () => 'de', getTranslations: () => translations },
      },
    ]);
    const resolver = ngxTranslateTextKeys();
    runInInjectionContext(injector, () => resolver('Hallo', el));
    const after = ownKeysCalls;
    runInInjectionContext(injector, () => resolver('Hallo', el));
    expect(after).toBeGreaterThan(0);
    expect(ownKeysCalls).toBe(after);
  });
});
