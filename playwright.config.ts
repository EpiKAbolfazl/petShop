import { defineConfig } from '@playwright/test';

const webPort = 3316;
const apiPort = 4316;
const webOrigin = `http://localhost:${webPort}`;
const apiUrl = `http://localhost:${apiPort}/api/v1`;

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: webOrigin,
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile',
      use: {
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      name: 'Test API',
      command:
        'node --env-file-if-exists=app/backend/.env e2e/catalog-server.ts',
      env: {
        PETSHOP_E2E_API_PORT: String(apiPort),
        PETSHOP_E2E_WEB_ORIGIN: webOrigin,
      },
      url: `${apiUrl}/health`,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
      reuseExistingServer: false,
    },
    {
      name: 'Test storefront',
      command: [
        'npm run build --workspace @petshop/frontend -- --webpack',
        `npm run start --workspace @petshop/frontend -- --hostname 127.0.0.1 --port ${webPort}`,
      ].join(' && '),
      env: {
        PETSHOP_E2E: '1',
        NEXT_PUBLIC_API_URL: apiUrl,
        STOREFRONT_URL: webOrigin,
        NEXT_TELEMETRY_DISABLED: '1',
      },
      url: `${webOrigin}/login`,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
      reuseExistingServer: false,
    },
  ],
});
