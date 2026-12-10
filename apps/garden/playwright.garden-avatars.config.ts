import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/experimental-ct-react';
import { config } from './playwright.config';

export default defineConfig({
    ...config,
    testMatch: 'tests/garden-avatars.capture.tsx',
    // Software WebGL: slow on a busy machine.
    timeout: 240_000,
    expect: { timeout: 180_000 },
    workers: 1,
    retries: 0,
    reporter: 'list',
    projects:
        config.projects
            ?.filter((project) => project.name === 'chromium-webgl')
            .map((project) => ({
                ...project,
                testMatch: 'tests/garden-avatars.capture.tsx',
                snapshotPathTemplate: fileURLToPath(
                    new URL(
                        '../../docs/garden-avatars-2026/{arg}{ext}',
                        import.meta.url,
                    ),
                ),
                use: {
                    ...project.use,
                    timezoneId: 'Europe/Zagreb',
                    // The widest row (a hopper) and its portrait, side by side.
                    viewport: { width: 1900, height: 700 },
                    deviceScaleFactor: 1,
                },
            })) ?? [],
    webServer: undefined,
});
