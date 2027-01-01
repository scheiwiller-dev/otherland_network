/** Playwright config for the Otherland local-replica E2E suite. */

import { defineConfig } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL || 'http://otherland_client.local.localhost:8000';

export default defineConfig({
    testDir: './specs',
    fullyParallel: false,
    workers: 1,
    timeout: 240_000,
    expect: { timeout: 20_000 },
    retries: process.env.CI ? 1 : 0,
    reporter: [
        ['list'],
        ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ],
    outputDir: 'test-results',
    globalSetup: './global-setup.js',
    use: {
        baseURL,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'off',
        ignoreHTTPSErrors: true,
        actionTimeout: 20_000,
        navigationTimeout: 30_000,
        launchOptions: {
            args: [
                '--use-gl=angle',
                '--use-angle=swiftshader',
                '--enable-unsafe-swiftshader',
                '--ignore-gpu-blocklist',
            ],
        },
    },
});
