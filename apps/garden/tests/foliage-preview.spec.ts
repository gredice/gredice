import { expect, test } from '@playwright/test';
import { webglLaunchOptions } from '../playwright/webgl';

type FoliageScene = {
    getObjectByName(name: string):
        | {
              geometry: { hasAttribute(name: string): boolean };
              castShadow: boolean;
              receiveShadow: boolean;
          }
        | undefined;
};

declare global {
    interface Window {
        __foliageScenes: FoliageScene[];
    }
}

test.use({
    launchOptions: webglLaunchOptions,
    viewport: { width: 390, height: 844 },
});

test('the foliage picker changes geometry on the same canvas and restores the current look', async ({
    page,
}) => {
    test.setTimeout(60_000);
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
    const foldedSunflower = () =>
        page.evaluate(() => {
            for (const scene of window.__foliageScenes) {
                const leaf = scene.getObjectByName('Sunflower_Leaves');
                if (leaf?.castShadow && leaf.receiveShadow)
                    return leaf.geometry.hasAttribute('color');
            }
            return null;
        });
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
    const triangles = () =>
        page.evaluate(
            () => window.__grediceGameProfile?.rendererTriangles ?? 0,
        );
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
    await expect.poll(triangles).toBeGreaterThan(0);
    const current = await triangles();
    await option('C · Lush').click();
    await expect.poll(triangles, { timeout: 10_000 }).toBeGreaterThan(current);
    const lush = await triangles();
    await option('Current').click();
    await expect.poll(triangles, { timeout: 10_000 }).toBeLessThan(lush);
    expect(await camera()).toEqual(original);
    expect(await canvas.evaluate((node) => node.isConnected)).toBe(true);
});
