import { defineConfig, devices } from '@playwright/test';

const PERF = /perf\.spec\.ts$/;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', testIgnore: PERF, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', testIgnore: PERF, use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    // Frame-time measurements run alone, after everything else, one browser at a time.
    {
      name: 'perf-chromium',
      testMatch: PERF,
      dependencies: ['chromium', 'webkit'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'perf-webkit',
      testMatch: PERF,
      dependencies: ['perf-chromium'],
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: 'pnpm --filter @mg/editor dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
