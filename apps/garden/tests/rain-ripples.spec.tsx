import { RainRippleFixture } from '../../../packages/game/tests/RainRippleFixture';
import { settledSample } from './rippleSamples';
import { settleWebglScene } from './webglCapture';
import { expect as baseExpect, snapshotTest, test } from './webglComponentTest';

// Shared weather eases per rendered frame (at most 64 ms of easing each), so
// the ground needs about 17 frames to turn fully wet, and software WebGL
// beside other tests can take seconds a frame. Waits allow for that.
const expect = baseExpect.configure({ timeout: 60_000 });
test.setTimeout(180_000);

snapshotTest(
    'frozen ripples repeat across remounts and change with the shared clock',
    async ({ mount, page }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        const fixture = await mount(<RainRippleFixture />);
        await expect
            .poll(
                async () =>
                    JSON.parse(
                        (await fixture.getAttribute('data-sample')) ?? '{}',
                    ).wetness,
            )
            .toBeGreaterThanOrEqual(0.995);
        const first = JSON.parse(
            (await fixture.getAttribute('data-sample')) ?? '{}',
        );
        expect(first.count).toBe(48);
        expect(first.time).toBe(12);
        expect(
            await page.evaluate(
                () =>
                    window.__grediceGameProfile?.runtimeFrameLoop
                        ?.renderLeaseOwners,
            ),
        ).not.toContain('rain-ripples');
        // Screenshots hold a still scene: the probe's render lease and the last
        // of the wetness easing would otherwise queue software-rendered frames
        // ahead of the capture.
        await fixture.update(<RainRippleFixture capture />);
        await settleWebglScene(page);
        await expect(page.locator('canvas')).toHaveScreenshot(
            'rain-ripples-high.png',
            { maxDiffPixelRatio: 0.005 },
        );
        await fixture.update(<RainRippleFixture mounted={false} />);
        await expect
            .poll(
                async () =>
                    JSON.parse(
                        (await fixture.getAttribute('data-sample')) ?? '{}',
                    ).count,
            )
            .toBe(0);
        await fixture.update(<RainRippleFixture />);
        await expect
            .poll(
                async () =>
                    JSON.parse(
                        (await fixture.getAttribute('data-sample')) ?? '{}',
                    ).count,
            )
            .toBe(48);
        const remounted = JSON.parse(
            (await fixture.getAttribute('data-sample')) ?? '{}',
        );
        expect(remounted.matrices).toEqual(first.matrices);
        expect(remounted.seeds).toEqual(first.seeds);
        await fixture.update(<RainRippleFixture capture />);
        await settleWebglScene(page);
        await expect(page.locator('canvas')).toHaveScreenshot(
            'rain-ripples-high.png',
            { maxDiffPixelRatio: 0.005 },
        );
        await fixture.update(<RainRippleFixture fixedTime={12.5} />);
        await expect
            .poll(
                async () =>
                    JSON.parse(
                        (await fixture.getAttribute('data-sample')) ?? '{}',
                    ).time,
            )
            .toBe(12.5);
        expect(
            errors.filter((error) => /shader|WebGL|RainRipple/.test(error)),
        ).toEqual([]);
    },
);

test('rain ripples follow wetness, snow, quality and weather preferences', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<RainRippleFixture />);
    const count = async () =>
        JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}').count;
    await expect.poll(count).toBe(48);
    await fixture.update(<RainRippleFixture tier="medium" />);
    await expect.poll(count).toBe(24);
    for (const props of [
        { tier: 'low' },
        { rain: 0 },
        { rain: 0.4 },
        { snow: 0.1 },
        { snow: 1 },
        { disabled: true },
    ] as const) {
        await fixture.update(<RainRippleFixture {...props} />);
        await expect.poll(count).toBe(0);
    }
    await fixture.update(<RainRippleFixture />);
    await expect.poll(count).toBe(48);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(count).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(count).toBe(48);
    await fixture.update(<RainRippleFixture rain={0.8} />);
    await expect
        .poll(
            async () =>
                JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}')
                    .wetness,
        )
        .toBeCloseTo(0.8, 2);
    expect(
        JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}').puddles,
    ).toBeCloseTo((0.8 - 0.66) / 0.34);
});

