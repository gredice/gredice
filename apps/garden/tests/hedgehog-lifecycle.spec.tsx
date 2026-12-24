import type { Locator, Page } from '@playwright/test';
import { HedgehogShelterFixture } from '../../../packages/game/tests/HedgehogShelterFixture';
import { HiddenPageFixture } from './HiddenPageFixture';
import { drainWebglCanvases } from './webglCapture';
import { expect as baseExpect, snapshotTest, test } from './webglComponentTest';

const expect = baseExpect.configure({ timeout: 15_000 });
test.setTimeout(90_000);
test.use({ timezoneId: 'Europe/Zagreb' });

async function report(fixture: Locator) {
    return JSON.parse(
        (await fixture.getAttribute('data-runtime')) || '{"actors":[]}',
    );
}

/**
 * Resolves once the page's IntersectionObservers have seen the scene canvas
 * leave the viewport. The scene scheduler is notified in the same task, so no
 * frame renders after this. A fixed wait is not enough on CI: the
 * observation needs a real rendering update, which software WebGL can delay
 * by seconds while frames on the test's fake clock keep advancing the visit.
 */
async function waitForCanvasOffscreen(page: Page) {
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                const canvas = document.querySelector('canvas');
                if (!canvas) {
                    resolve();
                    return;
                }
                const observer = new IntersectionObserver(([entry]) => {
                    if (entry?.isIntersecting) return;
                    observer.disconnect();
                    resolve();
                });
                observer.observe(canvas);
            }),
    );
}
test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.route('**/*', (route) => {
        const r = route.request();
        const u = new URL(r.url());
        return ['127.0.0.1', 'localhost'].includes(u.hostname) &&
            ['GET', 'HEAD'].includes(r.method())
            ? route.continue()
            : route.abort();
    });
});
for (const small of [false, true])
    test(`hedgehog frozen pose and bounded ${small ? 'low' : 'high'} cost`, async ({
        mount,
    }) => {
        const fixture = await mount(
            <HedgehogShelterFixture rotation={0} small={small} runtime />,
        );
        await expect
            .poll(async () => (await report(fixture)).actors.length)
            .toBe(1);
        await expect
            .poll(async () => (await report(fixture)).actors[0]?.elapsed)
            .toBe(8);
        const a = await report(fixture);
        // The party-toy Hedgehog.glb (hedgehogModel.unit.ts) stays inside
        // the GAME_ART.md small-critter budget of about 2,000 triangles, and
        // the model LOD group around it keeps that authored geometry.
        expect(a.actors[0]).toMatchObject({
            meshes: 6,
            triangles: 2208,
            shadowCasters: 0,
            pickable: 0,
            elapsed: 8,
        });
        expect(a.cachedDisposals).toBe(0);
        await fixture.update(
            <HedgehogShelterFixture
                rotation={0}
                small={small}
                runtime
                visitors={false}
            />,
        );
        await expect
            .poll(async () => (await report(fixture)).actors.length)
            .toBe(0);
        await fixture.update(
            <HedgehogShelterFixture rotation={0} small={small} runtime />,
        );
        await expect
            .poll(async () => (await report(fixture)).actors.length)
            .toBe(1);
        await expect
            .poll(async () => (await report(fixture)).actors[0])
            .toEqual(a.actors[0]);
        const b = await report(fixture);
        expect(b.actors[0]).toEqual(a.actors[0]);
        expect(b.cachedDisposals).toBe(0);
        expect(b.sourceHeadRotation).toEqual(a.sourceHeadRotation);
        console.log(
            'Hedgehog cost',
            small ? 'low' : 'high',
            JSON.stringify(b.actors[0]),
        );
    });
