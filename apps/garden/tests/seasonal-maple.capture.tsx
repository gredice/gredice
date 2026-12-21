import type { Locator, Page } from '@playwright/test';
import release from '../../../docs/seasonal-maple-2026/release-manifest.json' with {
    type: 'json',
};
import type { AutumnShrubReviewCase } from '../../../packages/game/tests/autumnShrubReviewCases';
import { SeasonalMapleFixture } from '../../../packages/game/tests/SeasonalMapleFixture';
import { captureAnimatedDecoration } from './autumnDecorationCapture';
import { expect, test } from './webglSnapshotTest';

const stages: Record<AutumnShrubReviewCase, string[]> = {
    summer: ['full'],
    earlyAutumn: ['full'],
    autumn: ['full'],
    lateAutumn: ['thinning', 'sparse'],
    winter: ['sparse'],
    springBuds: ['sparse'],
    spring: ['thinning'],
    springFull: ['full'],
    disabled: ['full'],
    rain: ['full'],
    snow: ['sparse'],
};

const meshes = release.models[0].trianglesByMesh;
const trianglesByStage: Record<string, number> = {
    full: release.overview.trianglesByMesh.SeasonalMaple_Full,
    thinning: meshes.SeasonalMaple_Thinning,
    sparse: meshes.SeasonalMaple_Sparse,
};
const mapleSources = ['shrub-ground', 'shrub-table'];
const springColors: Partial<Record<AutumnShrubReviewCase, string>> = {
    springBuds: '417930',
    spring: '417930',
    springFull: '3c772f',
};

async function checkShrubs(
    fixture: Locator,
    page: Page,
    scenario: AutumnShrubReviewCase,
    rotation: number,
) {
    await expect(fixture).toHaveAttribute('data-ready', /.+/);
    const data: {
        sourceIds: string[];
        rainDrops: number;
        shrubs: {
            id: string;
            stage: string;
            foliage: {
                name: string;
                color: string;
                colors: number[];
                firstColor: string;
                triangles: number;
                materialId: string;
            }[];
            snow: number;
            wetOverlays: number;
            rotation: number;
            minY: number;
            height: number;
            width: number;
            depth: number;
            x: number;
            y: number;
        }[];
        cached: {
            leafColor: string;
            hasVertexColors: boolean;
            bush: string;
        };
        legacyBushColors: string[];
    } = JSON.parse((await fixture.getAttribute('data-ready')) ?? '{}');
    expect(data.shrubs).toHaveLength(3);
    // The control bush registers independently of the global weather toggle.
    expect(data.sourceIds).toEqual(
        scenario === 'disabled'
            ? ['legacy-bush']
            : ['legacy-bush', ...mapleSources],
    );
    if (scenario === 'rain') expect(data.rainDrops).toBeGreaterThan(0);
    if (scenario === 'disabled') expect(data.rainDrops).toBe(0);
    expect(data.cached.leafColor).toBe('30712c');
    expect(data.cached.hasVertexColors).toBe(false);
    // The bush replaces its sprigs with exposed branches while sparse.
    expect(data.legacyBushColors).toEqual([
        'ffffff',
        stages[scenario].includes('full') ? 'ffffff' : '6d432d',
    ]);
    const ownedMaterials = data.shrubs.flatMap((shrub) =>
        shrub.foliage.map((part) => part.materialId),
    );
    expect(new Set(ownedMaterials).size).toBe(ownedMaterials.length);
    for (const shrub of data.shrubs) {
        const disabled =
            shrub.id === 'shrub-disabled' || scenario === 'disabled';
        expect(disabled ? ['full'] : stages[scenario]).toContain(shrub.stage);
        expect(shrub.rotation).toBeCloseTo((rotation * Math.PI) / 2, 5);
        expect(shrub.minY).toBeCloseTo(
            shrub.id === 'shrub-table' ? 1.07 : 0.4,
            3,
        );
        expect(shrub.height).toBeGreaterThan(1.5);
        expect(shrub.height).toBeLessThanOrEqual(1.81);
        expect(shrub.width).toBeLessThanOrEqual(0.9);
        expect(shrub.depth).toBeLessThanOrEqual(0.9);
        expect(shrub.foliage).toHaveLength(1);
        const colors = shrub.foliage[0].colors;
        expect(colors.length).toBeGreaterThan(0);
        const flowering = !disabled && scenario.startsWith('spring');
        const extraTriangles =
            shrub.foliage[0].triangles - trianglesByStage[shrub.stage];
        const blossoms = extraTriangles / meshes.SeasonalMaple_Blossom;
        if (flowering) {
            expect(Number.isInteger(blossoms)).toBe(true);
            expect(blossoms).toBeGreaterThan(0);
            expect(blossoms).toBeLessThanOrEqual(14);
        } else {
            expect(extraTriangles).toBe(0);
        }
        if (
            disabled ||
            scenario === 'summer' ||
            scenario.startsWith('spring')
        ) {
            expect(shrub.foliage[0].firstColor).toBe(
                disabled
                    ? data.cached.leafColor
                    : (springColors[scenario] ?? data.cached.leafColor),
            );
            // Each appended flower is a fan with one centre and one rim
            // vertex per triangle. All the preceding leaves stay uniform.
            const leafValues =
                colors.length -
                blossoms * (meshes.SeasonalMaple_Blossom + 1) * 3;
            expect(leafValues).toBeGreaterThan(0);
            expect(
                colors
                    .slice(0, leafValues)
                    .every((value, index) => value === colors[index % 3]),
            ).toBe(true);
            if (flowering)
                expect(
                    colors
                        .slice(leafValues)
                        .some(
                            (red, i, rgb) =>
                                i % 3 === 0 &&
                                red > rgb[i + 2] &&
                                rgb[i + 2] > rgb[i + 1],
                        ),
                ).toBe(true);
        }
        if (scenario === 'autumn' && !disabled)
            expect(new Set(colors).size).toBeGreaterThan(3);
        expect(shrub.wetOverlays).toBe(0);
        if (disabled) expect(shrub.snow).toBe(0);
        if (scenario === 'snow' && !disabled)
            expect(shrub.snow).toBeGreaterThan(0);
        await fixture
            .locator('canvas')
            .click({ position: { x: shrub.x, y: shrub.y } });
        await expect(fixture).toHaveAttribute('data-hit', shrub.id);
    }
    await page.getByRole('button', { name: 'Pregledaj rajčicu' }).click();
    return data.cached;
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

for (const night of [false, true]) {
    for (const rotation of [0, 1, 2, 3]) {
        test(`seasonal maple ${night ? 'night' : 'day'} ${rotation}`, async ({
            mount,
            page,
        }) => {
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            const fixture = await mount(
                <SeasonalMapleFixture rotation={rotation} night={night} />,
            );
            await checkShrubs(fixture, page, 'autumn', rotation);
            await expect(fixture).toHaveAttribute('data-plant-clicks', '1');
            await expect(fixture).toHaveScreenshot(
                `${night ? 'night' : 'day'}-${rotation}.png`,
                { maxDiffPixels: 0 },
            );
            expect(errors).toEqual([]);
        });
    }
}

for (const scenario of [
    'summer',
    'earlyAutumn',
    'lateAutumn',
    'winter',
    'springBuds',
    'spring',
    'springFull',
    'disabled',
    'rain',
    'snow',
] satisfies AutumnShrubReviewCase[]) {
    test(`seasonal maple ${scenario} contract`, async ({ mount, page }) => {
        const fixture = await mount(
            <SeasonalMapleFixture rotation={0} scenario={scenario} />,
        );
        await checkShrubs(fixture, page, scenario, 0);
        if (scenario === 'rain' || scenario === 'snow') {
            await captureAnimatedDecoration(fixture, `${scenario}.png`);
        } else {
            await expect(fixture).toHaveScreenshot(`${scenario}.png`);
        }
    });
}

test('seasonal maple stays readable on a small low-quality canvas', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<SeasonalMapleFixture rotation={0} small />);
    await checkShrubs(fixture, page, 'autumn', 0);
    await expect(fixture).toHaveScreenshot('small.png');
});

