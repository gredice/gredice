import { fileURLToPath } from 'node:url';
import {
    defineConfig,
    devices,
    type PlaywrightTestConfig,
} from '@playwright/experimental-ct-react';
import {
    getAppByName,
    getComponentTestPort,
    getPlaywrightBaseUrl,
    shouldReusePlaywrightServer,
} from '../../scripts/app-registry.ts';
import { blobGuardLaunchArgs } from '../../scripts/blob-test-fixtures.mjs';

const app = getAppByName('farm');
const scheduleActionsMockPath = fileURLToPath(
    new URL('./playwright/scheduleActionsMock.ts', import.meta.url),
);
const reporter: PlaywrightTestConfig['reporter'] = [
    ['list'],
    ['html', { open: 'never' }],
];

export const config: PlaywrightTestConfig = {
    testDir: './',
    snapshotDir: './__snapshots__',
    timeout: 10 * 1000,
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter,
    use: {
        launchOptions: { args: blobGuardLaunchArgs() },
        baseURL: getPlaywrightBaseUrl(app),
        trace: 'on-first-retry',
        ctPort: getComponentTestPort(app),
        ctViteConfig: {
            // Playwright CT 1.62 bundles Vite 8, whose CJS interop turns default imports
            // of Next's CJS entry points (e.g. next/image) into module objects.
            legacy: { inconsistentCjsInterop: true },
            plugins: [
                {
                    name: 'farm-component-test-schedule-actions',
                    enforce: 'pre',
                    resolveId(source, importer) {
                        if (
                            source === '@gredice/game/layout-viewer' &&
                            importer?.endsWith('/app/garden/FarmGarden.tsx')
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/GardenLayoutViewerMock.tsx',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source === './observationActions' &&
                            importer?.includes(
                                '/app/raised-beds/[raisedBedId]/',
                            )
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/observationActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source === '../profileActions' &&
                            importer?.includes('/app/settings/_components/')
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/profileActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source === './actions' &&
                            importer?.includes(
                                '/app/raised-beds/[raisedBedId]/',
                            )
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/plantStateActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            (source === './actions' &&
                                importer?.includes('/app/schedule/')) ||
                            (source === '../../app/schedule/actions' &&
                                importer?.includes(
                                    '/lib/offline/operationCompletionQueueSync',
                                ))
                        ) {
                            return scheduleActionsMockPath;
                        }
                    },
                },
            ],
        },
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
    ],
    webServer: {
        command: 'node ../../scripts/run-app-command.mjs start',
        env: { GREDICE_DETACH_CHILD_PROCESS: 'false' },
        gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
        url: getPlaywrightBaseUrl(app),
        reuseExistingServer: shouldReusePlaywrightServer(),
    },
};

export default defineConfig(config);
