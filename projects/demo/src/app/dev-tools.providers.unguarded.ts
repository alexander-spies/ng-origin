import { provideNgOrigin } from 'ng-origin';

import { devToolsConfig } from './dev-tools.config';

// Registration without the isDevMode() guard. The `unguarded` build configuration swaps this file in, so that
// scripts/check-prod-bundle.mjs can check that a production build still drops the runtime.
export const devToolsProviders = [provideNgOrigin(devToolsConfig)];