test('live ripples suspend offscreen and release their lease on unmount', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<RainRippleFixture live precipitation />);
    await expect
        .poll(() =>
            page.evaluate(() => window.__grediceGameProfile?.rainRippleCount),
        )
        .toBe(48);
    await fixture.evaluate((element) => {
        element.style.marginTop = '3000px';
    });
    await expect
        .poll(() =>
            page.evaluate(() => window.__grediceGameProfile?.rainRippleCount),
        )
        .toBe(0);
    await fixture.evaluate((element) => {
        element.style.marginTop = '0px';
    });
    await expect
        .poll(() =>
            page.evaluate(() => window.__grediceGameProfile?.rainRippleCount),
        )
        .toBe(48);
    expect(
        await page.evaluate(
            () =>
                window.__grediceGameProfile?.runtimeFrameLoop
                    ?.renderLeaseOwners,
        ),
    ).toContain('rain-ripples');
    await fixture.update(
        <RainRippleFixture live precipitation mounted={false} />,
    );
    await expect
        .poll(() =>
            page.evaluate(() => window.__grediceGameProfile?.rainRippleCount),
        )
        .toBe(0);
    await expect
        .poll(() =>
            page.evaluate(
                () => window.__grediceGameProfile?.rainRippleCapacity,
            ),
        )
        .toBe(0);
    expect(
        await page.evaluate(
            () =>
                window.__grediceGameProfile?.runtimeFrameLoop
                    ?.renderLeaseOwners,
        ),
    ).not.toContain('rain-ripples');
});

for (const date of ['summer', 'winter'] as const) {
    test(`rain ripples use shared weather at a frozen ${date} date`, async ({
        mount,
    }) => {
        const fixture = await mount(<RainRippleFixture date={date} />);
        await expect
            .poll(
                async () =>
                    JSON.parse(
                        (await fixture.getAttribute('data-sample')) ?? '{}',
                    ).count,
            )
            .toBe(48);
    });
}

test('rain and autumn layers add only one ripple draw and 96 triangles', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<RainRippleFixture precipitation />);
    const sample = async () =>
        JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}');
    await expect
        .poll(async () => (await sample()).wetness)
        .toBeGreaterThanOrEqual(0.995);
    const active = await settledSample(page, sample, 'autumn');
    expect(active.count).toBe(48);
    await fixture.update(<RainRippleFixture precipitation mounted={false} />);
    await expect.poll(async () => (await sample()).count).toBe(0);
    const baseline = await settledSample(page, sample, 'autumn');
    expect(active.calls - baseline.calls).toBe(1);
    expect(active.triangles - baseline.triangles).toBe(96);
});

test('active drags suppress ripples until placement finishes', async ({
    mount,
}) => {
    const fixture = await mount(<RainRippleFixture />);
    const count = async () =>
        JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}').count;
    await expect.poll(count).toBe(48);
    await fixture.update(<RainRippleFixture dragging />);
    await expect.poll(count).toBe(0);
    await fixture.update(<RainRippleFixture />);
    await expect.poll(count).toBe(48);
});

for (const surface of ['Block_Water', 'Block_Swamp_Water']) {
    test(`${surface} responds to light rain without ground puddles`, async ({
        mount,
        page,
    }) => {
        const fixture = await mount(
            <RainRippleFixture surface={surface} rain={0.4} date="summer" />,
        );
        const sample = async () =>
            JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}');
        await expect.poll(async () => (await sample()).count).toBe(16);
        // Let the fixture finish loading (wetness near its 0.4 target) so the
        // draw stats below differ only by the ring draw.
        await expect
            .poll(async () => (await sample()).wetness)
            .toBeGreaterThanOrEqual(0.39);
        const active = await settledSample(page, sample, 'water');
        expect(active.puddles).toBe(0);
        expect(active.rain).toBe(0.4);
        expect(active.wetness).toBeLessThanOrEqual(0.4);
        expect(
            active.surfaces.filter((_: number, i: number) => i % 2 === 0),
        ).toEqual(Array(16).fill(1));
        expect(
            active.matrices.filter((_: number, i: number) => i % 16 === 13),
        ).toEqual(Array(16).fill(0.344));
        await fixture.update(
            <RainRippleFixture
                surface={surface}
                rain={0.4}
                date="summer"
                mounted={false}
            />,
        );
        await expect.poll(async () => (await sample()).count).toBe(0);
        // Light rings are too faint to change canvas bytes at this view; the
        // stool's retired wet overlay sheen used to. Check the ring draw.
        const baseline = await settledSample(page, sample, 'water');
        expect(active.calls - baseline.calls).toBe(1);
        expect(active.triangles - baseline.triangles).toBe(32);
        for (const props of [
            { rain: 0 },
            { snow: 1 },
            { disabled: true },
            { tier: 'low' },
            { dragging: true },
        ] as const) {
            await fixture.update(
                <RainRippleFixture surface={surface} rain={0.4} {...props} />,
            );
            await expect.poll(async () => (await sample()).count).toBe(0);
        }
    });
}

