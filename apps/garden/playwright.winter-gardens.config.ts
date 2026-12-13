import { defineConfig } from '@playwright/experimental-ct-react';
import { config } from './playwright.config';

const testMatch = 'tests/winter-gardens.capture.tsx';
export default defineConfig({
    ...config,
    testMatch,
    timeout: 100_000,
    expect: { timeout: 45_000 },
    workers: 1,
    retries: 0,
    reporter: 'list',
    projects: config.projects
        ?.filter((p) => p.name === 'chromium-webgl')
        .map((p) => ({
            ...p,
            testMatch,
            use: {
                ...p.use,
                timezoneId: 'Europe/Zagreb',
                viewport: { width: 960, height: 740 },
                deviceScaleFactor: 1,
            },
        })),
    webServer: undefined,
});
