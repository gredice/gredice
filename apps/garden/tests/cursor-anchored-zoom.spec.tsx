import { CursorAnchoredZoomFixture } from '../../../packages/game/tests/CursorAnchoredZoomFixture';
import { expect, test } from './webglComponentTest';
import '../../../packages/game/tests/cameraRenderedState';
import type { CameraRenderedWitness } from '../../../packages/game/tests/cameraRenderedState';

function expectCurrentSubmission(
    sample: ReturnType<CameraRenderedWitness['snapshot']> | undefined,
) {
    expect(sample?.frames).toBeGreaterThan(0);
    expect(sample?.shadowSubmissions).toBeGreaterThan(0);
    expect(sample?.snapshotMismatches).toBe(0);
    expect(sample?.matrixMismatches).toBe(0);
    expect(sample?.publishedCamera).toEqual(sample?.submittedCamera);
}

test('keeps the world position beneath the cursor fixed while wheel zooming', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<CursorAnchoredZoomFixture />);
    const probe = fixture.getByTestId('camera-projection');
    await expect(probe).toHaveAttribute('data-ready', 'true');

    const anchorBefore = {
        x: Number(await probe.getAttribute('data-anchor-x')),
        y: Number(await probe.getAttribute('data-anchor-y')),
    };
    const zoomBefore = Number(await probe.getAttribute('data-zoom'));

    await page.mouse.move(anchorBefore.x, anchorBefore.y);
    await page.mouse.wheel(0, -400);

    await expect
        .poll(async () => Number(await probe.getAttribute('data-zoom')))
        .toBeGreaterThan(zoomBefore);

    const anchorAfter = {
        x: Number(await probe.getAttribute('data-anchor-x')),
        y: Number(await probe.getAttribute('data-anchor-y')),
    };
    const targetAfter = await probe.getAttribute('data-target');

    expect(Math.abs(anchorAfter.x - anchorBefore.x)).toBeLessThan(0.51);
    expect(Math.abs(anchorAfter.y - anchorBefore.y)).toBeLessThan(0.51);
    expect(targetAfter).not.toBe('[0,0,0]');
});

test('keeps an active pan through a viewport notification with unchanged dimensions', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<CursorAnchoredZoomFixture />);
    const probe = fixture.getByTestId('camera-projection');
    await expect(probe).toHaveAttribute('data-ready', 'true');
    const targetBefore = await probe.getAttribute('data-target');
    const x = Number(await probe.getAttribute('data-anchor-x'));
    const y = Number(await probe.getAttribute('data-anchor-y'));
    await page.mouse.move(x, y);
    await page.mouse.down();
    // A layout notification must not release a user's already-held pointer.
    await fixture
        .getByRole('button', { name: 'Refresh viewport' })
        .dispatchEvent('click');
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve()),
                );
            }),
    );
    await page.mouse.move(x + 40, y + 10, { steps: 4 });
    await page.mouse.up();
    await expect(probe).not.toHaveAttribute('data-target', targetBefore ?? '');
});

test('samples one sustained camera pan with actual renders and ignores idle', async ({
    mount,
    page,
}) => {
    await page.clock.install();
    await page.evaluate(() => {
        const random = Math.random;
        Math.random = () => random() * 0.01;
    });
    const fixture = await mount(
        <CursorAnchoredZoomFixture observeInteractionPerformance />,
    );
    const probe = fixture.getByTestId('camera-projection');
    const samples = fixture.getByTestId('camera-interaction-samples');
    await expect(probe).toHaveAttribute('data-ready', 'true');
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));

    const x = Number(await probe.getAttribute('data-anchor-x'));
    const y = Number(await probe.getAttribute('data-anchor-y'));
    const pan = async (durationMs: number) => {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 40, y);
        await page.clock.runFor(durationMs);
        await page.mouse.up();
    };

    await page.clock.runFor(500);
    await pan(100);
    await expect(samples).toHaveText('[]');

    await pan(350);
    await expect(samples).toContainText('"outcome":"measured"');
    const first = await samples.textContent();
    const data = JSON.parse(first ?? '[]');
    expect(data).toEqual([
        expect.objectContaining({
            interaction: 'pan',
            input_mode: 'pointer',
            quality_tier: 'medium',
            target_fps: 60,
            duration_ms: 350,
            slow_frame_share: 0,
        }),
    ]);
    expect(data[0].rendered_frame_count).toBeGreaterThan(3);

    await page.clock.runFor(500);
    await pan(400);
    await expect(samples).toHaveText(first ?? '');
});

