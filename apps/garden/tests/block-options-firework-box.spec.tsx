import type { Page } from '@playwright/test';
import type { JSX } from 'react';
import { fireworkBoxes } from '../../../packages/game/src/fireworkBoxes/fireworkBoxes';
import { fireworkBoxMouthHeights } from '../../../packages/game/src/fireworkBoxes/lightFireworkBox';
import { BlockOptionsFixture } from '../../../packages/game/tests/BlockOptionsFixture';
import {
    blockOptionsFixtureBlockIds,
    blockOptionsFixtureGardenId,
    blockOptionsFixtureStageSizes,
    createBlockOptionsFixtureBlockData,
    createBlockOptionsFixtureGarden,
    createBlockOptionsFixtureStacks,
} from '../../../packages/game/tests/blockOptionsFixtureData';
import {
    captureBlockOptionsReview,
    collectPageErrors,
    createBlockOptionsTouch,
    doubleClickWithMouse,
    getBlockScreenPosition,
    installBlockOptionsBackend,
    readBlockOptionsProbe,
    waitForBlockOptionsFixture,
} from './blockOptionsTestSupport';
import { expect as baseExpect, test } from './webglComponentTest';

// A tap lights a firework box exactly once. Turning, holding, dragging and
// Expand keep working on it and light nothing.

test.setTimeout(90_000);
// As in block-options-gesture.spec.tsx: a frame can take a second on CI.
const expect = baseExpect.configure({ timeout: 15_000 });

/** Longer than a deferred single tap, so a second launch would show. */
const tapSettleMs = 700;
const cells = [
    { x: 0, z: 2 },
    { x: 2, z: 0 },
    { x: -1, z: 3 },
    { x: 1, z: 1 },
    { x: -1, z: 1 },
    { x: 3, z: 3 },
    { x: 0, z: -2 },
];
const boxes = fireworkBoxes.map(({ name }, index) => ({
    id: `box-${name}`,
    name,
    cell: cells[index] ?? { x: 0, z: 0 },
}));
const [peony] = boxes;
if (!peony) throw new Error('Expected a firework box');

async function mountBoxes(
    page: Page,
    mount: (component: JSX.Element) => Promise<unknown>,
    viewport: 'desktop' | 'phone' = 'desktop',
) {
    const errors = collectPageErrors(page);
    const stacks = createBlockOptionsFixtureStacks();
    for (const { id, name, cell } of boxes) {
        stacks
            .find(
                ({ position }) =>
                    position.x === cell.x && position.z === cell.z,
            )
            ?.blocks.push({ id, name, rotation: 2 });
    }
    const backend = await installBlockOptionsBackend(page, {
        garden: createBlockOptionsFixtureGarden({ stacks }),
    });
    await page.setViewportSize(blockOptionsFixtureStageSizes[viewport]);
    await mount(<BlockOptionsFixture stacks={stacks} viewport={viewport} />);
    await waitForBlockOptionsFixture(page, { blockId: peony?.id });
    await expect
        .poll(
            async () =>
                (await readBlockOptionsProbe(page))?.pendingEntityBlockIds,
        )
        .toEqual([]);
    return { backend, errors };
}

function readLaunches(page: Page) {
    return page.evaluate(
        () => window.__blockOptionsProbe?.fireworkBoxLaunches() ?? [],
    );
}

function countGlows(page: Page, name: string) {
    return page.evaluate(
        (prefix) => window.__blockOptionsProbe?.countObjects(prefix) ?? 0,
        `${name}_Glow`,
    );
}

function readMode(page: Page) {
    return page.evaluate(
        () => window.__blockOptionsProbe?.blockEditing?.mode ?? null,
    );
}

