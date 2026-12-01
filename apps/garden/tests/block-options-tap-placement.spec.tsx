import type { Locator, Page } from '@playwright/test';
import { BlockOptionsFixture } from '../../../packages/game/tests/BlockOptionsFixture';
import {
    blockOptionsFixtureGardenId,
    blockOptionsFixtureStageSizes,
} from '../../../packages/game/tests/blockOptionsFixtureData';
import {
    collectPageErrors,
    createBlockOptionsTouch,
    installBlockOptionsBackend,
    readBlockOptionsProbe,
    waitForBlockOptionsFixture,
} from './blockOptionsTestSupport';
import { expect as baseExpect, test } from './webglComponentTest';

// Tap-then-confirm placement on phones (#5928) in the real garden scene:
// the item tapped in the tray waits in the garden, its handle drags it
// without panning the camera, a garden tap moves it, and "Postavi" buys it
// once where it stands, then saves its turn. Every write is stubbed and
// recorded by the block-options harness backend.

test.setTimeout(90_000);
// One frame of the fixture garden can take a second or more on the CI
// software renderer, so assertions wait longer than the default 5 s.
const expect = baseExpect.configure({ timeout: 15_000 });

test.use({ hasTouch: true, viewport: blockOptionsFixtureStageSizes.phone });

const placePath = new RegExp(
    `^/api/gardens/${blockOptionsFixtureGardenId.toString()}/blocks$`,
    'u',
);
const rotatePath = new RegExp(
    `^/api/gardens/${blockOptionsFixtureGardenId.toString()}/blocks/tap-placed-1$`,
    'u',
);

/** The harness backend, answering the purchase with a placed block id. */
function installTapPlacementBackend(page: Page) {
    return installBlockOptionsBackend(page, {
        respondToWrite: (write) =>
            write.method === 'POST' && placePath.test(write.path)
                ? { json: { id: 'tap-placed-1', variant: null } }
                : undefined,
    });
}

/** Taps Blokovi → Kamen → the stone socket in the phone sheet. */
async function tapStone(page: Page) {
    await page.getByRole('button', { name: 'Blokovi', exact: true }).tap();
    await page.getByRole('button', { name: 'Kamen', exact: true }).tap();
    await page
        .locator(
            '[data-items-picker-layout="sheet"] [data-items-hud-entity="Block_Stone"]',
        )
        .tap();
    const handle = page.locator('[data-pending-placement-handle]');
    await expect(handle).toBeVisible();
    return handle;
}

async function readCell(handle: Locator) {
    return handle.getAttribute('data-pending-placement-cell');
}

async function readCamera(page: Page) {
    return (await readBlockOptionsProbe(page))?.camera ?? null;
}

