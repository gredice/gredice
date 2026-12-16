import type { Locator, Page } from '@playwright/test';
import release from '../../../docs/woodland-arrangements-2026/release-manifest.json' with {
    type: 'json',
};
import { WoodlandArrangementsFixture } from '../../../packages/game/tests/WoodlandArrangementsFixture';
import { captureAnimatedDecoration } from './autumnDecorationCapture';
import { expect, test } from './webglSnapshotTest';

async function checkClusters(
    fixture: Locator,
    page: Page,
    rotation: number,
    weather = '',
    raised = false,
) {
    await expect(fixture).toHaveAttribute('data-ready', /.+/);
    const data: {
        rainDrops: number;
        cropMeshes: number;
        clusters: {
            id: string;
            rotation: number;
            minY: number;
            height: number;
            width: number;
            depth: number;
            materialId: string;
            anchor: number[];
            vertexColors: boolean;
            colorCount: number;
            triangles: number;
            snow: number;
            wetOverlays: number;
            x: number;
            y: number;
        }[];
    } = JSON.parse((await fixture.getAttribute('data-ready')) ?? '{}');
    expect(data.cropMeshes).toBeGreaterThan(0);
    if (weather === 'rain') expect(data.rainDrops).toBeGreaterThan(0);
    expect(data.clusters).toHaveLength(3);
    expect(new Set(data.clusters.map((item) => item.materialId)).size).toBe(3);
    for (const item of data.clusters) {
        expect(item.vertexColors).toBe(true);
        expect(item.colorCount).toBeGreaterThan(0);
        const model =
            item.id === 'acorns'
                ? 'WoodlandAcorns'
                : item.id === 'conkers'
                  ? 'WoodlandConkers'
                  : 'WoodlandMushroomBasket';
        expect(item.triangles).toBe(
            release.models.find((entry) => entry.name === model)?.triangles,
        );
        expect(item.anchor).toEqual(
            item.id === 'acorns'
                ? [0, 0.34, -0.13]
                : item.id === 'conkers'
                  ? [-0.02, 0.235, -0.13]
                  : [0, 0.49, -0.13],
        );
        expect(item.rotation).toBeCloseTo((rotation * Math.PI) / 2, 5);
        expect(item.minY).toBeCloseTo(raised ? 1.07 : 0.4, 3);
        expect(item.height).toBeGreaterThan(
            item.id === 'acorns' ? 0.33 : item.id === 'conkers' ? 0.2 : 0.62,
        );
        expect(item.height).toBeLessThanOrEqual(
            item.id === 'acorns' ? 0.35 : item.id === 'conkers' ? 0.25 : 0.65,
        );
        expect(item.width).toBeLessThanOrEqual(0.9);
        expect(item.depth).toBeLessThanOrEqual(0.9);
        expect(item.wetOverlays).toBe(0);
        if (weather === 'snow') expect(item.snow).toBeGreaterThan(0);
        await fixture
            .locator('canvas')
            .click({ position: { x: item.x, y: item.y } });
        await expect(fixture).toHaveAttribute('data-hit', item.id);
    }
    await page.getByRole('button', { name: 'Pregledaj rajčicu' }).click();
    await expect(fixture).toHaveAttribute('data-plant-clicks', '1');
}

test.beforeEach(async ({ page }) => {
    page.on('pageerror', (error) => console.error(error.stack));
    await page.route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (
            !['localhost', '127.0.0.1'].includes(url.hostname) ||
            !['GET', 'HEAD'].includes(request.method())
        )
            return route.abort();
        return route.continue();
    });
});

for (const light of ['day', 'night'] satisfies ('day' | 'night')[]) {
    for (const rotation of [0, 1, 2, 3]) {
        test(`woodland arrangements ${light} ${rotation}`, async ({
            mount,
            page,
        }) => {
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            const fixture = await mount(
                <WoodlandArrangementsFixture
                    rotation={rotation}
                    light={light}
                />,
            );
            await checkClusters(fixture, page, rotation);
            await expect(fixture).toHaveScreenshot(`${light}-${rotation}.png`, {
                // Bound the platform-specific rasterization of the crop HUD label.
                maxDiffPixels: 250,
            });
            expect(errors).toEqual([]);
        });
    }
}
for (const light of ['cloudy', 'dusk', 'rain', 'snow'] satisfies (
    | 'cloudy'
    | 'dusk'
    | 'rain'
    | 'snow'
)[]) {
    test(`woodland arrangements ${light}`, async ({ mount, page }) => {
        const fixture = await mount(
            <WoodlandArrangementsFixture rotation={0} light={light} />,
        );
        await checkClusters(fixture, page, 0, light);
        if (light === 'rain' || light === 'snow') {
            await captureAnimatedDecoration(fixture, `${light}.png`);
        } else {
            await expect(fixture).toHaveScreenshot(`${light}.png`, {
                maxDiffPixels: 250,
            });
        }
    });
}
test('woodland arrangements small low-quality canvas', async ({
    mount,
    page,
}) => {
    const fixture = await mount(
        <WoodlandArrangementsFixture rotation={0} light="cloudy" small />,
    );
    await checkClusters(fixture, page, 0);
    await expect(fixture).toHaveScreenshot('small.png', { maxDiffPixels: 250 });
});

for (const rotation of [0, 1, 2, 3]) {
    test(`woodland arrangements raised supports ${rotation}`, async ({
        mount,
        page,
    }) => {
        const fixture = await mount(
            <WoodlandArrangementsFixture rotation={rotation} raised />,
        );
        await checkClusters(fixture, page, rotation, '', true);
    });
}
