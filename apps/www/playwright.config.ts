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

const app = getAppByName('www');
const reporter: PlaywrightTestConfig['reporter'] = [
    ['list'],
    ['html', { open: 'never' }],
];

export const config: PlaywrightTestConfig = {
    testDir: './tests',
    testIgnore: [
        'related-faq.spec.tsx',
        'pricing-display.spec.tsx',
        'public-profile.spec.tsx',
        'avatar-profile-links.spec.tsx',
        'public-garden-members.spec.tsx',
        'public-garden-details.spec.tsx',
        'user-leaderboard.spec.tsx',
        'achievement-catalog.spec.tsx',
        'experience-guide.spec.tsx',
        'harvest-trace-group.spec.tsx',
    ],
    snapshotDir: './__snapshots__',
    timeout: 10 * 1000,
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 4 : undefined,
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
            resolve: {
                dedupe: ['nuqs', 'react', 'react-dom'],
            },
            plugins: [
                {
                    name: 'newsletter-action',
                    enforce: 'pre',
                    resolveId(source, importer) {
                        return source === './actions' &&
                            importer?.endsWith('/app/NewsletterSignUp.tsx')
                            ? fileURLToPath(
                                  new URL(
                                      './playwright/newsletterActionMock.ts',
                                      import.meta.url,
                                  ),
                              )
                            : undefined;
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
        env: {
            GREDICE_DETACH_CHILD_PROCESS: 'false',
            GREDICE_PLAYWRIGHT_FEATURED_GARDENS_FIXTURE: 'true',
        },
        gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
        url: getPlaywrightBaseUrl(app),
        reuseExistingServer: shouldReusePlaywrightServer(),
    },
};

export default defineConfig(config);
