import { inject } from '@angular/core';
import { TranslateService, TranslateStore } from '@ngx-translate/core';
import type { TextKeysResolver } from 'ng-origin';
import { flattenTranslations, matchTextKeys, type FlatTranslations } from './matcher';

declare const ngDevMode: unknown;

interface TranslationsReader {
  getTranslations(lang: string): unknown;
}

function hasGetTranslations(service: unknown): service is TranslationsReader {
  return typeof (service as Partial<TranslationsReader>).getTranslations === 'function';
}

/**
 * Resolves the translation keys of the current language for an element's text. Works with
 * ngx-translate 17 (reads `TranslateStore`) and 18 (reads `TranslateService.getTranslations`).
 * It never triggers loading: only translations that are already in memory are used.
 *
 * The returned function calls `inject()`, so it needs an injection context. Pass it as the `textKeys` option, which
 * ng-origin calls in one.
 */
export function ngxTranslateTextKeys(): TextKeysResolver {
  // The resolver stays inside this block: optimized builds drop it, and with it the matcher it calls. An early return
  // for the other case would not do, because bundlers keep the functions the code after it refers to.
  if (typeof ngDevMode === 'undefined' || ngDevMode) {
    const cache = new WeakMap<object, FlatTranslations>();
    return (text) => {
      const service = inject(TranslateService, { optional: true });
      if (!service) {
        throw new Error('TranslateService is not provided in the injector provideNgOrigin was registered in');
      }
      const lang = service.getCurrentLang() as string | null | undefined;
      if (!lang) {
        return [];
      }
      const translations: unknown = hasGetTranslations(service)
        ? service.getTranslations(lang)
        : inject(TranslateStore).getTranslations(lang);
      if (typeof translations !== 'object' || translations === null) {
        return [];
      }
      let entries = cache.get(translations);
      if (!entries) {
        entries = flattenTranslations(translations);
        cache.set(translations, entries);
      }
      return matchTextKeys(text, entries);
    };
  }
  return () => [];
}
