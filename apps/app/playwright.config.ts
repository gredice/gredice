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

const app = getAppByName('app');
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
    workers: process.env.CI ? 2 : undefined,
    reporter,
    use: {
        launchOptions: { args: blobGuardLaunchArgs() },
        baseURL: getPlaywrightBaseUrl(app),
        trace: 'on-first-retry',
        ctPort: getComponentTestPort(app),
        ctViteConfig: {
            define: {
                'process.env.NEXT_PUBLIC_VERCEL_BLOB_API_URL':
                    'globalThis.__testBlobApiUrl',
            },
            // Playwright CT 1.62 bundles Vite 8, whose CJS interop turns default imports
            // of Next's CJS entry points (e.g. next/image) into module objects.
            legacy: { inconsistentCjsInterop: true },
            build: {
                rolldownOptions: {
                    onLog(level, log, forward) {
                        // This bundle only runs in Chromium. Next handles these
                        // directives separately in the production build.
                        if (
                            level === 'warn' &&
                            log.code === 'MODULE_LEVEL_DIRECTIVE' &&
                            /directive "(use client|use turbopack: no side effects)"/.test(
                                log.message,
                            )
                        ) {
                            return;
                        }
                        forward(level, log);
                    },
                },
            },
            plugins: [
                {
                    name: 'playwright-ct-css-sourcemaps',
                    config(config) {
                        // Playwright CT 1.62 still supplies Vite's old CSS option.
                        if (config.css?.devSourcemap !== undefined) {
                            const css = config.css.devSourcemap;
                            delete config.css.devSourcemap;
                            return { dev: { sourcemap: { css } } };
                        }
                    },
                },
                {
                    name: 'selected-planting-status-actions',
                    enforce: 'pre',
                    resolveId(source, importer) {
                        if (
                            importer?.includes('/app/admin/settings/') &&
                            (source.endsWith(
                                '/googleCalendarSettingsActions',
                            ) ||
                                source.endsWith('/socialAccountActions') ||
                                source.endsWith('/dashboardSettingsActions') ||
                                source.endsWith('/adminGeneralSettingsActions'))
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/settingsActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            (source === './actions' ||
                                source === './preview') &&
                            [
                                '/SurveyDefinitionForm.tsx',
                                '/SurveySendPanel.tsx',
                                '/DeliveryGroupReviewModal.tsx',
                                '/NotificationComposerClient.tsx',
                                '/EmailSendForm.tsx',
                            ].some((name) => importer?.endsWith(name))
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/adminReviewActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source.endsWith('/entityActions') &&
                            importer?.endsWith(
                                '/navigation/EntityTypeNavList.tsx',
                            )
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/entityNavigationActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source.endsWith('/operationTaskAdminActions') &&
                            importer?.endsWith(
                                '/OperationTaskAdminEditModal.tsx',
                            )
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/operationTaskAdminActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source.endsWith('/operationActions') &&
                            (importer?.endsWith(
                                '/OperationCompletionEvidenceEditModal.tsx',
                            ) ||
                                importer?.endsWith(
                                    '/CompleteOperationModal.tsx',
                                ) ||
                                importer?.endsWith(
                                    '/VerifyOperationModal.tsx',
                                ) ||
                                importer?.endsWith(
                                    '/RescheduleOperationModal.tsx',
                                ) ||
                                importer?.endsWith('/CancelOperationModal.tsx'))
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/operationEvidenceActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source.endsWith('/bulkScheduleActions') &&
                            importer?.endsWith('/useBulkScheduleAction.ts')
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/bulkScheduleActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source.endsWith(
                                '/raisedBedPlantCorrectionActions',
                            ) &&
                            importer?.endsWith(
                                '/RaisedBedPlantSortCorrection.tsx',
                            )
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/plantSortCorrectionActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
                        }
                        if (
                            source.endsWith(
                                '/selectedRaisedBedPlantingActions',
                            ) &&
                            [
                                '/SelectedPlantingStatusControl.tsx',
                                '/SelectedPlantingOperationControl.tsx',
                            ].some((name) => importer?.endsWith(name))
                        ) {
                            return fileURLToPath(
                                new URL(
                                    './playwright/selectedPlantingActionsMock.ts',
                                    import.meta.url,
                                ),
                            );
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
