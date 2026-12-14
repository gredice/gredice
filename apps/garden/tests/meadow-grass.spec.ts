import { expect as baseExpect, test } from '@playwright/test';
import { webglLaunchOptions } from '../playwright/webgl';

const expect = baseExpect.configure({ timeout: 15_000 });

test.use({
    launchOptions: webglLaunchOptions,
    viewport: { width: 560, height: 560 },
});

test('both HUD layouts compare grass on the same canvas and reload restores the profiler choice', async ({
    page,
}) => {
    test.setTimeout(120_000);
    await page.route('**/directories/entities/**', (route) =>
        route.fulfill({ json: { items: [], nextCursor: null } }),
    );
    await page.route('**/api/data/weather/now**', (route) =>
        route.fulfill({
            json: {
                rainy: 0,
                cloudy: 0,
                windSpeed: 0,
                windDirection: 'N',
                snowy: 0,
                snowAccumulation: 0,
                temperature: 23,
            },
        }),
    );
    const scene =
        '/debug/profile/game?mode=details&profile=dense&quality=medium&zoom=100&controls=1&cameraProfile=1&legend=0&debugHud=1&date=2026-06-15&meadow=1';
    await page.goto(scene, { waitUntil: 'domcontentloaded' });
    const grass = page.getByRole('switch', { name: 'Meadow grass' });
    const clumps = () =>
        page.evaluate(() => window.__grediceGameProfile?.meadowVisibleClumps);
    const sprites = () =>
        page.evaluate(
            () => window.__grediceGameProfile?.groundDecorationCount ?? 0,
        );
    const camera = () =>
        page.evaluate(() => window.__grediceGameProfile?.gameCameraSnapshot);
    await expect(grass).toBeChecked({ timeout: 25_000 });
    await expect.poll(clumps, { timeout: 20_000 }).toBeGreaterThan(0);
    const originalCanvas = await page
        .locator('canvas[data-garden-scene-lifecycle]')
        .elementHandle();
    const meadowSprites = await sprites();
    await page.evaluate(() => {
        window.dispatchEvent(
            new CustomEvent('gredice:game-profile-camera-restore-command', {
                detail: { position: [6, 6, 6], target: [1, 0, 1], zoom: 90 },
            }),
        );
    });
    await expect
        .poll(async () => (await camera())?.zoom, { timeout: 10_000 })
        .toBe(90);
    const initialCamera = await camera();
    await grass.click();
    await expect.poll(clumps).toBe(0);
    await expect.poll(sprites).toBeGreaterThan(meadowSprites);
    await page.getByTitle('Expand', { exact: true }).first().click();
    await expect(grass).not.toBeChecked();
    const original = page.getByRole('region', { name: 'Original scene FPS' });
    const meadow = page.getByRole('region', { name: 'Meadow scene FPS' });
    const fps = /^\d+(?:\.\d+)? FPS$/;
    await expect(original.getByText('Live')).toBeVisible();
    await expect(original.getByText(fps)).toBeVisible();
    await grass.click();
    await expect.poll(clumps, { timeout: 10_000 }).toBeGreaterThan(0);
    await expect(original.getByText('Last')).toBeVisible();
    await expect(original.getByText(fps)).toBeVisible();
    await expect(meadow.getByText('Live')).toBeVisible();
    await expect(meadow.getByText(fps)).toBeVisible();
    await expect.poll(sprites).toBe(meadowSprites);
    expect(await originalCanvas.evaluate((c) => c.isConnected)).toBe(true);
    expect(await camera()).toEqual(initialCamera);

    await grass.click();
    await expect.poll(clumps).toBe(0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(grass).toBeChecked({ timeout: 20_000 });
    await expect.poll(clumps, { timeout: 10_000 }).toBeGreaterThan(0);
    await page.getByTitle('Expand', { exact: true }).first().click();
    await page.getByRole('button', { name: 'low', exact: true }).click();
    await expect(grass).toBeDisabled({ timeout: 10_000 });
    await expect.poll(clumps).toBe(0);
});
