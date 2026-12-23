import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { BlockOptionsFixture } from '../../../packages/game/tests/BlockOptionsFixture';
import {
    blockOptionsFixtureBlockIds,
    blockOptionsFixtureGroundId,
    blockOptionsFixtureStageSizes,
    createBlockOptionsFixtureGarden,
    createBlockOptionsFixtureStacks,
} from '../../../packages/game/tests/blockOptionsFixtureData';
import {
    captureBlockOptionsReview,
    collectPageErrors,
    createBlockOptionsTouch,
    getBlockScreenPosition,
    installBlockOptionsBackend,
    readBlockOptionsProbe,
    readTargetFramesPerSecond,
    waitForBlockOptionsFixture,
} from './blockOptionsTestSupport';
import { expect as baseExpect, test } from './webglComponentTest';

// Harness smoke checks for the block options browser specs (§14.3 #1): the
// fixture mounts the real garden scene with `BlockOptionsScene` and
// `BlockOptionsHud`, and `window.__blockOptionsProbe` opens and reads the
// editing state. Every write is stubbed and recorded by the harness backend.

test.setTimeout(90_000);
// As in block-options-expand.spec.tsx: one frame of the fixture garden can
// take a second or more on the CI software renderer, so assertions wait
// longer than the default 5 s.
const expect = baseExpect.configure({ timeout: 15_000 });

const { beachBall, bush, gardenBox } = blockOptionsFixtureBlockIds;

function readEditingMode(page: Page) {
    return page.evaluate(
        () => window.__blockOptionsProbe?.blockEditing?.mode ?? null,
    );
}

function openBlockOptions(page: Page, blockId: string, pointerType?: string) {
    return page.evaluate(
        ([id, pointer]) =>
            window.__blockOptionsProbe?.openBlockOptions(id, pointer) ?? null,
        [blockId, pointerType] as const,
    );
}

async function readHudObstacleCount(page: Page) {
    return (await readBlockOptionsProbe(page))?.hudObstacles.length ?? 0;
}

for (const stage of ['hint', 'pickup']) {
    test(`entering a bed during the snowman ${stage} resets the retained block and its controls`, async ({
        mount,
        page,
    }) => {
        const errors = collectPageErrors(page);
        const backend = await installBlockOptionsBackend(page);
        await page.setViewportSize(blockOptionsFixtureStageSizes.desktop);
        if (stage === 'hint') await page.clock.install();
        await mount(<BlockOptionsFixture />);
        const { raisedBed: bed, snowman } = blockOptionsFixtureBlockIds;
        await waitForBlockOptionsFixture(page, { blockId: snowman });
        const placement = () =>
            page.evaluate(
                (id) => window.__blockOptionsProbe?.readPlacement(id),
                snowman,
            );
        if (stage === 'hint') {
            await page.clock.pauseAt(
                await page.evaluate(() => Date.now() + 1_000),
            );
        }
        const before = await placement();
        if (!before) throw new Error('Expected the placed snowman');
        expect(before.interactiveGroups).toBeGreaterThan(0);
        const point = await getBlockScreenPosition(page, snowman);
        const pickup = () =>
            page.evaluate(() => window.__blockOptionsProbe?.pickupBlockId);
        await page.mouse.move(point.x, point.y, { steps: 4 });
        await page.mouse.down();
        if (stage === 'hint') {
            // After the 120 ms lift, before pickup activation at 320 ms.
            await page.clock.runFor(240);
            expect(await pickup()).toBeNull();
            const hint = await placement();
            expect(hint?.height).toBeGreaterThan(before.height);
            expect(hint?.scale).toBeGreaterThan(before.scale);
        } else {
            await expect.poll(pickup).toBe(snowman);
        }
        await page.evaluate(
            (id) => window.__blockOptionsProbe?.setBedView(id),
            bed,
        );
        if (stage === 'hint') await page.clock.resume();
        await expect
            .poll(placement)
            .toEqual({ ...before, interactiveGroups: 0 });
        await expect.poll(pickup).toBeNull();
        await page.mouse.up();
        await page.evaluate(() => window.__blockOptionsProbe?.setBedView(null));
        await expect.poll(placement).toEqual(before);
        expect(await readEditingMode(page)).toBeNull();
        expect(backend.writes).toEqual([]);
        expect(errors).toEqual([]);
    });
}

