import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['projects/ng-origin/**/*.spec.ts'],
    setupFiles: ['projects/ng-origin/testing/jit.ts'],
  },
  resolve: {
    // Secondary entry points come first so that the exact-match primary alias never shadows them.
    alias: [
      { find: /^ng-origin\/runtime$/, replacement: source('./projects/ng-origin/runtime/src/index.ts') },
      { find: /^ng-origin\/ngx-translate$/, replacement: source('./projects/ng-origin/ngx-translate/src/index.ts') },
      { find: /^ng-origin$/, replacement: source('./projects/ng-origin/src/public-api.ts') },
    ],
  },
});
