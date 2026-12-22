import { expect, type Page, test } from '@playwright/test';
import { webglLaunchOptions } from '../playwright/webgl';

type FoliageMesh = {
    geometry: {
        hasAttribute(name: string): boolean;
        attributes: { position: { count: number } };
        index?: { count: number } | null;
    };
    castShadow: boolean;
    receiveShadow: boolean;
};

type FoliageScene = {
    getObjectByName(name: string): FoliageMesh | undefined;
    traverseVisible(
        visit: (node: Partial<FoliageMesh> & { name: string }) => void,
    ): void;
};

declare global {
    interface Window {
        __foliageScenes: FoliageScene[];
    }
}

test.describe.configure({ timeout: 60_000 });

test.use({
    launchOptions: webglLaunchOptions,
    viewport: { width: 390, height: 844 },
});

test.beforeEach(async ({ page }) => {
    // Observe the actual placed plant, independent of the trees' triangle
    // counts and any other props still arriving in the comparison garden.
    await page.addInitScript(() => {
        window.__foliageScenes = [];
        const hook = new EventTarget();
        hook.addEventListener('observe', (event) => {
            if (event instanceof CustomEvent && event.detail?.isScene)
                window.__foliageScenes.push(event.detail);
        });
        Reflect.set(window, '__THREE_DEVTOOLS__', hook);
    });
});

function foldedLeaves(page: Page) {
    return page.evaluate(() => {
        for (const scene of window.__foliageScenes) {
            const leaf = scene.getObjectByName('Sunflower_Leaves');
            if (leaf?.castShadow && leaf.receiveShadow)
                return leaf.geometry.hasAttribute('color');
        }
        return null;
    });
}

test('panning at fixed zoom keeps both pine variants detailed through Adaptive High', async ({
    page,
}) => {
    await page.goto(
        '/debug/profile/game?mode=details&profile=foliage&quality=high&zoom=165&cameraProfile=1&adaptiveHigh=1&date=2026-06-15&trees=1&renderer=webgl',
        { waitUntil: 'domcontentloaded' },
    );
    const pines = () =>
        page.evaluate(() => {
            const counts: number[] = [];
            for (const scene of window.__foliageScenes)
                scene.traverseVisible((mesh) => {
                    if (
                        mesh.name.includes(':Pine:') &&
                        mesh.castShadow &&
                        mesh.receiveShadow &&
                        mesh.geometry?.index
                    )
                        counts.push(mesh.geometry.index.count);
                });
            return counts.sort((a, b) => a - b);
        });
    await page.waitForFunction(
        () => window.__grediceGameProfile?.adaptiveHighProfileControlEnabled,
    );
    await page.evaluate(() =>
        window.dispatchEvent(
            new CustomEvent('gredice:adaptive-high-profile-control', {
                detail: { action: 'start' },
            }),
        ),
    );
    await expect
        .poll(async () => new Set(await pines()).size, { timeout: 25_000 })
        .toBe(2);
    const before = await pines();
    // Keep the zoom constant while the governor lowers render resolution.
    await page.waitForFunction(
        () => {
            const x = Math.sin(performance.now() / 500);
            window.dispatchEvent(
                new CustomEvent('gredice:game-profile-camera-restore-command', {
                    detail: {
                        position: [x - 100, 100, -100],
                        target: [x, 0, 0],
                        zoom: 165,
                    },
                }),
            );
            window.dispatchEvent(
                new CustomEvent('gredice:adaptive-high-profile-control', {
                    detail: {
                        action: 'sample',
                        normalizedLoad: 2,
                        source: 'frame',
                    },
                }),
            );
            return window.__grediceGameProfile?.adaptiveHighLevel === 3;
        },
        undefined,
        { polling: 120, timeout: 25_000 },
    );
    await page.waitForFunction(
        () =>
            window.__grediceGameProfile?.adaptiveHighInteractionActive ===
            false,
    );
    expect(await pines()).toEqual(before);
});

