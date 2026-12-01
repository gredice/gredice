import { defineConfig } from '@playwright/experimental-ct-react';
import { config } from './playwright.config';

// Opt-in review capture of the raised-bed close-up at phone, tablet and
// desktop sizes, outside the regression suite. See the spec for its output.
export default defineConfig({
    ...config,
    testMatch: 'tests/raised-bed-closeup.capture.tsx',
    timeout: 240_000,
    expect: { timeout: 60_000 },
    workers: 1,
    retries: 0,
    reporter: 'list',
    projects: config.projects
        ?.filter((project) => project.name === 'chromium-webgl')
        .map((project) => ({
            ...project,
            testMatch: 'tests/raised-bed-closeup.capture.tsx',
            use: {
                ...project.use,
                timezoneId: 'Europe/Zagreb',
                deviceScaleFactor: 2,
            },
        })),
    webServer: undefined,
});
