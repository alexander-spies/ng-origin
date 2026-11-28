import { isDevMode } from '@angular/core';
import { provideNgOrigin } from 'ng-origin';

import { devToolsConfig } from './dev-tools.config';

export const devToolsProviders = isDevMode() ? [provideNgOrigin(devToolsConfig)] : [];