for (const surface of [
    'Block_Grass',
    'Block_Ground',
    'Block_Dry_Ground',
    'Block_Polished_Stone',
]) {
    test(`${surface} ripples appear only once ground is wet`, async ({
        mount,
    }) => {
        const fixture = await mount(
            <RainRippleFixture surface={surface} rain={0.4} />,
        );
        const sample = async () =>
            JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}');
        await expect
            .poll(async () => (await sample()).wetness)
            .toBeCloseTo(0.4, 2);
        expect((await sample()).count).toBe(0);
        await fixture.update(<RainRippleFixture surface={surface} />);
        await expect.poll(async () => (await sample()).count).toBe(16);
        expect(
            (await sample()).matrices.filter(
                (_: number, i: number) => i % 16 === 13,
            ),
        ).toEqual(Array(16).fill(0.404));
        await fixture.update(<RainRippleFixture surface={surface} rain={0} />);
        await expect.poll(async () => (await sample()).count).toBe(0);
    });
}

snapshotTest(
    'mixed water and ground keep one capped batch across rain transitions',
    async ({ mount, page }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        const fixture = await mount(<RainRippleFixture mixedSurfaces />);
        const sample = async () =>
            JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}');
        await expect
            .poll(async () => (await sample()).wetness)
            .toBeGreaterThanOrEqual(0.995);
        const active = await settledSample(page, sample, 'mixed');
        expect(active.count).toBe(48);
        const kinds = active.surfaces.filter(
            (_: number, i: number) => i % 2 === 0,
        );
        expect(kinds).toContain(0);
        expect(kinds).toContain(1);
        await fixture.update(<RainRippleFixture mixedSurfaces capture />);
        await settleWebglScene(page);
        await expect(page.locator('canvas')).toHaveScreenshot(
            'rain-ripples-mixed.png',
            { maxDiffPixelRatio: 0.005 },
        );
        await fixture.update(
            <RainRippleFixture mixedSurfaces mounted={false} />,
        );
        await expect.poll(async () => (await sample()).count).toBe(0);
        const baseline = await settledSample(page, sample, 'mixed');
        expect(active.calls - baseline.calls).toBe(1);
        expect(active.triangles - baseline.triangles).toBe(96);
        await fixture.update(<RainRippleFixture mixedSurfaces rain={0.4} />);
        await expect
            .poll(async () => (await sample()).count)
            .toBeGreaterThan(0);
        expect(
            (await sample()).surfaces
                .filter((_: number, i: number) => i % 2 === 0)
                .every((water: number) => water === 1),
        ).toBe(true);
        expect(
            errors.filter((error) => /shader|WebGL|RainRipple/.test(error)),
        ).toEqual([]);
    },
);

snapshotTest(
    'water rings sit inside exposed rotated shorelines',
    async ({ mount, page }) => {
        const fixture = await mount(
            <RainRippleFixture surface="Block_Water" waterOnSlopes />,
        );
        const sample = async () =>
            JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}');
        await expect.poll(async () => (await sample()).count).toBe(16);
        await expect
            .poll(async () => (await sample()).wetness)
            .toBeGreaterThanOrEqual(0.995);
        await fixture.update(
            <RainRippleFixture surface="Block_Water" waterOnSlopes capture />,
        );
        await settleWebglScene(page);
        await expect(page.locator('canvas')).toHaveScreenshot(
            'rain-ripples-shore.png',
            { maxDiffPixelRatio: 0.005 },
        );
    },
);