test('submits camera rotation on the owned 30 FPS frame without urgent follow-up demand', async ({
    mount,
    page,
}, testInfo) => {
    await page.clock.install();
    const fixture = await mount(
        <CursorAnchoredZoomFixture baseFramesPerSecond={30} observeFrames />,
    );
    const probe = fixture.getByTestId('camera-projection');
    await expect(probe).toHaveAttribute('data-ready', 'true');
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.clock.runFor(1000);
    const canvas = fixture.locator('canvas');
    const pixelsBefore = await canvas.screenshot();
    const before = await page.evaluate(() =>
        window.cameraRenderedWitness?.snapshot(),
    );
    await page.evaluate(() => window.cameraRenderedWitness?.reset());
    await fixture.getByRole('button', { name: 'Rotate camera' }).click();
    await page.clock.runFor(240);
    const after = await page.evaluate(() =>
        window.cameraRenderedWitness?.snapshot(),
    );
    const pixelsAfter = await canvas.screenshot();
    await testInfo.attach('camera-before.png', {
        body: pixelsBefore,
        contentType: 'image/png',
    });
    await testInfo.attach('camera-after.png', {
        body: pixelsAfter,
        contentType: 'image/png',
    });
    expect(after?.frames).toBeGreaterThan(0);
    expect(after?.submittedCamera?.position).not.toEqual(
        before?.submittedCamera?.position,
    );
    expect(after?.submittedCamera?.version).toBeGreaterThan(
        before?.submittedCamera?.version ?? 0,
    );
    expect(after?.cameraChangeRequests).toBe(0);
    expect(after?.targetFramesPerSecond).toHaveLength(after?.frames ?? 0);
    expect(after?.targetFramesPerSecond.every((value) => value === 30)).toBe(
        true,
    );
    expect(pixelsAfter).not.toEqual(pixelsBefore);
    expectCurrentSubmission(after);
});

test('keyboard pan and focus animation submit camera changes, then immediate actions wake the idle scene', async ({
    mount,
    page,
}) => {
    await page.clock.install();
    const fixture = await mount(<CursorAnchoredZoomFixture observeFrames />);
    const probe = fixture.getByTestId('camera-projection');
    await expect(probe).toHaveAttribute('data-ready', 'true');
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.clock.runFor(1000);
    const idle = await page.evaluate(() =>
        window.cameraRenderedWitness?.snapshot(),
    );
    await page.clock.runFor(320);
    expect(
        await page.evaluate(() => window.cameraRenderedWitness?.snapshot()),
    ).toEqual(idle);

    await page.evaluate(() => window.cameraRenderedWitness?.reset());
    await page.keyboard.down('ArrowRight');
    await page.clock.runFor(240);
    await page.keyboard.up('ArrowRight');
    const panned = await page.evaluate(() =>
        window.cameraRenderedWitness?.snapshot(),
    );
    expect(panned?.frames).toBeGreaterThan(0);
    expect(panned?.submittedCamera?.target).not.toEqual(
        idle?.submittedCamera?.target,
    );
    expect(panned?.cameraChangeRequests).toBe(0);
    expectCurrentSubmission(panned);
    expect(panned?.targetFramesPerSecond).toHaveLength(panned?.frames ?? 0);
    expect(panned?.targetFramesPerSecond.every((value) => value === 60)).toBe(
        true,
    );
    await page.clock.runFor(1000);

    await page.evaluate(() => window.cameraRenderedWitness?.reset());
    await fixture.getByRole('button', { name: 'Animate focus' }).click();
    await page.clock.runFor(1200);
    const focused = await page.evaluate(() =>
        window.cameraRenderedWitness?.snapshot(),
    );
    expect(focused?.frames).toBeGreaterThan(1);
    expect(focused?.submittedCamera?.target).toEqual([1, 0, 1]);
    expect(focused?.cameraChangeRequests).toBe(0);
    expectCurrentSubmission(focused);
    expect(
        focused?.submittedCameras.some(
            (snapshot) => snapshot.target[0] > 0 && snapshot.target[0] < 1,
        ),
    ).toBe(true);
    await page.clock.runFor(320);
    expect(
        await page.evaluate(() => window.cameraRenderedWitness?.snapshot()),
    ).toEqual(focused);

    await page.evaluate(() => window.cameraRenderedWitness?.reset());
    await fixture.getByRole('button', { name: 'Animate restore' }).click();
    await page.clock.runFor(1200);
    const restored = await page.evaluate(() =>
        window.cameraRenderedWitness?.snapshot(),
    );
    expectCurrentSubmission(restored);
    expect(restored?.submittedCamera?.position).toEqual([-10, 10, -10]);
    expect(restored?.submittedCamera?.target).toEqual([0, 0, 0]);
    expect(restored?.cameraChangeRequests).toBe(0);
    await page.clock.runFor(320);
    expect(
        await page.evaluate(() => window.cameraRenderedWitness?.snapshot()),
    ).toEqual(restored);

    for (const { name, target } of [
        { name: 'Restore immediately', target: [0, 0, 0] },
        { name: 'Focus immediately', target: [1, 0, 1] },
    ]) {
        await page.evaluate(() => window.cameraRenderedWitness?.reset());
        await fixture.getByRole('button', { name }).click();
        await page.clock.runFor(160);
        const changed = await page.evaluate(() =>
            window.cameraRenderedWitness?.snapshot(),
        );
        expect(changed?.frames).toBeGreaterThan(0);
        expect(changed?.submittedCamera?.target).toEqual(target);
        expect(changed?.cameraChangeRequests).toBeGreaterThan(0);
        expectCurrentSubmission(changed);
        await page.clock.runFor(320);
        expect(
            await page.evaluate(() => window.cameraRenderedWitness?.snapshot()),
        ).toEqual(changed);
    }
});

