import { expect as baseExpect, test } from '@playwright/test';
import { webglLaunchOptions } from '../playwright/webgl';

const expect = baseExpect.configure({ timeout: 15_000 });

test.describe.configure({ timeout: 60_000 });

test.use({
    launchOptions: webglLaunchOptions,
    viewport: { width: 560, height: 560 },
});

test('High batches on a narrow screen and restores terrain when the view changes', async ({
    page,
}) => {
    const phone = { width: 360, height: 800 };
    await page.setViewportSize(phone);
    await page.goto(
        '/debug/profile/game?mode=details&profile=terrain&quality=high&zoom=106&controls=1&cameraProfile=1&legend=0&date=2026-06-15&meadow=1&swamp=1&sand=1&soil=1&stone=1',
        { waitUntil: 'domcontentloaded' },
    );
    const read = () =>
        page.evaluate(() => {
            const scene = window.__grediceGameProfile;
            return {
                patches: scene?.meadowVisibleChunks,
                clumps: scene?.meadowVisibleClumps,
                blades: scene?.meadowTriangles,
                calls: scene?.terrainDetails?.calls,
                solidsAndMarks: scene?.terrainDetails?.triangles,
            };
        });
    await expect
        .poll(read, { timeout: 25_000 })
        .toMatchObject({ patches: 1, calls: 2 });
    const initial = await read();
    expect(initial.clumps).toBeGreaterThan(0);
    expect(initial.blades).toBe(9 * (initial.clumps ?? 0));
    const zoomTo = (zoom: number) =>
        page.evaluate((zoom) => {
            window.dispatchEvent(
                new CustomEvent('gredice:game-profile-camera-restore-command', {
                    detail: {
                        position: [-100, 100, -100],
                        target: [0, 0, 0],
                        zoom,
                    },
                }),
            );
        }, zoom);
    await zoomTo(195);
    await expect
        .poll(async () => (await read()).clumps)
        .toBeLessThan(initial.clumps ?? 0);
    await expect
        .poll(async () => (await read()).solidsAndMarks)
        .toBeLessThan(initial.solidsAndMarks ?? 0);
    await zoomTo(106);
    await expect.poll(read).toEqual(initial);
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect.poll(async () => (await read()).patches).toBeGreaterThan(1);
    await expect
        .poll(async () => (await read()).clumps)
        .toBeGreaterThan(initial.clumps ?? 0);
    await page.setViewportSize(phone);
    await expect.poll(read).toEqual(initial);
});

test('only the expanded HUD can switch terrain layers in place and reload restores profile defaults', async ({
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
        '/debug/profile/game?mode=details&profile=terrain&quality=medium&zoom=100&controls=1&cameraProfile=1&legend=0&debugHud=1&date=2026-06-15&meadow=1&stone=1';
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
    const expand = page.getByTitle('Expand', { exact: true }).first();
    await expect(expand).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expand.click();
    await expect(grass).toBeChecked();
    const stone = page.getByRole('switch', { name: 'Stone & gravel' });
    await expect(stone).toBeChecked();
    const details = () =>
        page.evaluate(() => window.__grediceGameProfile?.terrainDetails);
    await expect.poll(async () => (await details())?.stone).toBeGreaterThan(0);
    await expect.poll(async () => (await details())?.swamp).toBe(0);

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
    await expect(grass).not.toBeChecked();
    const live = page.getByRole('region', { name: 'Live scene FPS' });
    const last = page.getByRole('region', { name: 'Last scene FPS' });
    const fps = /^\d+(?:\.\d+)? FPS$/;
    await expect(live.getByText(fps)).toBeVisible();
    await grass.click();
    await expect.poll(clumps).toBeGreaterThan(0);
    await expect(last).toContainText('Meadow grass off');
    await expect(last.getByText(fps)).toBeVisible();
    await expect(live.getByText(fps)).toBeVisible();
    await stone.click();
    await expect.poll(details).toBeUndefined();
    for (const [layer, label] of [
        ['sand', 'Sand'],
        ['soil', 'Soil'],
        ['swamp', 'Swamp'],
        ['stone', 'Stone & gravel'],
    ] as const) {
        const toggle = page.getByRole('switch', { name: label, exact: true });
        await expect(toggle).not.toBeChecked();
        await toggle.click();
        await expect
            .poll(async () => (await details())?.[layer])
            .toBeGreaterThan(0);
        await expect
            .poll(async () => (await details())?.triangles)
            .toBeGreaterThan(0);
        await expect(grass).toBeChecked();
    }
    const all = await details();
    expect(all?.calls).toBeGreaterThan(0);
    const sand = page.getByRole('switch', { name: 'Sand' });
    await sand.click();
    await expect.poll(async () => (await details())?.sand).toBe(0);
    for (const key of ['soil', 'stone', 'swamp'] as const) {
        await expect
            .poll(async () => (await details())?.[key])
            .toBe(all?.[key]);
    }
    await stone.click();
    await page.getByRole('switch', { name: 'Swamp' }).click();
    await page.getByTitle('Collapse', { exact: true }).first().click();
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expand.click();
    await expect(stone).not.toBeChecked();
    await expect.poll(sprites).toBe(meadowSprites);
    expect(await originalCanvas.evaluate((c) => c.isConnected)).toBe(true);
    expect(await camera()).toEqual(initialCamera);

    await grass.click();
    await expect.poll(clumps).toBe(0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expand.click();
    await expect(grass).toBeChecked();
    await expect(stone).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Soil' })).not.toBeChecked();
    await expect.poll(clumps, { timeout: 10_000 }).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'low', exact: true }).click();
    await expect(grass).toBeDisabled({ timeout: 10_000 });
    await expect(stone).toBeDisabled();
    await expect.poll(details).toBeUndefined();
    await expect.poll(clumps).toBe(0);
});