test('a tap lights each firework box once, and again only after it is out', async ({
    mount,
    page,
}) => {
    const { backend, errors } = await mountBoxes(page, mount);
    const ground = createBlockOptionsFixtureBlockData().find(
        ({ information }) => information.name === 'Block_Grass',
    );
    if (!ground) throw new Error('Expected the ground block');

    for (const [index, { id, name, cell }] of boxes.entries()) {
        expect(await countGlows(page, name)).toBe(0);
        const point = await getBlockScreenPosition(page, id);
        await page.mouse.click(point.x, point.y);
        await expect
            .poll(async () => (await readLaunches(page)).length)
            .toBe(index + 1);
        const launch = (await readLaunches(page)).at(-1);
        expect(launch).toMatchObject({ id: index + 1, blockId: id, box: name });
        expect(launch?.position.x).toBe(cell.x);
        expect(launch?.position.z).toBe(cell.z);
        expect(launch?.position.y).toBeCloseTo(
            ground.attributes.height + fireworkBoxMouthHeights[name],
            5,
        );
        await expect.poll(() => countGlows(page, name)).toBe(1);
    }
    // One more lamp would compile every lit material in the garden again.
    expect(
        await page.evaluate(() =>
            window.__blockOptionsProbe?.countObjects('GardenLight:'),
        ),
    ).toBe(0);
    await captureBlockOptionsReview(page, {
        path: test.info().outputPath('firework-boxes-lit.png'),
    });

    // A box that is firing ignores another tap.
    const point = await getBlockScreenPosition(page, peony.id);
    await page.mouse.click(point.x, point.y);
    await page.waitForTimeout(tapSettleMs);
    expect((await readLaunches(page)).map(({ id }) => id)).toEqual(
        boxes.map((_, index) => index + 1),
    );

    await page.evaluate(
        (id) => window.__blockOptionsProbe?.finishFireworkBox(id),
        peony.id,
    );
    await expect.poll(() => countGlows(page, peony.name)).toBe(0);
    await page.mouse.click(point.x, point.y);
    await expect
        .poll(async () => (await readLaunches(page)).at(-1))
        .toMatchObject({ id: boxes.length + 1, blockId: peony.id });

    expect(await readMode(page)).toBeNull();
    // Lighting a box is free and is not saved.
    expect(backend.writes).toEqual([]);
    expect(errors).toEqual([]);
});

test('a double click turns a firework box and lights nothing', async ({
    mount,
    page,
}) => {
    const { backend, errors } = await mountBoxes(page, mount);
    const point = await getBlockScreenPosition(page, peony.id);
    // On a fresh page the game can miss the first double click on any block.
    await expect(async () => {
        if (backend.writes.length === 0)
            await doubleClickWithMouse(page, point);
        await baseExpect
            .poll(() => backend.writes.length, { timeout: 2_000 })
            .toBe(1);
    }).toPass();
    expect(backend.writes.map(({ method, path }) => [method, path])).toEqual([
        [
            'PUT',
            `/api/gardens/${blockOptionsFixtureGardenId}/blocks/${peony.id}`,
        ],
    ]);
    await page.waitForTimeout(tapSettleMs);
    expect(await readLaunches(page)).toEqual([]);
    expect(errors).toEqual([]);
});

test('holding a firework box opens its options and dragging moves it, unlit', async ({
    mount,
    page,
}) => {
    const { backend, errors } = await mountBoxes(page, mount);
    const pickup = () =>
        page.evaluate(() => window.__blockOptionsProbe?.pickupBlockId ?? null);
    const point = await getBlockScreenPosition(page, peony.id);
    const lift = async () => {
        await page.mouse.move(point.x, point.y, { steps: 4 });
        await page.mouse.down();
        await expect.poll(pickup).toBe(peony.id);
    };

    await lift();
    await page.mouse.up();
    await expect.poll(() => readMode(page)).toBe('menu');
    await page.keyboard.press('Escape');
    await expect.poll(() => readMode(page)).toBeNull();
    expect(backend.writes).toEqual([]);
    // Past the guard against a click left over from the pop-up.
    await page.waitForTimeout(tapSettleMs);

    const step = await page.evaluate(() => {
        const from = window.__blockOptionsProbe?.projectWorld(0, 0, 0);
        const to = window.__blockOptionsProbe?.projectWorld(1, 0, 0);
        return from && to ? { x: to.x - from.x, y: to.y - from.y } : null;
    });
    if (!step) throw new Error('Expected the probe to project a cell');
    await lift();
    await page.mouse.move(point.x + step.x, point.y + step.y, { steps: 12 });
    await page.mouse.up();
    await expect
        .poll(() => backend.writes.map(({ method, path }) => [method, path]))
        .toEqual([
            ['PATCH', `/api/gardens/${blockOptionsFixtureGardenId}/stacks`],
        ]);
    await page.waitForTimeout(tapSettleMs);
    expect(await readLaunches(page)).toEqual([]);
    expect(errors).toEqual([]);
});

