import path from 'node:path';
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
import { faunaPoseOraclePlugin } from './playwright/faunaPoseOraclePlugin.mjs';
import { gardenTestFlagsSecret } from './playwright/gardenFlagTestSupport';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = getAppByName('garden');
const reporter: PlaywrightTestConfig['reporter'] = [
    ['list'],
    ['html', { open: 'never' }],
];
const webglComponentTestPattern =
    /(pumpkin-trail|kestenijada|pack-layouts|distant-bird-flocks|chestnut-steam|leaf-raking|autumn-photo-prompts|warm-props|localized-steam|model-lod|magic-snow-cover|hedgehog-lifecycle|autumn-prop-wind|cold-weather|rain-ripples|autumn-season|actor-speech-bubble|cursor-anchored-zoom|detailed-inspection-farmer|fauna-navigation|fauna-runtime|fauna-trajectory|rigid-fauna-batches|garden-palette-packets|garden-preview-capture|hover-outline|instanced-mesh-material-swap|ladybug-suspense-visibility|precipitation-camera-follow|public-garden-switch|r3f-root-isolation|raised-bed-closeup-scene|raised-bed-notification-bubble|scene-query-data|scene-root-isolation|solar-eclipse|spatial-interaction|stars-depth|static-prop-instances)\.spec\.tsx/;
// Block options specs drive the full garden scene through long gestures, so
// they run as their own WebGL project and CI shards them separately.
const blockOptionsComponentTestPattern =
    /block-options(?:-[a-z-]+)?\.spec\.tsx/;
const morningMistComponentTestPattern = /morning-mist\.spec\.tsx/;
const leafStepsComponentTestPattern = /leaf-steps\.spec\.tsx/;
const outletGardenRouteTestPattern = /outlet-garden-route\.spec\.ts/;
// This route needs its own built server with explicit synthetic event config.
const kestenijadaRouteTestPattern = /kestenijada-route\.spec\.ts/;
const pumpkinTrailRouteTestPattern = /pumpkin-trail-route\.spec\.ts/;

// Plugin to intercept next/font/google before Vite's resolver
function nextFontMockPlugin() {
    const mockPath = path.resolve(
        __dirname,
        'playwright/__mocks__/next-font-google.ts',
    );
    return {
        name: 'next-font-mock',
        enforce: 'pre' as const,
        async resolveId(source: string) {
            if (source === 'next/font/google') {
                return { id: mockPath, external: false };
            }
            return null;
        },
    };
}

const squirrelCachingComponentTestPattern = /squirrel-caching\.spec\.tsx/;