test('mounts the garden and opens the options pop-up state through the probe', async ({
    mount,
    page,
}) => {
    const errors = collectPageErrors(page);
    const backend = await installBlockOptionsBackend(page);
    await page.setViewportSize(blockOptionsFixtureStageSizes.desktop);
    await mount(<BlockOptionsFixture />);
    await waitForBlockOptionsFixture(page, { blockId: beachBall });

    const before = await readBlockOptionsProbe(page);
    expect(before?.pendingEntityBlockIds).toEqual([]);
    expect(before?.blockEditing).toBeNull();
    expect(before?.hudObstacles).toEqual([]);
    expect(before?.garden?.id).toBe(createBlockOptionsFixtureGarden().id);
    expect(
        before?.garden?.blocks.find((block) => block.id === beachBall),
    ).toMatchObject({ name: 'BeachBall', x: 0, z: 0, index: 1 });

    const opened = await openBlockOptions(page, beachBall);
    expect(opened).toMatchObject({
        mode: 'menu',
        blockId: beachBall,
        blockName: 'BeachBall',
        pointerType: 'mouse',
    });
    await expect.poll(() => readEditingMode(page)).toBe('menu');

    // The stand-in HUD regions are measured while the pop-up is open: two
    // top-left, weather and sunflowers, chat, four controls and the items.
    await expect.poll(() => readHudObstacleCount(page)).toBe(10);
    const menu = await readBlockOptionsProbe(page);
    test.info().annotations.push({
        type: 'hud obstacles',
        description: JSON.stringify(menu?.hudObstacles),
    });
    const canvas = await page.locator('canvas').boundingBox();
    if (!canvas || !menu?.editingAnchor) {
        throw new Error('Expected the canvas and the editing anchor.');
    }
    expect(menu.editingAnchor.x).toBeGreaterThan(canvas.x);
    expect(menu.editingAnchor.x).toBeLessThan(canvas.x + canvas.width);
    expect(menu.editingAnchor.y).toBeGreaterThan(canvas.y);
    expect(menu.editingAnchor.y).toBeLessThan(canvas.y + canvas.height);
    await captureBlockOptionsReview(page, {
        path: test.info().outputPath('harness-desktop-menu.png'),
    });

    // Escape closes the pop-up (`useBlockEditingAutoClose`) and the HUD is
    // no longer measured.
    await page.keyboard.press('Escape');
    await expect.poll(() => readEditingMode(page)).toBeNull();
    await expect.poll(() => readHudObstacleCount(page)).toBe(0);

    expect(errors).toEqual([]);
    expect(backend.writes).toEqual([]);
    expect(backend.unhandledGets).toEqual([]);
});

