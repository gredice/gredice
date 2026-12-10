import { setTimeout as delay } from 'node:timers/promises';
import { expect as baseExpect, test } from '@playwright/test';
import { blobGuardLaunchArgs } from '../../../scripts/blob-test-fixtures.mjs';

// This route runs in the Chromium shard that starts the built Garden app.
test.use({
    launchOptions: {
        args: [
            ...blobGuardLaunchArgs(),
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
        ],
    },
});
test.describe.configure({ timeout: 60_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

for (const asset of ['Tree.glb', 'terrain-soil.webp']) {
    test(`keeps the garden covered until ${asset} arrives`, async ({
        page,
    }) => {
        await page.route('**/directories/entities/**', (route) =>
            route.fulfill({ json: { items: [], nextCursor: null } }),
        );
        await page.route('**/api/users/current', (route) =>
            route.fulfill({ status: 401 }),
        );
        const requested = Promise.withResolvers<void>();
        const release = Promise.withResolvers<void>();
        await page.route(
            (url) => url.pathname.endsWith(`/${asset}`),
            async (route) => {
                requested.resolve();
                await release.promise;
                await route.continue();
            },
        );

        const canvas = page.locator('canvas[data-garden-scene-lifecycle]');
        const lockedCanvas = page.locator(
            '[inert] canvas[data-garden-scene-lifecycle]',
        );
        const cover = page.locator('[data-garden-loading]');
        try {
            await page.goto('/debug/profile/game?controls=1&deferDetails=1', {
                waitUntil: 'domcontentloaded',
            });
            await requested.promise;
            await expect(canvas).toBeAttached();
            // Hold the real response beyond the former 2.5-second deadline.
            await delay(3_000);
            await expect(cover).toBeVisible();
            await expect(lockedCanvas).toHaveCount(1);
            expect(
                await canvas.getAttribute('data-garden-initial-reveal'),
            ).toBeNull();
        } finally {
            release.resolve();
        }
        await expect(canvas).toHaveAttribute(
            'data-garden-initial-reveal',
            'ready',
        );
        await expect(cover).toHaveCount(0);
        await expect(lockedCanvas).toHaveCount(0);
    });
}
