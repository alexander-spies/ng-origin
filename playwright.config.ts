import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  reporter: [['list'], ['html', { open: 'never' }]],
  projects: [
    {
      name: 'standalone',
      testIgnore: /module\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:4310',
        permissions: ['clipboard-read', 'clipboard-write'],
      },
    },
  ],
  webServer: [
    {
      command: 'npx ng serve demo --port 4310',
      url: 'http://localhost:4310',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