test('the gift box outline follows its click bounce', async ({
    mount,
    page,
}) => {
    const errors = collectPageErrors(page);
    const gift = { id: 'gift', name: 'GiftBox_BlueWhite', rotation: 0 };
    const stacks = [
        {
            position: { x: 0, y: 0, z: 0 },
            blocks: [{ id: 'grass', name: 'Block_Grass', rotation: 0 }, gift],
        },
    ];
    await installBlockOptionsBackend(page, {
        garden: createBlockOptionsFixtureGarden({ stacks }),
    });
    await page.setViewportSize(blockOptionsFixtureStageSizes.desktop);
    await page.clock.install();
    await mount(<BlockOptionsFixture stacks={stacks} />);
    await waitForBlockOptionsFixture(page, { blockId: gift.id });
    const point = await getBlockScreenPosition(page, gift.id);
    await page.mouse.move(point.x, point.y, { steps: 6 });
    await expect
        .poll(
            async () =>
                (await readBlockOptionsProbe(page))?.outline.instancedCells,
        )
        .toEqual([{ x: 0, z: 0 }]);
    // Leave room for queued frames on the software renderer before pausing.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 30_000));
    // The blue front corner runs down the centre of the gift. Measure its
    // bottom and the white stroke below it in the same rendered frame.
    async function readEdges() {
        const png = await page.screenshot({
            clip: {
                x: Math.round(point.x),
                y: Math.round(point.y),
                width: 1,
                height: 50,
            },
            scale: 'css',
        });
        const pixels = await sharp(png).removeAlpha().raw().toBuffer();
        let box = -1;
        let outline = -1;
        for (let i = 0; i < pixels.length; i += 3) {
            const [r, g, b] = pixels.subarray(i, i + 3);
            if (b > g && g > r) box = i / 3;
            if (Math.min(r, g, b) > 245) outline = i / 3;
        }
        expect(box).toBeGreaterThan(0);
        expect(outline).toBeGreaterThan(box);
        return { box, outline };
    }

    const rest = await readEdges();
    await page.mouse.click(point.x, point.y);
    let hop = rest;
    for (let frame = 0; frame < 10 && rest.box - hop.box < 5; frame++) {
        await page.clock.runFor(16);
        hop = await readEdges();
    }
    expect(rest.box - hop.box).toBeGreaterThanOrEqual(5);
    // The anti-aliased blue edge can fall on either side of a pixel.
    const gap = (edges: typeof rest) => edges.outline - edges.box;
    expect(Math.abs(gap(hop) - gap(rest))).toBeLessThanOrEqual(1);
    await captureBlockOptionsReview(page, {
        path: test.info().outputPath('gift-box-mid-hop.png'),
    });
    await page.clock.resume();
    await expect
        .poll(() =>
            page.evaluate(
                (id) => window.__blockOptionsProbe?.readPlacement(id),
                gift.id,
            ),
        )
        .toBeNull();
    const landed = await readEdges();
    expect(landed.outline).toBe(rest.outline);
    expect(Math.abs(landed.box - rest.box)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
});

test('probe projects blocks, reports instanced outlines and follows the camera', async ({
    mount,
    page,
}) => {
    const errors = collectPageErrors(page);
    const backend = await installBlockOptionsBackend(page);
    await page.setViewportSize(blockOptionsFixtureStageSizes.desktop);
    await mount(<BlockOptionsFixture />);
    await waitForBlockOptionsFixture(page, { blockId: gardenBox });

    // Hovering the instanced garden box mounts its outline target on its
    // cell, so the projection and the outline report agree.
    const boxPoint = await getBlockScreenPosition(page, gardenBox);
    await page.mouse.move(boxPoint.x - 40, boxPoint.y - 40);
    await page.mouse.move(boxPoint.x, boxPoint.y, { steps: 8 });
    await expect
        .poll(
            async () =>
                (await readBlockOptionsProbe(page))?.outline.instancedCells,
        )
        .toEqual([{ x: 3, z: 1 }]);
    await captureBlockOptionsReview(page, {
        path: test.info().outputPath('harness-desktop-hover-outline.png'),
    });
    await page.mouse.move(8, 320, { steps: 8 });
    await expect
        .poll(
            async () =>
                (await readBlockOptionsProbe(page))?.outline.instancedCells,
        )
        .toEqual([]);

    // The camera reads held keys on render frames, which can take longer
    // than a short key press on the CI software renderer.
    const cameraBefore = (await readBlockOptionsProbe(page))?.camera;
    if (!cameraBefore) throw new Error('Expected the camera before panning.');
    expect(cameraBefore.placementLocked).toBe(false);
    await page.keyboard.down('ArrowRight');
    try {
        await expect
            .poll(async () => {
                const camera = (await readBlockOptionsProbe(page))?.camera;
                return camera?.position.some(
                    (coordinate, i) => coordinate !== cameraBefore.position[i],
                );
            })
            .toBe(true);
    } finally {
        await page.keyboard.up('ArrowRight');
    }

    // A refetch reads the garden the harness backend serves.
    const stacks = createBlockOptionsFixtureStacks();
    const extraBlockId = 'harness-extra-bush';
    stacks
        .find((stack) => stack.position.x === -1 && stack.position.z === 1)
        ?.blocks.push({ id: extraBlockId, name: 'Bush', rotation: 0 });
    backend.setGarden(createBlockOptionsFixtureGarden({ stacks }));
    await page.evaluate(() => window.__blockOptionsProbe?.invalidateGarden());
    await expect
        .poll(async () =>
            (await readBlockOptionsProbe(page))?.garden?.blocks.find(
                (block) => block.id === extraBlockId,
            ),
        )
        .toMatchObject({ name: 'Bush', x: -1, z: 1, index: 1 });

    expect(errors).toEqual([]);
    expect(backend.writes).toEqual([]);
    expect(backend.unhandledGets).toEqual([]);
});

test.describe('touch', () => {
    test.use({ hasTouch: true });

    test('a CDP touch on the canvas outside the pop-up closes it', async ({
        mount,
        page,
    }) => {
        const errors = collectPageErrors(page);
        const backend = await installBlockOptionsBackend(page);
        await page.setViewportSize(blockOptionsFixtureStageSizes.phone);
        await mount(<BlockOptionsFixture viewport="phone" />);
        await waitForBlockOptionsFixture(page, { blockId: bush });

        const canvas = await page.locator('canvas').boundingBox();
        expect(canvas).toMatchObject(blockOptionsFixtureStageSizes.phone);
        await openBlockOptions(page, bush, 'touch');
        await expect.poll(() => readEditingMode(page)).toBe('menu');
        await captureBlockOptionsReview(page, {
            path: test.info().outputPath('harness-phone-menu.png'),
        });

        // Sky above the garden, below the top HUD: only the canvas is there.
        const sky = { x: 180, y: 150 };
        expect(
            await page.evaluate(
                ({ x, y }) => document.elementFromPoint(x, y)?.tagName,
                sky,
            ),
        ).toBe('CANVAS');
        const touch = await createBlockOptionsTouch(page);
        try {
            await touch.start(sky);
            await touch.end();
        } finally {
            await touch.detach();
        }
        await expect.poll(() => readEditingMode(page)).toBeNull();

        expect(errors).toEqual([]);
        expect(backend.writes).toEqual([]);
        expect(backend.unhandledGets).toEqual([]);
    });

    test('a CDP touch hold on instanced grass lifts it and the probe sees the pickup', async ({
        mount,
        page,
    }) => {
        const errors = collectPageErrors(page);
        const backend = await installBlockOptionsBackend(page);
        await page.setViewportSize(blockOptionsFixtureStageSizes.phone);
        await mount(<BlockOptionsFixture profileStats viewport="phone" />);
        const groundId = blockOptionsFixtureGroundId(0, 3);
        await waitForBlockOptionsFixture(page, { blockId: groundId });

        const point = await getBlockScreenPosition(page, groundId, 'top');
        const touch = await createBlockOptionsTouch(page);
        try {
            await touch.start(point);
            // The hold lifts the block after about 320 ms.
            await expect
                .poll(
                    async () =>
                        (await readBlockOptionsProbe(page))?.pickupBlockId,
                    { timeout: 3000 },
                )
                .toBe(groundId);
            const lifted = await readBlockOptionsProbe(page);
            expect(lifted?.camera.placementLocked).toBe(true);
            // It then follows the finger as smoothly as the camera moves.
            await expect.poll(() => readTargetFramesPerSecond(page)).toBe(60);
            await captureBlockOptionsReview(page, {
                path: test.info().outputPath('harness-phone-touch-hold.png'),
            });
            await touch.end();
        } finally {
            await touch.detach();
        }
        await expect
            .poll(
                async () => (await readBlockOptionsProbe(page))?.pickupBlockId,
            )
            .toBeNull();
        await expect
            .poll(() => readTargetFramesPerSecond(page))
            .toBeLessThanOrEqual(30);

        expect(errors).toEqual([]);
        // What a hold-release without moving sends today is WP-4's concern
        // (D1); record it for the report instead of asserting it here.
        test.info().annotations.push({
            type: 'hold-release writes',
            description: JSON.stringify(
                backend.writes.map(({ method, path, body }) => ({
                    method,
                    path,
                    body,
                })),
            ),
        });
    });

    test('a lifted water block ends its bounce', async ({ mount, page }) => {
        const errors = collectPageErrors(page);
        await installBlockOptionsBackend(page);
        await page.setViewportSize(blockOptionsFixtureStageSizes.phone);
        const waterId = blockOptionsFixtureGroundId(0, 3);
        const stacks = createBlockOptionsFixtureStacks();
        for (const block of stacks.flatMap(({ blocks }) => blocks)) {
            if (block.id === waterId) block.name = 'Block_Water';
        }
        await mount(<BlockOptionsFixture stacks={stacks} viewport="phone" />);
        await waitForBlockOptionsFixture(page, { blockId: waterId });

        const point = await getBlockScreenPosition(page, waterId, 'top');
        const touch = await createBlockOptionsTouch(page);
        try {
            await touch.start(point);
            await expect
                .poll(
                    async () =>
                        (await readBlockOptionsProbe(page))?.pickupBlockId,
                )
                .toBe(waterId);
            await touch.end();
        } finally {
            await touch.detach();
        }
        // An open bounce holds back every later shadow refresh.
        await expect
            .poll(
                async () =>
                    (await readBlockOptionsProbe(page))?.openBounceCount,
            )
            .toBe(0);
        expect(errors).toEqual([]);
    });
});

for (const variant of [
    { name: 'sandbox garden', sandbox: true, localSandbox: false },
    { name: 'local sandbox', sandbox: false, localSandbox: true },
]) {
    test(`mounts the ${variant.name} and opens the pop-up state`, async ({
        mount,
        page,
    }) => {
        const errors = collectPageErrors(page);
        const backend = await installBlockOptionsBackend(page);
        await page.setViewportSize(blockOptionsFixtureStageSizes.desktop);
        await mount(
            <BlockOptionsFixture
                sandbox={variant.sandbox}
                localSandbox={variant.localSandbox}
            />,
        );
        await waitForBlockOptionsFixture(page, { blockId: beachBall });

        const snapshot = await readBlockOptionsProbe(page);
        expect(snapshot?.garden?.isSandbox).toBe(true);
        if (variant.localSandbox) {
            expect(snapshot?.garden?.id).toBe(0);
        }
        // Sandbox gardens show no sunflower balance, as in the game HUD.
        await expect(
            page.locator('[data-block-options-fixture-balance]'),
        ).toHaveCount(0);

        await openBlockOptions(page, beachBall);
        await expect.poll(() => readEditingMode(page)).toBe('menu');
        await captureBlockOptionsReview(page, {
            path: test
                .info()
                .outputPath(
                    `harness-${variant.localSandbox ? 'local-sandbox' : 'sandbox'}-menu.png`,
                ),
        });
        await page.evaluate(() =>
            window.__blockOptionsProbe?.closeBlockEditing(),
        );
        await expect.poll(() => readEditingMode(page)).toBeNull();

        expect(errors).toEqual([]);
        expect(backend.writes).toEqual([]);
        expect(backend.unhandledGets).toEqual([]);
    });
}
