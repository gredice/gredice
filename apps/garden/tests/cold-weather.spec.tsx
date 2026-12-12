import { ColdWeatherFixture } from '../../../packages/game/tests/ColdWeatherFixture';
import { settleWebglScene } from './webglCapture';
import { expect as baseExpect, snapshotTest, test } from './webglComponentTest';

const expect = baseExpect.configure({ timeout: 15_000 });
test.setTimeout(90_000);

snapshotTest(
    'cold autumn is repeatable, thin, bounded and releases resources on remount',
    async ({ mount, page }) => {
        const errors: string[] = [];
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        page.on('pageerror', (error) => errors.push(error.message));
        const fixture = await mount(<ColdWeatherFixture />);
        const sample = async () =>
            JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}');
        await expect.poll(async () => (await sample()).count).toBe(8);
        await expect.poll(async () => (await sample()).frost).toBe(1);
        expect(
            await page.evaluate(
                () =>
                    window.__grediceGameProfile?.runtimeFrameLoop
                        ?.renderLeaseOwners,
            ),
        ).not.toContain('cold-breath');
        await fixture.update(<ColdWeatherFixture capture />);
        await settleWebglScene(page);
        await expect(page.locator('canvas')).toHaveScreenshot(
            'cold-autumn-high.png',
            { maxDiffPixelRatio: 0.005, timeout: 45_000 },
        );
        const first = await sample();
        expect(first.alpha.some((n: number) => n > 0)).toBe(true);
        await fixture.update(<ColdWeatherFixture mounted={false} />);
        await expect.poll(async () => (await sample()).count).toBe(0);
        await expect.poll(async () => (await sample()).frost).toBe(0);
        await expect
            .poll(() =>
                page.evaluate(
                    () => window.__grediceGameProfile?.coldBreathCapacity,
                ),
            )
            .toBe(0);
        await expect
            .poll(async () => first.triangles - (await sample()).triangles)
            .toBe(16);
        // Breath is 1 draw. Frost adds 20 draws, no triangles: it swaps the terrain
        // rim and verge pieces to per-piece integrated weather-surface materials,
        // so their shared stock packets split (grass 8 to 24, sand 4 to 8; 314
        // against 293 draws). The owner accepted this cost of the frost look; see
        // docs/game-party-style.md.
        await expect
            .poll(async () => first.calls - (await sample()).calls)
            .toBe(21);
        const baseline = await sample();
        console.log(
            'Cold autumn rendering budget',
            JSON.stringify({
                baseline: {
                    calls: baseline.calls,
                    triangles: baseline.triangles,
                },
                cold: { calls: first.calls, triangles: first.triangles },
            }),
        );
        await fixture.update(<ColdWeatherFixture />);
        await expect.poll(async () => (await sample()).count).toBe(8);
        expect((await sample()).matrices).toEqual(first.matrices);
        expect((await sample()).alpha).toEqual(first.alpha);
        await fixture.update(<ColdWeatherFixture capture />);
        await settleWebglScene(page);
        await expect(page.locator('canvas')).toHaveScreenshot(
            'cold-autumn-high.png',
            { maxDiffPixelRatio: 0.005, timeout: 45_000 },
        );
        await fixture.update(<ColdWeatherFixture fixedTime={12.5} />);
        await expect
            .poll(async () => (await sample()).alpha)
            .not.toEqual(first.alpha);
        expect(
            errors.filter((error) => /shader|WebGL|ColdBreath/.test(error)),
        ).toEqual([]);
    },
);

test('warm and unavailable weather, quality and reduced motion gate the effects', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<ColdWeatherFixture />);
    const sample = async () =>
        JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}');
    await expect.poll(async () => (await sample()).count).toBe(8);
    for (const weather of [
        { temperature: 14 },
        {},
        { temperature: null },
        { temperature: -4, isStale: true },
    ]) {
        await fixture.update(<ColdWeatherFixture weather={weather} />);
        await expect.poll(async () => (await sample()).count).toBe(0);
        await expect.poll(async () => (await sample()).frost).toBe(0);
    }
    await fixture.update(<ColdWeatherFixture tier="low" />);
    await expect.poll(async () => (await sample()).count).toBe(0);
    await expect.poll(async () => (await sample()).frost).toBe(0);
    await fixture.update(<ColdWeatherFixture tier="medium" />);
    await expect.poll(async () => (await sample()).count).toBe(4);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(async () => (await sample()).count).toBe(0);
    expect((await sample()).frost).toBe(1);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(async () => (await sample()).count).toBe(4);
    await fixture.update(<ColdWeatherFixture disabled />);
    await expect.poll(async () => (await sample()).count).toBe(0);
    await expect.poll(async () => (await sample()).frost).toBe(0);
});

