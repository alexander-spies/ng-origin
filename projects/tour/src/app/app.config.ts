import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideNgOrigin } from 'ng-origin';

import { routes } from './app.routes';

const KEYS: Record<string, readonly string[]> = {
  Archive: ['widget.archive'],
  Edit: ['widget.edit'],
  Duplicate: ['widget.duplicate'],
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideNgOrigin({
      libraries: { 'ui-': 'ui-kit' },
      textKeys: (text) => KEYS[text] ?? [],
      context: () => ({ lang: 'en' }),
      breakpoints: { md: 768, xl: 1440 },
    }),
  ],
};
