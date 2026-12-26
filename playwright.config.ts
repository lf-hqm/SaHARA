import { defineConfig } from '@playwright/test';

// A fresh local server with no persistent credentials. Never reuse a deployed endpoint.
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 90000,
  expect: { timeout: 8000 },
  outputDir: './test-results',
  use: {
    baseURL: 'http://127.0.0.1:43859',
    channel: process.env.QA_BROWSER || 'chrome',
    headless: true,
    reducedMotion: 'reduce',
    viewport: { width: 1440, height: 940 },
    screenshot: 'only-on-failure',
    actionTimeout: 7000,
  },
  globalSetup: './e2e/server.ts',
});