test('the foliage picker changes geometry on the same canvas and restores the current look', async ({
    page,
}) => {
    const foldedSunflower = () => foldedLeaves(page);
    await page.goto(
        '/debug/profile/game?mode=details&profile=foliage&quality=medium&zoom=110&controls=1&cameraProfile=1&date=2026-06-15&meadow=1&foliage=layers',
        { waitUntil: 'domcontentloaded' },
    );
    const picker = page.getByRole('group', { name: 'Foliage preview' });
    const option = (name: string) => picker.getByRole('button', { name });
    await expect(option('B · Layers')).toHaveAttribute('aria-pressed', 'true', {
        timeout: 25_000,
    });
    await expect
        .poll(
            () =>
                page.evaluate(
                    () => window.__grediceGameProfile?.meadowVisibleClumps,
                ),
            { timeout: 25_000 },
        )
        .toBeGreaterThan(0);
    const canvas = await page
        .locator('canvas[data-garden-scene-lifecycle="interaction-ready"]')
        .elementHandle();
    const camera = () =>
        page.evaluate(() => window.__grediceGameProfile?.gameCameraSnapshot);
    // Compare the actual canopy buffer. Total frame triangles fluctuate as
    // unrelated props stream in, change LOD and complete their fades.
    const canopyVertices = () =>
        page.evaluate(() => {
            for (const scene of window.__foliageScenes) {
                const mesh = scene.getObjectByName('SeasonalMaple_Canopy');
                if (mesh) return mesh.geometry.attributes.position.count;
            }
            return 0;
        });
    await expect.poll(camera).toBeDefined();
    await expect.poll(foldedSunflower).toBe(false);
    const original = await camera();
    const clusters = option('D · Clusters');
    await expect(clusters).toBeInViewport({ ratio: 1 });
    await clusters.click();
    await expect(clusters).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/foliage=clusters/);
    await expect.poll(foldedSunflower).toBe(true);
    await option('A · Sprigs').click();
    await expect(option('A · Sprigs')).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/foliage=sprigs/);
    await option('Current').click();
    await expect(option('Current')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(foldedSunflower).toBe(false);
    await expect.poll(canopyVertices).toBeGreaterThan(0);
    const current = await canopyVertices();
    await option('C · Lush').click();
    await expect
        .poll(canopyVertices, { timeout: 10_000 })
        .toBeGreaterThan(current);
    await option('Current').click();
    await expect.poll(canopyVertices, { timeout: 10_000 }).toBe(current);
    expect(await camera()).toEqual(original);
    expect(await canvas.evaluate((node) => node.isConnected)).toBe(true);
});

for (const [date, stage] of [
    ['2026-11-09', 'Thinning'],
    ['2026-11-27', 'Sparse'],
]) {
    test(`${stage} autumn crowns use clusters by default, including batched trees and bushes`, async ({
        page,
    }) => {
        await page.goto(
            `/debug/profile/game?mode=details&profile=foliage&quality=high&zoom=125&controls=1&date=${date}`,
            { waitUntil: 'domcontentloaded' },
        );
        const picker = page.getByRole('group', { name: 'Foliage preview' });
        const option = (name: string) => picker.getByRole('button', { name });
        const crowns = [
            'Tree:canopy:',
            'Bush:canopy:',
            'SeasonalMaple_Canopy',
            `AutumnShrub_${stage}Gold`,
            `AutumnShrub_${stage}Russet`,
        ];
        const vertices = () =>
            page.evaluate((names) => {
                const counts = names.map(() => 0);
                for (const scene of window.__foliageScenes) {
                    scene.traverseVisible((node) => {
                        if (
                            !node.geometry ||
                            !node.castShadow ||
                            !node.receiveShadow
                        )
                            return;
                        const index = names.findIndex((key) =>
                            node.name.includes(key),
                        );
                        if (index >= 0)
                            counts[index] = Math.max(
                                counts[index],
                                node.geometry.attributes.position.count,
                            );
                    });
                }
                return counts;
            }, crowns);
        await expect
            .poll(async () => Math.min(...(await vertices())), {
                timeout: 25_000,
            })
            .toBeGreaterThan(0);
        await expect(option('Current')).toHaveAttribute('aria-pressed', 'true');
        const current = await vertices();
        await option('A · Sprigs').click();
        // The sparse shrub is fallen foliage on the ground. Only live crowns
        // switch geometry when comparing the different leaf styles.
        await expect
            .poll(async () => {
                const counts = await vertices();
                if (counts.includes(0)) return [];
                return crowns.filter((_, i) => counts[i] !== current[i]);
            })
            .toEqual(
                crowns.filter((name) => !name.startsWith('AutumnShrub_Sparse')),
            );
        await option('D · Clusters').click();
        await expect(option('D · Clusters')).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        await expect.poll(vertices).toEqual(current);
        await option('Current').click();
        await expect(option('Current')).toHaveAttribute('aria-pressed', 'true');
        await expect.poll(vertices).toEqual(current);
    });
}

