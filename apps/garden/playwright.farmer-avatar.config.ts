import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/experimental-ct-react';
import { config } from './playwright.config';

export default defineConfig({
    ...config,
    testMatch: 'tests/farmer-avatar.capture.tsx',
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
                testMatch: 'tests/farmer-avatar.capture.tsx',
                snapshotPathTemplate: fileURLToPath(
                    new URL(
                        '../../docs/farmer-avatar-2026/{arg}{ext}',
                        import.meta.url,
                    ),
                ),
                use: {
                    ...project.use,
                    timezoneId: 'Europe/Zagreb',
                    viewport: { width: 1240, height: 700 },
                    deviceScaleFactor: 1,
                },
            })) ?? [],
    webServer: undefined,
});