test('wheel and drag wake an idle camera, submit current shadows and snapshots, and return to idle', async ({
    mount,
    page,
}) => {
    await page.clock.install();
    const fixture = await mount(<CursorAnchoredZoomFixture observeFrames />);
    await expect(fixture.getByTestId('camera-projection')).toHaveAttribute(
        'data-ready',
        'true',
    );
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.clock.runFor(1000);
    const canvas = fixture.locator('canvas');
    const bounds = await canvas.boundingBox();
    expect(bounds).not.toBeNull();
    if (!bounds) throw new Error('Camera canvas is missing');
    await page.mouse.move(
        bounds.x + bounds.width / 2,
        bounds.y + bounds.height / 2,
    );
    for (const action of ['wheel', 'burst', 'drag']) {
        const before = await page.evaluate(() =>
            window.cameraRenderedWitness?.snapshot(),
        );
        await page.clock.runFor(320);
        expect(
            await page.evaluate(() => window.cameraRenderedWitness?.snapshot()),
        ).toEqual(before);
        await page.evaluate(() => window.cameraRenderedWitness?.reset());
        if (action === 'wheel') {
            await page.mouse.wheel(0, -200);
        } else if (action === 'burst') {
            // Both inputs arrive before the first frame is submitted.
            await page.mouse.wheel(0, -100);
            await page.mouse.wheel(0, -100);
        } else {
            await page.mouse.down();
            await page.mouse.move(
                bounds.x + bounds.width / 2 + 40,
                bounds.y + bounds.height / 2 + 20,
                { steps: 4 },
            );
            await page.mouse.up();
        }
        await page.clock.runFor(240);
        const after = await page.evaluate(() =>
            window.cameraRenderedWitness?.snapshot(),
        );
        expectCurrentSubmission(after);
        expect(after?.submittedCamera).not.toEqual(before?.submittedCamera);
        expect(after?.cameraChangeRequests).toBeGreaterThan(0);
        if (action !== 'drag') {
            expect(after?.objectRaycasts).toBe(0);
            expect(after?.cameraChangeRequests).toBe(
                action === 'wheel' ? 1 : 2,
            );
        } else {
            expect(after?.objectRaycasts).toBeGreaterThan(0);
        }
        await page.clock.runFor(320);
        expect(
            await page.evaluate(() => window.cameraRenderedWitness?.snapshot()),
        ).toEqual(after);
    }
});