test('expanded HUD compares trees and leaves while keeping the detailed sunflower head', async ({
    page,
}) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 560, height: 560 });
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
    await page.goto(
        '/debug/profile/game?mode=details&profile=foliage&quality=high&zoom=125&controls=1&cameraProfile=1&date=2026-06-15&legend=0&debugHud=1&trees=0&plants=1&sunflower=0',
        { waitUntil: 'domcontentloaded' },
    );
    const expand = page.getByTitle('Expand', { exact: true }).first();
    const canvas = await page
        .locator('canvas[data-garden-scene-lifecycle="interaction-ready"]')
        .elementHandle({ timeout: 30000 });
    const camera = () =>
        page.evaluate(() => window.__grediceGameProfile?.gameCameraSnapshot);
    const head = () =>
        page.evaluate(() => {
            for (const scene of window.__foliageScenes) {
                const bloom = scene.getObjectByName('Sunflower_Head');
                if (
                    bloom?.castShadow &&
                    bloom.receiveShadow &&
                    bloom.geometry.hasAttribute('uv')
                )
                    return 'detailed';
                if (scene.getObjectByName('Sunflower_Seeds')) return 'original';
            }
            return null;
        });
    await expect.poll(head).toBe('detailed');
    await expect.poll(() => foldedLeaves(page)).toBe(true);
    const initial = await camera();
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expand.click();
    const toggle = (name: string) =>
        page.getByRole('switch', { name, exact: true });
    const trees = toggle('Trees & shrubs');
    const leaves = toggle('Plant leaves');
    const flower = toggle('Sunflower head');
    await expect(leaves).toBeChecked();
    await expect(trees).not.toBeChecked();
    await expect(flower).toHaveCount(0);
    await expect(leaves).toBeEnabled({ timeout: 10000 });
    await leaves.click();
    await expect(
        page.getByRole('region', { name: 'Last scene FPS' }),
    ).toContainText('Plant leaves on');
    await expect.poll(() => foldedLeaves(page)).toBe(false);
    await trees.click();
    await expect(trees).toBeChecked();
    await expect.poll(head).toBe('detailed');
    await page.getByTitle('Collapse', { exact: true }).first().click();
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expand.click();
    await expect(flower).toHaveCount(0);
    await expect.poll(head).toBe('detailed');
    await expect(leaves).not.toBeChecked();
    await expect(trees).toBeChecked();
    expect(await camera()).toEqual(initial);
    expect(await canvas.evaluate((node) => node.isConnected)).toBe(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expand.click({ timeout: 25000 });
    await expect(leaves).toBeChecked();
    await expect(trees).not.toBeChecked();
    await expect(flower).toHaveCount(0);
    await expect.poll(head, { timeout: 25_000 }).toBe('detailed');
});