test('panning the garden from a firework box leaves it unlit', async ({
    mount,
    page,
}) => {
    const { backend, errors } = await mountBoxes(page, mount);
    const readTarget = async () =>
        (await readBlockOptionsProbe(page))?.camera.target;
    const target = await readTarget();
    const point = await getBlockScreenPosition(page, peony.id);
    // Moving at once, before the hold, pans. The box follows the pointer, so
    // the release is a click on it.
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x + 60, point.y + 36, { steps: 6 });
    await page.mouse.up();
    await expect.poll(readTarget).not.toEqual(target);
    await page.waitForTimeout(tapSettleMs);
    expect(await readLaunches(page)).toEqual([]);
    expect(await countGlows(page, peony.name)).toBe(0);
    expect(backend.writes).toEqual([]);
    expect(errors).toEqual([]);
});

test('an Expand corner tap on a firework box leaves it unlit', async ({
    mount,
    page,
}) => {
    const { errors } = await mountBoxes(page, mount);
    const readCorner = () =>
        page.evaluate(() => {
            const editing = window.__blockOptionsProbe?.blockEditing;
            return editing?.mode === 'expand' ? editing.corner : null;
        });
    expect(
        await page.evaluate(
            (id) => window.__blockOptionsProbe?.startBlockExpand(id) ?? null,
            blockOptionsFixtureBlockIds.bush,
        ),
    ).toEqual({ ok: true });
    await expect(page.locator('[data-block-expand-handle]')).toHaveCount(1);
    const corner = await readCorner();
    const point = await getBlockScreenPosition(page, peony.id);
    await page.mouse.move(point.x, point.y, { steps: 4 });
    await page.mouse.click(point.x, point.y);
    await expect.poll(readCorner).not.toEqual(corner);
    await page.waitForTimeout(tapSettleMs);
    expect(await readMode(page)).toBe('expand');
    expect(await readLaunches(page)).toEqual([]);
    expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
    test.use({ hasTouch: true });

    test('one touch lights a firework box once, in its still version', async ({
        mount,
        page,
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const { backend, errors } = await mountBoxes(page, mount, 'phone');
        const touch = await createBlockOptionsTouch(page);
        try {
            await touch.hold(await getBlockScreenPosition(page, peony.id), 40);
        } finally {
            await touch.detach();
        }
        await expect.poll(() => countGlows(page, peony.name)).toBe(1);
        await page.waitForTimeout(tapSettleMs);
        expect(await readLaunches(page)).toMatchObject([
            { id: 1, blockId: peony.id },
        ]);
        // Nothing flickers, so the lit box asks for no more frames.
        const readFrames = async () =>
            (await readBlockOptionsProbe(page))?.frames;
        const before = await readFrames();
        await page.waitForTimeout(tapSettleMs);
        expect(await readFrames()).toBe(before);
        await captureBlockOptionsReview(page, {
            path: test.info().outputPath('firework-box-still.png'),
        });
        expect(backend.writes).toEqual([]);
        expect(errors).toEqual([]);
    });

    test('a finger that shakes a little still lights a firework box', async ({
        mount,
        page,
    }) => {
        const { errors } = await mountBoxes(page, mount, 'phone');
        const point = await getBlockScreenPosition(page, peony.id);
        const touch = await createBlockOptionsTouch(page);
        try {
            await touch.start(point);
            await touch.dragTo({ x: point.x + 4, y: point.y + 3 }, 3);
            await touch.end();
        } finally {
            await touch.detach();
        }
        await expect
            .poll(async () => (await readLaunches(page)).length)
            .toBe(1);
        expect(errors).toEqual([]);
    });
});
