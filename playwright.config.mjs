import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:8765',
    headless: true,
    serviceWorkers: 'block',
    viewport: { width: 1440, height: 1000 }
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    url: 'http://127.0.0.1:8765',
    reuseExistingServer: true,
    timeout: 15000
  }
});
