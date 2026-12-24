import { defineConfig } from '@playwright/test';
import { webglArgs } from './playwright/webgl';

const baseURL =
    process.env.GREDICE_PUMPKIN_TRAIL_TEST_ORIGIN ?? 'http://127.0.0.1:5491';
export default defineConfig({
    testDir: '.',
    testMatch: 'tests/pumpkin-trail-route.spec.ts',
    workers: 1,
    retries: 0,
    timeout: 60000,
    // A page the visitor returns to draws its garden again. Without a GPU that
    // keeps the page busy for seconds, so the next page can take a while.
    expect: { timeout: 20_000 },
    reporter: 'list',
    use: {
        baseURL,
        viewport: { width: 390, height: 1000 },
        hasTouch: true,
        launchOptions: { args: webglArgs },
    },
    webServer: {
        command: 'node tests/fixtures/pumpkin-trail-server.mjs',
        url: `${baseURL}/staza-bundeva`,
        env: { GREDICE_PUMPKIN_TRAIL_TEST_ORIGIN: baseURL },
        reuseExistingServer: false,
        timeout: 60000,
    },
});
