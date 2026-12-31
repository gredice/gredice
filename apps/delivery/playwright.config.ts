import { fileURLToPath } from 'node:url';
import {
    defineConfig,
    devices,
    type PlaywrightTestConfig,
} from '@playwright/experimental-ct-react';
import {
    getAppByName,
    getComponentTestPort,
} from '../../scripts/app-registry.ts';
import { blobGuardLaunchArgs } from '../../scripts/blob-test-fixtures.mjs';
import { componentViteConfig } from '../../scripts/playwright-ct-vite.mjs';

const app = getAppByName('delivery');
const deliveryRoot = fileURLToPath(new URL('.', import.meta.url));
const zxingTestDouble = fileURLToPath(
    new URL('./playwright/mocks/zxing.ts', import.meta.url),
);
const reporter: PlaywrightTestConfig['reporter'] = [
    ['list'],
    ['html', { open: 'never' }],
];

export const config: PlaywrightTestConfig = {
    testDir: './tests',
    testIgnore: /e2e\//,
    snapshotDir: './__snapshots__',
    timeout: 10 * 1000,
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 2 : undefined,
    reporter,
    use: {
        launchOptions: { args: blobGuardLaunchArgs() },
        trace: 'on-first-retry',
        ctPort: getComponentTestPort(app),
        ctViteConfig: {
            ...componentViteConfig,
            css: {
                postcss: deliveryRoot,
            },
            resolve: {
                alias: {
                    '@zxing/library': zxingTestDouble,
                },
                dedupe: ['react', 'react-dom'],
            },
        },
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
        {
            name: 'mobile-webkit',
            use: { ...devices['iPhone 13'] },
            testMatch: [
                '**/driver-mobile-completion.spec.tsx',
                '**/driver-tracking.spec.tsx',
                '**/route-continuity.spec.tsx',
                '**/delivery-scanner-live.spec.tsx',
                '**/delivery-customer-resilience.spec.tsx',
                '**/delivery-tracking.spec.tsx',
            ],
        },
    ],
};

export default defineConfig(config);