test('hedgehog stops immediately when its entrance becomes water and stays absent in winter', async ({
    mount,
}) => {
    const fixture = await mount(
        <HedgehogShelterFixture rotation={0} runtime />,
    );
    await expect
        .poll(async () => (await report(fixture)).actors.length)
        .toBe(1);
    await fixture.update(
        <HedgehogShelterFixture rotation={0} runtime blockedEntrance />,
    );
    await expect
        .poll(async () => (await report(fixture)).actors.length)
        .toBe(0);
    await fixture.update(
        <HedgehogShelterFixture
            rotation={0}
            runtime
            date="2027-01-20T12:00:00+01:00"
        />,
    );
    await expect
        .poll(async () => (await report(fixture)).actors.length)
        .toBe(0);
});
test('hedgehog live visit pauses offscreen then returns and enters cooldown', async ({
    mount,
    page,
}) => {
    await page.clock.install();
    const fixture = await mount(
        <HedgehogShelterFixture rotation={0} runtime live small />,
    );
    await expect
        .poll(async () => (await report(fixture)).actors[0]?.elapsed)
        .toBeGreaterThan(2);
    await fixture.update(
        <HedgehogShelterFixture rotation={0} runtime live small offscreen />,
    );
    await waitForCanvasOffscreen(page);
    // Let the last visible frame's report reach the DOM.
    await page.waitForTimeout(250);
    const before = await report(fixture);
    await page.waitForTimeout(1200);
    expect(await report(fixture)).toEqual(before);
    await fixture.update(
        <HedgehogShelterFixture rotation={0} runtime live small />,
    );
    await expect
        .poll(async () => (await report(fixture)).actors[0]?.elapsed)
        .toBeGreaterThan(before.actors[0].elapsed);
    expect(
        (await report(fixture)).actors[0].elapsed - before.actors[0].elapsed,
    ).toBeLessThan(0.8);
    await fixture.update(
        <HedgehogShelterFixture
            rotation={0}
            runtime
            live
            small
            details={false}
        />,
    );
    await page.waitForTimeout(250);
    const hiddenDetails = await report(fixture);
    await page.waitForTimeout(1000);
    expect(await report(fixture)).toEqual(hiddenDetails);
    await fixture.update(
        <HedgehogShelterFixture rotation={0} runtime live small />,
    );
    await expect
        .poll(async () => (await report(fixture)).actors[0]?.elapsed)
        .toBeGreaterThan(hiddenDetails.actors[0].elapsed);
    expect((await report(fixture)).actors[0].sequence).toBe(0);
    const beforeSlowFrame = (await report(fixture)).actors[0].elapsed;
    await page.clock.fastForward(1200);
    await expect
        .poll(async () => (await report(fixture)).actors[0]?.elapsed)
        .toBeGreaterThanOrEqual(beforeSlowFrame + 1.2);
    const clips = new Set<string>();
    await expect
        .poll(
            async () => {
                const r = await report(fixture);
                if (r.actors[0]) clips.add(r.actors[0].clip);
                return r.actors.length;
            },
            { timeout: 45000, intervals: [300] },
        )
        .toBe(0);
    expect(clips.has('HedgehogWalk')).toBe(true);
    expect(clips.has('HedgehogSniff')).toBe(true);
    await page.waitForTimeout(500);
    expect((await report(fixture)).actors).toHaveLength(0);
    expect((await report(fixture)).cachedDisposals).toBe(0);
    await fixture.update(
        <HedgehogShelterFixture
            rotation={0}
            runtime
            live
            small
            details={false}
        />,
    );
    await fixture.update(
        <HedgehogShelterFixture rotation={0} runtime live small />,
    );
    expect((await report(fixture)).actors).toHaveLength(0);
    await page.clock.fastForward(240100);
    await expect
        .poll(async () => (await report(fixture)).actors[0]?.sequence)
        .toBe(1);
});
test('hedgehog goes on with its visit after the player was on another page', async ({
    mount,
    page,
}) => {
    await page.clock.install();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const fixture = await mount(
        <HiddenPageFixture>
            <HedgehogShelterFixture rotation={0} runtime live small />
        </HiddenPageFixture>,
    );
    const garden = fixture.getByTestId('hedgehog-shelter');
    await expect
        .poll(async () => (await report(garden)).actors[0]?.clip)
        .toBe('HedgehogWalk');
    await fixture.update(
        <HiddenPageFixture hidden>
            <HedgehogShelterFixture rotation={0} runtime live small />
        </HiddenPageFixture>,
    );
    const before = (await report(garden)).actors[0];
    // Longer than the rest of the walk. It must not count as visiting time.
    await page.clock.fastForward(20_000);
    await fixture.update(
        <HiddenPageFixture>
            <HedgehogShelterFixture rotation={0} runtime live small />
        </HiddenPageFixture>,
    );
    await expect
        .poll(async () => (await report(garden)).actors[0]?.elapsed)
        .toBeGreaterThan(before.elapsed);
    expect((await report(garden)).actors[0].elapsed).toBeLessThan(
        before.elapsed + 10,
    );
    await expect
        .poll(async () => (await report(garden)).actors[0]?.clip)
        .toBe('HedgehogSniff');
    expect(errors).toEqual([]);
});
test('hedgehog reduced motion keeps a static visitor and still finishes its visit', async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const fixture = await mount(
        <HedgehogShelterFixture rotation={0} runtime live small />,
    );
    await expect
        .poll(async () => (await report(fixture)).actors[0]?.elapsed)
        .toBeGreaterThan(1);
    const a = (await report(fixture)).actors[0];
    await page.waitForTimeout(1000);
    const b = (await report(fixture)).actors[0];
    expect(b.position).toEqual(a.position);
    expect(b.clip).toBe('HedgehogIdle');
    await expect
        .poll(async () => (await report(fixture)).actors.length, {
            timeout: 45000,
            intervals: [300],
        })
        .toBe(0);
});

for (const pose of [
    { clip: 'HedgehogWalk', seconds: 4.5 },
    { clip: 'HedgehogSniff', seconds: 8 },
    { clip: 'HedgehogIdle', seconds: 10 },
])
    snapshotTest(`hedgehog close-up ${pose.clip}`, async ({ mount, page }) => {
        const fixture = await mount(
            <HedgehogShelterFixture
                rotation={0}
                runtime
                closeUp
                reviewSeconds={pose.seconds}
            />,
        );
        await expect
            .poll(async () => (await report(fixture)).actors[0]?.clip)
            .toBe(pose.clip);
        await expect(fixture).toHaveAttribute('data-ready', /cropMeshes/);
        // The frozen scene goes idle once the pose is reported; let the GPU
        // finish its queued frames so the capture shows the last one.
        await drainWebglCanvases(page);
        await expect(fixture).toHaveScreenshot(`close-up-${pose.clip}.png`, {
            maxDiffPixels: 250,
        });
    });