async function centreOf(locator: Locator) {
    const box = await locator.boundingBox();
    if (!box) {
        throw new Error('The element has no box.');
    }
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('dragging the waiting item moves it without panning the camera, and Postavi places it there, turned', async ({
    mount,
    page,
}) => {
    const errors = collectPageErrors(page);
    const backend = await installTapPlacementBackend(page);
    await mount(<BlockOptionsFixture viewport="phone" itemsHud />);
    await waitForBlockOptionsFixture(page);

    const handle = await tapStone(page);
    const startCell = await readCell(handle);
    await expect(page.locator('[data-pending-placement-hint]')).toHaveAttribute(
        'data-pending-placement-hint',
        'ready',
    );
    const cameraBefore = await readCamera(page);
    expect(cameraBefore).not.toBeNull();

    const from = await centreOf(handle);
    const touch = await createBlockOptionsTouch(page);
    try {
        await touch.start(from);
        await touch.dragTo({ x: from.x - 80, y: from.y + 50 }, 12);
        await expect(handle).toHaveAttribute('data-dragging', 'true');
        await touch.end();
    } finally {
        await touch.detach();
    }

    await expect(handle).toHaveAttribute('data-dragging', 'false');
    const movedCell = await readCell(handle);
    expect(movedCell).not.toBe(startCell);
    // The finger moved the item, not the view.
    expect(await readCamera(page)).toEqual(cameraBefore);
    expect(backend.writes).toEqual([]);

    await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();
    await page.getByRole('button', { name: /Postavi/u }).tap();

    await expect.poll(() => backend.writes.length).toBe(2);
    const [x, z] = (movedCell ?? '').split(',').map(Number);
    expect(backend.writesTo(placePath, 'POST')).toHaveLength(1);
    expect(backend.writes[0].body).toMatchObject({
        blockName: 'Block_Stone',
        position: { x, y: z },
    });
    expect(backend.writesTo(rotatePath, 'PUT')).toHaveLength(1);
    expect(backend.writes[1].body).toEqual({ rotation: 1 });
    await expect(handle).toHaveCount(0);
    expect(errors).toEqual([]);
});

test('a tap on a visible grass top places the item in that cell and opens no block options', async ({
    mount,
    page,
}) => {
    const errors = collectPageErrors(page);
    const backend = await installTapPlacementBackend(page);
    await mount(<BlockOptionsFixture viewport="phone" itemsHud />);
    await waitForBlockOptionsFixture(page);

    // Grass can support furniture, so the selected surface can be confirmed.
    await page.getByRole('button', { name: 'Dekoracija', exact: true }).tap();
    await page.getByRole('button', { name: 'Namještaj', exact: true }).tap();
    await page
        .locator(
            '[data-items-picker-layout="sheet"] [data-items-hud-entity="Stool"]',
        )
        .tap();
    const handle = page.locator('[data-pending-placement-handle]');
    await expect(handle).toBeVisible();
    await expect(handle).not.toHaveAttribute(
        'data-pending-placement-cell',
        '2,-2',
    );
    const point = await page.evaluate(() =>
        window.__blockOptionsProbe?.projectWorld(2.25, 0.4, -1.75),
    );
    if (!point) {
        throw new Error('The grass top is outside the viewport.');
    }

    await page.touchscreen.tap(point.x, point.y);

    await expect(handle).toHaveAttribute('data-pending-placement-cell', '2,-2');
    expect(
        await page.evaluate(
            () => window.__blockOptionsProbe?.blockEditing?.mode ?? null,
        ),
    ).toBeNull();

    expect(backend.writes).toEqual([]);
    const confirm = page.getByRole('button', { name: /Postavi/u });
    await expect(confirm).toBeEnabled();
    await confirm.tap();
    await expect.poll(() => backend.writes.length).toBe(1);
    expect(backend.writes[0]).toMatchObject({
        method: 'POST',
        path: `/api/gardens/${blockOptionsFixtureGardenId}/blocks`,
        body: {
            blockName: 'Stool',
            position: { x: 2, y: -2 },
        },
    });
    await expect(handle).toHaveCount(0);
    expect(errors).toEqual([]);
});

test('a failed mouse pointer capture leaves the camera free to pan', async ({
    mount,
    page,
}) => {
    const backend = await installTapPlacementBackend(page);
    await mount(<BlockOptionsFixture viewport="phone" itemsHud />);
    await waitForBlockOptionsFixture(page);

    const handle = await tapStone(page);
    await handle.evaluate((button) => {
        button.setPointerCapture = () => {
            throw new DOMException('Capture unavailable');
        };
    });
    const from = await centreOf(handle);
    const startCell = await readCell(handle);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 20, from.y);
    await expect(handle).toHaveAttribute('data-dragging', 'false');
    const panStart = { x: from.x, y: Math.max(120, from.y - 160) };
    await page.mouse.move(panStart.x, panStart.y);
    await page.mouse.up();

    const cameraBefore = await readCamera(page);
    await page.mouse.down();
    await page.mouse.move(panStart.x - 90, panStart.y + 35, { steps: 10 });
    await page.mouse.up();
    await expect.poll(() => readCamera(page)).not.toEqual(cameraBefore);
    expect(await readCell(handle)).toBe(startCell);
    expect(backend.writes).toEqual([]);
});

test('a finger drag on the garden still pans the view while the item waits', async ({
    mount,
    page,
}) => {
    const errors = collectPageErrors(page);
    const backend = await installTapPlacementBackend(page);
    await mount(<BlockOptionsFixture viewport="phone" itemsHud />);
    await waitForBlockOptionsFixture(page);

    const handle = await tapStone(page);
    const startCell = await readCell(handle);
    const cameraBefore = await readCamera(page);
    const from = await centreOf(handle);
    const panStart = { x: from.x, y: Math.max(140, from.y - 160) };

    const touch = await createBlockOptionsTouch(page);
    try {
        await touch.start(panStart);
        await touch.dragTo({ x: panStart.x - 90, y: panStart.y + 40 }, 12);
        await touch.end();
    } finally {
        await touch.detach();
    }

    // The view moved; the item kept its cell.
    await expect.poll(() => readCamera(page)).not.toEqual(cameraBefore);
    expect(await readCell(handle)).toBe(startCell);
    expect(backend.writes).toEqual([]);
    expect(errors).toEqual([]);
});
