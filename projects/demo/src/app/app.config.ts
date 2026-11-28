import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import { routes } from './app.routes';
import { devToolsProviders } from './dev-tools.providers';
import { DE, EN } from './i18n';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideTranslateService({ fallbackLang: 'de', lang: 'de' }),
    provideAppInitializer(() => {
      const translate = inject(TranslateService);
      translate.setTranslation('de', DE);
      translate.setTranslation('en', EN);
      translate.use('de');
    }),
    ...devToolsProviders,
  ],
};
