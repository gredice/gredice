import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page } from '@playwright/test';
import { AutumnShrubFixture } from '../../../packages/game/tests/AutumnShrubFixture';
import type { AutumnShrubReviewCase } from '../../../packages/game/tests/autumnShrubReviewCases';
import { captureAnimatedDecoration } from './autumnDecorationCapture';

const stages: Record<AutumnShrubReviewCase, string[]> = {
    summer: ['full'],
    earlyAutumn: ['full'],
    autumn: ['full'],
    lateAutumn: ['thinning', 'sparse'],
    winter: ['bare'],
    springBuds: ['sparse'],
    spring: ['thinning'],
    springFull: ['full'],
    disabled: ['full'],
    rain: ['full'],
    snow: ['bare'],
};

async function checkShrubs(
    fixture: Locator,
    page: Page,
    scenario: AutumnShrubReviewCase,
    rotation: number,
) {
    await expect(fixture).toHaveAttribute('data-ready', /.+/);
    const data: {
        rainDrops: number;
        shrubs: {
            id: string;
            stage: string;
            foliage: { name: string; color: string; materialId: string }[];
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
            gold: string;
            russet: string;
            goldHasVertexColors: boolean;
            bush: string;
            bushBranches: string;
        };
        legacyBushStage: string;
        legacyBushColors: string[];
    } = JSON.parse((await fixture.getAttribute('data-ready')) ?? '{}');
    expect(data.shrubs).toHaveLength(3);
    if (scenario === 'rain') expect(data.rainDrops).toBeGreaterThan(0);
    // The cached GLTF keeps the autumn gold and orange role albedos.
    expect(data.cached.gold).toBe('987f25');
    expect(data.cached.russet).toBe('944523');
    expect(data.cached.goldHasVertexColors).toBe(false);
    // The reference bush retains a sparse crown in winter. Its white
    // vertex-coloured sprigs give way to the branch mesh as it thins.
    const bushStages = stages[scenario].map((stage) =>
        stage === 'bare' ? 'sparse' : stage,
    );
    expect(bushStages).toContain(data.legacyBushStage);
    expect(data.legacyBushColors.sort()).toEqual(
        data.legacyBushStage === 'full'
            ? ['ffffff', 'ffffff']
            : [data.cached.bushBranches, 'ffffff'],
    );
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
        expect(shrub.height).toBeGreaterThan(0.55);
        expect(shrub.height).toBeLessThanOrEqual(0.72);
        expect(shrub.width).toBeLessThanOrEqual(0.9);
        expect(shrub.depth).toBeLessThanOrEqual(0.9);
        expect(shrub.foliage).toHaveLength(shrub.stage === 'bare' ? 0 : 2);
        if (disabled || scenario === 'summer') {
            // Both masses share the summer canopy role albedo.
            expect(shrub.foliage.map((part) => part.color)).toEqual([
                '#30712c',
                '#30712c',
            ]);
        } else if (scenario.startsWith('spring')) {
            // Spring leaves share one fresh green, leaning toward the spring
            // green role until the end of spring.
            const [gold, russet] = shrub.foliage.map((part) => part.color);
            expect(gold).toBe(russet);
            expect(gold).toMatch(/^#[3-5][0-9a-f][7-8][0-9a-f][2-3][0-9a-f]$/);
        } else if (scenario === 'autumn') {
            expect(shrub.foliage.map((part) => part.color)).not.toContain(
                '#30712c',
            );
        }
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
        test(`autumn shrub ${night ? 'night' : 'day'} ${rotation}`, async ({
            mount,
            page,
        }) => {
            const errors: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            const fixture = await mount(
                <AutumnShrubFixture rotation={rotation} night={night} />,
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
    test(`autumn shrub ${scenario} contract`, async ({ mount, page }) => {
        const fixture = await mount(
            <AutumnShrubFixture rotation={0} scenario={scenario} />,
        );
        await checkShrubs(fixture, page, scenario, 0);
        if (scenario === 'rain' || scenario === 'snow') {
            await captureAnimatedDecoration(fixture, `${scenario}.png`);
        } else {
            await expect(fixture).toHaveScreenshot(`${scenario}.png`);
        }
    });
}

test('autumn shrub stays readable on a small low-quality canvas', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<AutumnShrubFixture rotation={0} small />);
    await checkShrubs(fixture, page, 'autumn', 0);
    await expect(fixture).toHaveScreenshot('small.png');
});

test('autumn shrub and bush follow the shared clock and disable toggles without changing cached assets', async ({
    mount,
    page,
}) => {
    const fixture = await mount(
        <AutumnShrubFixture rotation={0} scenario="summer" />,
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
            <AutumnShrubFixture rotation={0} scenario={scenario} />,
        );
        expect(await checkShrubs(fixture, page, scenario, 0)).toEqual(initial);
    }
});