test('keeps terrain visible when the integrated frost shader fails to link', async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const fixture = await mount(
        <ColdWeatherFixture capture weather={{ temperature: 14 }} />,
    );
    await expect(fixture).toHaveAttribute('data-sample', /"frost":0,/);
    await settleWebglScene(page);
    const canvas = page.locator('canvas');
    const warmTerrain = await canvas.screenshot();

    await page.evaluate(() => {
        const shaderSource = WebGL2RenderingContext.prototype.shaderSource;
        WebGL2RenderingContext.prototype.shaderSource = function (
            shader,
            source,
        ) {
            shaderSource.call(
                this,
                shader,
                source.includes('float grediceFrostAmount =')
                    ? `${source}\n#error Test of weather shader fallback`
                    : source,
            );
        };
    });

    const failure = page.waitForEvent('console', {
        predicate: (message) =>
            message.type() === 'error' &&
            message.text().includes('Test of weather shader fallback'),
    });
    await fixture.update(<ColdWeatherFixture capture />);
    await failure;
    await expect(fixture).toHaveAttribute('data-sample', /"frost":1,/);
    await settleWebglScene(page);
    expect(
        (await canvas.screenshot()).equals(warmTerrain),
        'The terrain should match the base materials after recovery',
    ).toBe(true);
});

snapshotTest(
    'rain and snow replace frost while autumn leaves and breath remain repeatable',
    async ({ mount, page }) => {
        // The snow easing below and the capture after it both wait on
        // software-rendered frames, which CI runners produce about once a second.
        test.setTimeout(150_000);
        const fixture = await mount(
            <ColdWeatherFixture rain={1} precipitation />,
        );
        const sample = async () =>
            JSON.parse((await fixture.getAttribute('data-sample')) ?? '{}');
        await expect.poll(async () => (await sample()).count).toBe(8);
        expect((await sample()).frost).toBe(0);
        await fixture.update(<ColdWeatherFixture snow={0.4} />);
        await expect.poll(async () => (await sample()).snow).toBe(0.4);
        expect((await sample()).frost).toBe(0);
        // Snow eases per rendered frame (deltas are capped at 64 ms), so it
        // needs at least 18 frames; software WebGL on CI renders about one a
        // second here.
        await expect
            .poll(async () => (await sample()).snowAmount, { timeout: 45_000 })
            .toBeCloseTo(0.4, 3);
        // Hold the settled snow still: the drying rain would otherwise keep the
        // scene rendering, and its queued frames delay the capture.
        await fixture.update(<ColdWeatherFixture snow={0.4} capture />);
        await settleWebglScene(page);
        await expect(page.locator('canvas')).toHaveScreenshot(
            'cold-autumn-snow.png',
            { maxDiffPixelRatio: 0.005, timeout: 45_000 },
        );
        await fixture.update(<ColdWeatherFixture date="winter" />);
        await expect.poll(async () => (await sample()).frost).toBe(1);
        await expect.poll(async () => (await sample()).count).toBe(8);
    },
);

test('live breath suspends offscreen and releases its render lease', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<ColdWeatherFixture live />);
    const count = () =>
        page.evaluate(() => window.__grediceGameProfile?.coldBreathCount);
    await expect.poll(count).toBe(8);
    expect(
        await page.evaluate(
            () =>
                window.__grediceGameProfile?.runtimeFrameLoop
                    ?.renderLeaseOwners,
        ),
    ).toContain('cold-breath');
    await fixture.evaluate((element) => {
        element.style.marginTop = '3000px';
    });
    await expect.poll(count).toBe(0);
    expect(
        await page.evaluate(
            () =>
                window.__grediceGameProfile?.runtimeFrameLoop
                    ?.renderLeaseOwners,
        ),
    ).not.toContain('cold-breath');
    await fixture.evaluate((element) => {
        element.style.marginTop = '0px';
    });
    await expect.poll(count).toBe(8);
    await fixture.update(<ColdWeatherFixture live mounted={false} />);
    await expect.poll(count).toBe(0);
    expect(
        await page.evaluate(
            () =>
                window.__grediceGameProfile?.runtimeFrameLoop
                    ?.renderLeaseOwners,
        ),
    ).not.toContain('cold-breath');
});
