import { inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import type { NgOriginConfig } from 'ng-origin';
import { ngxTranslateTextKeys } from 'ng-origin/ngx-translate';

export const devToolsConfig: NgOriginConfig = {
  appPrefixes: ['demo-'],
  breakpoints: { md: 768, xl: 1440 },
  context: () => ({ lang: inject(TranslateService).getCurrentLang() }),
  redact: [/DEMO-\d{4}/],
  textKeys: ngxTranslateTextKeys(),
};