export const nativeWebGpuLaunchArgs = [
    '--enable-unsafe-webgpu',
    ...(process.platform === 'darwin'
        ? ['--use-gl=angle', '--use-angle=metal']
        : []),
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
        launchOptions: {
            args: [
                ...blobGuardLaunchArgs(),
                ...(process.env.GREDICE_TEST_NATIVE_WEBGPU === '1'
                    ? nativeWebGpuLaunchArgs
                    : []),
            ],
        },
        baseURL: getPlaywrightBaseUrl(app),
        trace: 'on-first-retry',
        ctPort: getComponentTestPort(app),
        ctViteConfig: {
            // Playwright CT 1.62 bundles Vite 8, whose CJS interop turns default imports
            // of Next's CJS entry points (e.g. next/image) into module objects.
            legacy: { inconsistentCjsInterop: true },
            plugins: [nextFontMockPlugin(), faunaPoseOraclePlugin()],
            optimizeDeps: {
                exclude: ['next/font/google'],
            },
            resolve: {
                // Keep router contexts shared when workspace Next versions differ.
                dedupe: ['next', 'nuqs', 'react', 'react-dom'],
            },
        },
    },
    projects: [
        {
            name: 'chromium',
            testIgnore: [
                squirrelCachingComponentTestPattern,
                webglComponentTestPattern,
                blockOptionsComponentTestPattern,
                leafStepsComponentTestPattern,
                morningMistComponentTestPattern,
                outletGardenRouteTestPattern,
                kestenijadaRouteTestPattern,
                pumpkinTrailRouteTestPattern,
            ],
            use: { ...devices['Desktop Chrome'] },
        },
        {
            name: 'chromium-webgl',
            grepInvert: /@profile/,
            // Specs in the WebGL projects import `test` from
            // tests/webglComponentTest.ts, so a test's queued GPU work does
            // not stall the next test's setup. Their test timeout is set in
            // `webglProjectTimeouts` below.
            testMatch: [
                squirrelCachingComponentTestPattern,
                webglComponentTestPattern,
                leafStepsComponentTestPattern,
                morningMistComponentTestPattern,
            ],
            snapshotPathTemplate:
                '{snapshotDir}/{testFilePath}-snapshots/{arg}{ext}',
            use: {
                ...devices['Desktop Chrome'],
                launchOptions: {
                    // GPU-less CI runners must explicitly opt in to Chromium's
                    // software WebGL fallback. Keep the lower-security switch
                    // isolated to our trusted 3D capture fixture.
                    args: [
                        ...blobGuardLaunchArgs(),
                        '--use-gl=angle',
                        '--use-angle=swiftshader',
                        '--enable-unsafe-swiftshader',
                    ],
                },
            },
        },
        {
            name: 'chromium-webgl-block-options',
            grepInvert: /@profile/,
            testMatch: blockOptionsComponentTestPattern,
            snapshotPathTemplate:
                '{snapshotDir}/{testFilePath}-snapshots/{arg}{ext}',
            use: {
                ...devices['Desktop Chrome'],
                launchOptions: {
                    args: [
                        ...blobGuardLaunchArgs(),
                        '--use-gl=angle',
                        '--use-angle=swiftshader',
                        '--enable-unsafe-swiftshader',
                    ],
                },
            },
        },
        {
            name: 'chromium-webgl-outlet',
            testMatch: outletGardenRouteTestPattern,
            timeout: 30_000,
            expect: { timeout: 30_000 },
            use: {
                ...devices['Desktop Chrome'],
                actionTimeout: 60_000,
                launchOptions: {
                    args: [
                        ...blobGuardLaunchArgs(),
                        '--use-gl=angle',
                        '--use-angle=swiftshader',
                        '--enable-unsafe-swiftshader',
                    ],
                },
            },
        },
    ],
    webServer: {
        command: 'node ../../scripts/run-app-command.mjs start',
        env: {
            FLAGS_SECRET: process.env.FLAGS_SECRET ?? gardenTestFlagsSecret,
            GREDICE_DETACH_CHILD_PROCESS: 'false',
            VERCEL_ENV: 'preview',
        },
        gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
        url: getPlaywrightBaseUrl(app),
        reuseExistingServer: shouldReusePlaywrightServer(),
    },
};

/**
 * Test timeouts of the WebGL projects in the regular suite. Software WebGL
 * is slow, and context setup has taken over 10 s on CI runners. They are set
 * only on this default export, not in `config`: the capture configs build
 * on `config.projects` with their own longer top-level timeouts, and a
 * project timeout would override those.
 */
const webglProjectTimeouts: Partial<Record<string, number>> = {
    'chromium-webgl': 60_000,
    'chromium-webgl-block-options': 60_000,
};

/**
 * How long a WebGL assertion waits. Fixtures report the scene from rendered
 * frames, and software WebGL that renders a frame in tens of milliseconds
 * alone can take seconds a frame beside other WebGL tests (local runs are
 * fully parallel), so a wait allows for several frames.
 */
const webglExpectTimeout = 30_000;

export default defineConfig({
    ...config,
    projects: config.projects?.map((project) => {
        const timeout = project.name
            ? webglProjectTimeouts[project.name]
            : undefined;
        return timeout
            ? {
                  ...project,
                  timeout,
                  expect: { ...project.expect, timeout: webglExpectTimeout },
              }
            : project;
    }),
});