test('seasonal maple follows shared clock and disable toggles without changing cached maple or bush assets', async ({
    mount,
    page,
}) => {
    const fixture = await mount(
        <SeasonalMapleFixture rotation={0} scenario="summer" />,
    );
    const initial = await checkShrubs(fixture, page, 'summer', 0);
    for (const scenario of [
        'autumn',
        'winter',
        'springBuds',
        'spring',
        'springFull',
        'disabled',
        'winter',
        'summer',
    ] satisfies AutumnShrubReviewCase[]) {
        await fixture.update(
            <SeasonalMapleFixture rotation={0} scenario={scenario} />,
        );
        expect(await checkShrubs(fixture, page, scenario, 0)).toEqual(initial);
    }
});

for (const [scenario, small] of [
    ['autumn', false],
    ['autumn', true],
    ['springFull', false],
    ['springFull', true],
] as const)
    test(`seasonal maple dense mixed grove ${small ? 'low' : 'high'} ${scenario}`, async ({
        mount,
    }) => {
        const fixture = await mount(
            <SeasonalMapleFixture
                rotation={0}
                scenario={scenario}
                dense
                small={small}
            />,
        );
        await expect(fixture).toHaveAttribute('data-ready', /.+/);
        const data: {
            sourceIds: string[];
            shrubs: { foliage: { triangles: number }[] }[];
            leaves: number;
            frameCosts: { draws: number; triangles: number }[];
        } = JSON.parse((await fixture.getAttribute('data-ready')) ?? '{}');
        expect(data.sourceIds).toHaveLength(64 + mapleSources.length + 1);
        expect(data.sourceIds).toEqual(
            expect.arrayContaining(['legacy-bush', ...mapleSources]),
        );
        expect(data.sourceIds).not.toContain('shrub-disabled');
        if (scenario === 'springFull') {
            expect(data.leaves).toBe(0);
            expect(data.shrubs[0].foliage[0].triangles).toBeGreaterThan(
                trianglesByStage.full,
            );
        } else {
            expect(data.leaves).toBeGreaterThan(0);
            expect(data.leaves).toBeLessThanOrEqual(small ? 24 : 160);
        }
        const { frameCosts } = data;
        expect(frameCosts).toHaveLength(20);
        const peakDraws = Math.max(...frameCosts.map((frame) => frame.draws));
        const peakTriangles = Math.max(
            ...frameCosts.map((frame) => frame.triangles),
        );
        const settled = frameCosts.slice(-5);
        console.log(
            'Dense mixed grove',
            scenario,
            small ? 'low' : 'high',
            JSON.stringify({
                sources: data.sourceIds.length,
                leaves: data.leaves,
                peakDraws,
                peakTriangles,
                settled,
            }),
        );
        expect(peakDraws).toBeLessThan(400);
        expect(peakTriangles).toBeLessThan(155_000);
        for (const frame of settled) expect(frame.triangles).toBeGreaterThan(0);
    });
