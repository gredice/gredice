import { defineConfig } from '@playwright/experimental-ct-react';
import { config } from './playwright.config';

// Mount-only Chromium tests use Playwright's component server.
export default defineConfig({
    ...config,
    projects: config.projects?.filter((project) => project.name === 'chromium'),
    testMatch: '**/*.spec.tsx',
    webServer: undefined,
    workers: config.workers ?? 1,
    reporter: 'dot',
});
