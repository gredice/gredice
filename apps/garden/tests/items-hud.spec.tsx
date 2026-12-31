import { autumnAsterPots } from '@gredice/js/autumnAsterPots';
import { autumnBlanketBench } from '@gredice/js/autumnBlanketBench';
import { autumnEntrances } from '@gredice/js/autumnEntrances';
import { autumnGrasses } from '@gredice/js/autumnGrasses';
import { autumnLeafPiles } from '@gredice/js/autumnLeafPiles';
import { autumnShrub } from '@gredice/js/autumnShrub';
import { birdFeeder } from '@gredice/js/birdFeeder';
import { chestnutRoastingCart } from '@gredice/js/chestnutRoastingCart';
import { fallenLog } from '@gredice/js/fallenLog';
import {
    fireworkBoxCollection,
    fireworkBoxNames,
} from '@gredice/js/fireworkBoxes';
import { gardenBrazier } from '@gredice/js/gardenBrazier';
import { gardenScarecrow } from '@gredice/js/gardenScarecrow';
import { gardenTeaTable } from '@gredice/js/gardenTeaTable';
import { halloweenAccents } from '@gredice/js/halloweenAccents';
import { harvestCrates } from '@gredice/js/harvestCrates';
import { harvestPumpkins } from '@gredice/js/harvestPumpkins';
import { harvestWheelbarrow } from '@gredice/js/harvestWheelbarrow';
import { hedgehogShelter } from '@gredice/js/hedgehogShelter';
import { leafRake } from '@gredice/js/leafRake';
import { pumpkinLanterns } from '@gredice/js/pumpkinLanterns';
import { seasonalMaple } from '@gredice/js/seasonalMaple';
import { seedDryingRack } from '@gredice/js/seedDryingRack';
import { stackedFirewood } from '@gredice/js/stackedFirewood';
import { winterCollection } from '@gredice/js/winterCollection';
import { woodlandArrangements } from '@gredice/js/woodlandArrangements';
import { woodlandMushrooms } from '@gredice/js/woodlandMushrooms';
import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page } from '@playwright/test';
import { createBlockOptionsTouch } from './blockOptionsTestSupport';
import {
    ActiveItemsHudDropTargetStory,
    CloseupBottomHudStory,
    ControlsTooltipCloseupStory,
    HorseItemsHudStory,
    ItemsHudAlignmentStory,
    ItemsHudCameraTargetStory,
    ItemsHudControlsTooltipStory,
    ItemsHudDragStateStory,
    ItemsHudDropTargetStory,
    ItemsHudTapPlacementStory,
    LayoutItemsHudStory,
    LocalSandboxItemsHudStory,
    LowSunflowerBalanceItemsHudDragStateStory,
    LowSunflowerBalanceItemsHudStory,
    SandboxItemsHudDropTargetStory,
    SandboxItemsHudStory,
    WinterItemsHudStory,
} from './ItemsHudStory';
import { settleMotion } from './motionTestSupport';

const TABLET_VIEWPORT = { width: 820, height: 1180 };
const MOBILE_VIEWPORT = { width: 390, height: 844 };
const SHORT_MOBILE_VIEWPORT = { width: 414, height: 420 };
test('farm layout offers physical beds and permitted items without opening the shop', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const picks: string[] = [];
    await mount(<LayoutItemsHudStory onPick={(value) => picks.push(value)} />);
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Gredice').click();
    await page.getByPlaceholder('Traži oznaku').fill('2');
    await expect(button('Gredica 1')).toHaveCount(0);
    await button('Gredica 2 · prazna').click();
    await button('Alat').click();
    await expect(
        page.locator('[data-items-hud-entity="ShovelSmall"]'),
    ).toBeVisible();
    await expect(
        page.locator('[data-items-hud-entity="GardenBox"]'),
    ).toHaveCount(0);
    await expect.poll(() => picks).toEqual(['2']);
});

test('dragging a physical bed or tool from the farm tray emits one drop and no tap', async ({
    mount,
    page,
}) => {
    const taps: string[] = [];
    await mount(<LayoutItemsHudStory onPick={(value) => taps.push(value)} />);
    const drag = page.getByTestId('hud-placement-drag-state');
    for (const [category, target, name] of [
        [
            'Gredice',
            page.getByRole('button', {
                name: 'Gredica 2 · prazna',
                exact: true,
            }),
            'Raised_Bed:2',
        ],
        [
            'Alat',
            page.locator('[data-items-hud-entity="ShovelSmall"]'),
            'ShovelSmall',
        ],
    ] as const) {
        await page.getByRole('button', { name: category, exact: true }).click();
        await dragLocatorByMouse(page, target);
        await expect(drag).toHaveText(`${name}:drag`);
        await page.mouse.up();
        await expect(drag).toHaveText(`${name}:drop`);
        await page.getByTestId('finish-hud-placement-drop').click();
        await expect(drag).toHaveText('idle');
    }
    expect(taps).toEqual([]);
});

const newBlockCatalogItems = [
    {
        label: hedgehogShelter.information.label,
        price: hedgehogShelter.sunflowers,
        picker: 'Dekoracija',
    },
    ...halloweenAccents.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Dekoracija',
    })),
    ...pumpkinLanterns.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Dekoracija',
    })),
    {
        label: birdFeeder.information.label,
        price: birdFeeder.sunflowers,
        picker: 'Dekoracija',
    },
    {
        label: seasonalMaple.information.label,
        price: seasonalMaple.sunflowers,
        picker: 'Dekoracija',
    },
    ...autumnEntrances.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Dekoracija',
    })),
    ...woodlandArrangements.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Dekoracija',
    })),
    {
        label: seedDryingRack.information.label,
        price: seedDryingRack.sunflowers,
        picker: 'Dekoracija',
    },
    ...autumnGrasses.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Dekoracija',
    })),
    {
        label: gardenBrazier.information.label,
        price: gardenBrazier.sunflowers,
        picker: 'Dekoracija',
    },
    {
        label: stackedFirewood.information.label,
        price: stackedFirewood.sunflowers,
        picker: 'Dekoracija',
    },
    {
        label: chestnutRoastingCart.information.label,
        price: chestnutRoastingCart.sunflowers,
        picker: 'Dekoracija',
    },
    {
        label: gardenTeaTable.information.label,
        price: gardenTeaTable.sunflowers,
        picker: 'Dekoracija',
    },
    {
        label: autumnBlanketBench.information.label,
        price: autumnBlanketBench.sunflowers,
        picker: 'Dekoracija',
    },
    {
        label: leafRake.information.label,
        price: leafRake.sunflowers,
        picker: 'Dekoracija',
    },
    ...autumnLeafPiles.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Dekoracija',
    })),
    {
        label: fallenLog.information.label,
        price: fallenLog.sunflowers,
        picker: 'Dekoracija',
    },
    {
        label: woodlandMushrooms.information.label,
        price: woodlandMushrooms.sunflowers,
        picker: 'Dekoracija',
    },
    {
        label: autumnShrub.information.label,
        price: autumnShrub.sunflowers,
        picker: 'Dekoracija',
    },
    ...autumnAsterPots.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Dekoracija',
    })),
    {
        label: harvestWheelbarrow.information.label,
        price: harvestWheelbarrow.sunflowers,
        picker: 'Dekoracija',
    },
    ...harvestCrates.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Dekoracija',
    })),
    {
        label: gardenScarecrow.information.label,
        price: gardenScarecrow.sunflowers,
        picker: 'Dekoracija',
    },
    ...harvestPumpkins.map((item) => ({
        label: item.information.label,
        price: item.sunflowers,
        picker: 'Ukrasne bundeve',
    })),
    { label: 'Kućica za zeca', price: 350, picker: 'Ljubimci' },
    { label: 'Kokošinjac', price: 500, picker: 'Ljubimci' },
    { label: 'Zaklon za kozu', price: 500, picker: 'Ljubimci' },
    { label: 'Staja za konja', price: 500, picker: 'Ljubimci' },
    { label: 'Obor za praščića', price: 500, picker: 'Ljubimci' },
    { label: 'Zaklon za kravu', price: 850, picker: 'Ljubimci' },
    { label: 'Tor za ovcu', price: 500, picker: 'Ljubimci' },
    { label: 'Bijela ograda', price: 5, picker: 'Ograde' },
    { label: 'Kamena ograda', price: 5, picker: 'Ograde' },
    { label: 'Ograda od poliranog kamena', price: 5, picker: 'Ograde' },
    { label: 'Vrata za drvenu ogradu', price: 8, picker: 'Ograde' },
    { label: 'Vrata za bijelu ogradu', price: 8, picker: 'Ograde' },
    { label: 'Vrata za kamenu ogradu', price: 8, picker: 'Ograde' },
    {
        label: 'Vrata za ogradu od poliranog kamena',
        price: 8,
        picker: 'Ograde',
    },
    { label: 'Kamena staza', price: 50, picker: 'Dekoracija' },
    { label: 'Ribarska barka', price: 150, picker: 'Dekoracija' },
    { label: 'Emajlirana vrtna lampa', price: 80, picker: 'Rasvjeta' },
    {
        label: 'Dvostruki drveni rasvjetni stup',
        price: 120,
        picker: 'Rasvjeta',
    },
    { label: 'Svjetleći luk od lijeske', price: 120, picker: 'Rasvjeta' },
    { label: 'Fenjer od starog crijepa', price: 40, picker: 'Rasvjeta' },
    { label: 'Pleteni vrtni fenjer', price: 60, picker: 'Rasvjeta' },
    { label: 'Drveni ručni fenjer', price: 50, picker: 'Rasvjeta' },
    { label: 'Mjesečeva bačva', price: 100, picker: 'Rasvjeta' },
] as const;

/**
 * Waits until the picker has arrived: the phone sheet slides up from the
 * dock and its items pop in, so geometry read earlier is mid-motion.
 */
async function waitForPickerMotion(locator: Locator) {
    await settleMotion(locator);
}

/** Waits for the picker an item sits in, or for the item when it has none. */
async function waitForItemPickerMotion(item: Locator) {
    const picker = item.locator(
        'xpath=ancestor::*[@data-items-picker-content][1]',
    );
    await settleMotion((await picker.count()) > 0 ? picker : item);
}

async function dragLocatorByMouse(page: Page, locator: Locator) {
    // The picker pops open and its items pop in: aim once they stand still.
    await waitForItemPickerMotion(locator);
    await locator.hover();
    const box = await locator.boundingBox();
    expect(box).not.toBeNull();

    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 96, { steps: 6 });
    return { x, y: y - 96 };
}

async function dispatchTouchDrag({
    endEvent,
    locator,
    page,
}: {
    endEvent: 'pointercancel' | 'pointerup';
    locator: Locator;
    page: Page;
}) {
    const box = await locator.boundingBox();
    expect(box).not.toBeNull();

    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
    const pointerId = 41;

    await locator.dispatchEvent('pointerdown', {
        bubbles: true,
        button: 0,
        buttons: 1,
        clientX: x,
        clientY: y,
        isPrimary: true,
        pointerId,
        pointerType: 'touch',
    });
    await page.locator('body').dispatchEvent('pointermove', {
        bubbles: true,
        button: 0,
        buttons: 1,
        clientX: x,
        clientY: y - 96,
        isPrimary: true,
        pointerId,
        pointerType: 'touch',
    });
    await page.locator('body').dispatchEvent(endEvent, {
        bubbles: true,
        button: 0,
        buttons: endEvent === 'pointerup' ? 0 : 1,
        clientX: x,
        clientY: y - 96,
        isPrimary: true,
        pointerId,
        pointerType: 'touch',
    });
    return pointerId;
}

function getPlacementRequestPosition(body: unknown) {
    if (typeof body !== 'object' || body === null || !('position' in body)) {
        return null;
    }

    const { position } = body;
    if (
        typeof position !== 'object' ||
        position === null ||
        !('x' in position) ||
        !('y' in position) ||
        typeof position.x !== 'number' ||
        typeof position.y !== 'number'
    ) {
        return null;
    }

    return {
        x: position.x,
        y: position.y,
    };
}

test('item picker stays centered on tablet layouts', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    const picker = page.locator('[data-items-hud]');
    await expect(picker).toBeVisible();

    const pickerBox = await picker.boundingBox();
    expect(pickerBox).not.toBeNull();

    const pickerCenter = (pickerBox?.x ?? 0) + (pickerBox?.width ?? 0) / 2;
    expect(
        Math.abs(pickerCenter - TABLET_VIEWPORT.width / 2),
    ).toBeLessThanOrEqual(1);
    expect((pickerBox?.x ?? 0) + (pickerBox?.width ?? 0)).toBeLessThanOrEqual(
        TABLET_VIEWPORT.width,
    );
});

test('phone dock stops at a phone width on small tablets', async ({
    mount,
    page,
}) => {
    // iPad mini in portrait: below the tablet breakpoint, so still the dock.
    const viewport = { width: 744, height: 1133 };
    await page.setViewportSize(viewport);
    await mount(<ItemsHudAlignmentStory />);

    const dock = page.locator('[data-items-hud]');
    await expect(dock).toBeVisible();
    const dockBox = await dock.boundingBox();
    if (!dockBox) throw new Error('Missing dock bounds');

    // 26rem, the width the dock fills on the widest phones.
    expect(dockBox.width).toBeLessThanOrEqual(416.5);
    expect(
        Math.abs(dockBox.x + dockBox.width / 2 - viewport.width / 2),
    ).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Dekoracija', exact: true }).click();
    const sheet = page.locator('[data-items-picker-layout="sheet"]');
    await expect(sheet).toBeVisible();
    const sheetBox = await sheet.boundingBox();
    if (!sheetBox) throw new Error('Missing sheet bounds');
    expect(Math.abs(sheetBox.width - dockBox.width)).toBeLessThanOrEqual(1);
});

test('phone dock fills the bottom edge on phones', async ({ mount, page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    const dock = page.locator('[data-items-hud]');
    await expect(dock).toBeVisible();
    const dockBox = await dock.boundingBox();
    if (!dockBox) throw new Error('Missing dock bounds');

    expect(Math.round(dockBox.x)).toBe(12);
    expect(Math.round(dockBox.width)).toBe(MOBILE_VIEWPORT.width - 24);
});

test('warms item thumbnails one menu level ahead while idle', async ({
    mount,
    page,
}) => {
    const imageRequests: string[] = [];
    page.on('request', (request) => {
        if (request.resourceType() === 'image') {
            imageRequests.push(request.url());
        }
    });

    await mount(<ItemsHudAlignmentStory />);

    await expect
        .poll(() => imageRequests.join('\n'))
        .toContain('WoodenBench.webp');

    await page.getByRole('button', { name: 'Dekoracija' }).click();

    await expect
        .poll(() => imageRequests.join('\n'))
        .toContain('LemonadeStand.webp');
});

test('item picker floats above the bottom edge as a game card', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(SHORT_MOBILE_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    const picker = page.locator('[data-items-hud]');
    await expect(picker).toBeVisible();
    await page.waitForTimeout(350);

    const pickerBox = await picker.boundingBox();
    expect(pickerBox).not.toBeNull();

    const bottomGap =
        SHORT_MOBILE_VIEWPORT.height -
        ((pickerBox?.y ?? 0) + (pickerBox?.height ?? 0));
    expect(Math.round(bottomGap)).toBeGreaterThanOrEqual(4);

    const surfaceStyle = await picker.evaluate((node) => {
        const style = window.getComputedStyle(node);
        return {
            borderWidths: [
                style.borderTopWidth,
                style.borderRightWidth,
                style.borderBottomWidth,
                style.borderLeftWidth,
            ],
            boxShadow: style.boxShadow,
        };
    });

    // The cream game card's rim, thicker along the bottom.
    expect(surfaceStyle.borderWidths).toEqual(['3px', '3px', '6px', '3px']);
    expect(surfaceStyle.boxShadow).not.toBe('none');
});

test('bottom helper controls are left aligned', async ({ mount, page }) => {
    await page.setViewportSize(SHORT_MOBILE_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    const controls = page.getByTestId('bottom-controls');
    await expect(controls).toBeVisible();

    const controlsBox = await controls.boundingBox();
    expect(controlsBox).not.toBeNull();
    expect(Math.round(controlsBox?.x ?? 0)).toBe(0);
});

test('bottom hud slides out and disables controls in closeup view', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(SHORT_MOBILE_VIEWPORT);
    await mount(<CloseupBottomHudStory />);

    const controls = page.getByTestId('bottom-controls');
    const items = page.getByTestId('bottom-items');

    await expect(controls).toHaveAttribute('aria-hidden', 'true');
    await expect(items).toHaveAttribute('aria-hidden', 'true');
    await expect(controls).toHaveCSS('opacity', '0');
    await expect(items).toHaveCSS('opacity', '0');
    await expect(controls).toHaveCSS('pointer-events', 'none');
    await expect(items).toHaveCSS('pointer-events', 'none');

    await expect
        .poll(async () => {
            const boxes = await Promise.all([
                controls.boundingBox(),
                items.boundingBox(),
            ]);
            return boxes.every(
                (box) => box !== null && box.y >= SHORT_MOBILE_VIEWPORT.height,
            );
        })
        .toBe(true);
});

test('controls instructions clear the item picker on tablet layouts', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudControlsTooltipStory />);

    const picker = page.locator('[data-items-hud]');
    const guide = page.locator('[data-controls-tooltip-hud="open"]');
    const toggle = page.getByTitle('Sakrij kontrole');
    await expect(picker).toBeVisible();
    await expect(guide).toBeVisible();
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Pokupi / spusti')).toBeVisible();

    const pickerBox = await picker.boundingBox();
    const guideBox = await guide.boundingBox();
    expect(pickerBox).not.toBeNull();
    expect(guideBox).not.toBeNull();

    expect((guideBox?.y ?? 0) + (guideBox?.height ?? 0)).toBeLessThanOrEqual(
        (pickerBox?.y ?? 0) - 8,
    );

    const toggleBox = await toggle.boundingBox();
    expect(toggleBox).not.toBeNull();
    expect(guideBox?.x ?? 0).toBeLessThanOrEqual(toggleBox?.x ?? 0);
    expect((guideBox?.x ?? 0) + (guideBox?.width ?? 0)).toBeGreaterThanOrEqual(
        (toggleBox?.x ?? 0) + (toggleBox?.width ?? 0),
    );

    await toggle.click();
    await expect(guide).toHaveCount(0);
    await expect(page.getByTitle('Prikaži kontrole')).toHaveAttribute(
        'aria-expanded',
        'false',
    );
});

test('the controls help demonstration is a CSS animation that plays three rounds and rests under reduced motion', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ height: 800, width: 1280 });
    await mount(<ItemsHudControlsTooltipStory />);

    const board = page.locator('[data-controls-demo]');
    await expect(board).toBeVisible();
    const readAnimations = () =>
        board.evaluate((element) =>
            element.getAnimations().flatMap((animation) =>
                animation instanceof CSSAnimation
                    ? [
                          {
                              iterations:
                                  animation.effect?.getComputedTiming()
                                      .iterations,
                              name: animation.animationName,
                          },
                      ]
                    : [],
            ),
        );
    const readPhase = () =>
        board.evaluate((element) =>
            Number.parseFloat(
                getComputedStyle(element).getPropertyValue('--controls-phase'),
            ),
        );
    expect(await readAnimations()).toEqual([
        { iterations: 1, name: expect.stringContaining('controls-demo') },
    ]);
    const firstPhase = await readPhase();
    await expect.poll(readPhase).not.toBe(firstPhase);

    // One continuous timeline of three rounds that ends in the rest pose:
    // no piece jumps, neither between rounds nor when it stops.
    const poses = await board.evaluate((element) => {
        const demo = element
            .getAnimations()
            .find((animation) => animation instanceof CSSAnimation);
        if (!demo) return null;
        const cubes = [...element.querySelectorAll('[data-face="top"]')];
        const read = (time: number) => {
            demo.currentTime = time;
            return cubes.map((face) =>
                face.parentElement
                    ? getComputedStyle(face.parentElement).transform
                    : '',
            );
        };
        demo.pause();
        const end = Number(demo.effect?.getComputedTiming().endTime ?? 0);
        const rounds = [0, end / 3, (end * 2) / 3].map((time) => ({
            after: read(time + 1),
            before: read(Math.max(0, time - 1)),
        }));
        const result = {
            cubes: cubes.length,
            end: read(end - 1),
            // A quarter of a round in, the pieces are on the move.
            moving: read(end / 12),
            rounds,
            start: read(0),
        };
        demo.currentTime = 0;
        demo.play();
        return result;
    });
    if (!poses) throw new Error('No demonstration is playing.');
    const matrix = (value: string) =>
        (value.match(/-?[\d.]+(?:e-?\d+)?/gu) ?? []).map(Number);
    const expectNear = (actual: string[], expected: string[]) => {
        expect(actual).toHaveLength(expected.length);
        actual.forEach((value, index) => {
            const a = matrix(value);
            const b = matrix(expected[index] ?? '');
            expect(a).toHaveLength(b.length);
            a.forEach((number, at) => {
                expect(number).toBeCloseTo(b[at] ?? Number.NaN, 1);
            });
        });
    };
    expect(poses.cubes).toBeGreaterThan(0);
    const moved = poses.moving.some((value, index) => {
        const a = matrix(value);
        const b = matrix(poses.start[index] ?? '');
        return a.some((number, at) => Math.abs(number - (b[at] ?? 0)) > 0.05);
    });
    expect(moved).toBe(true);
    expectNear(poses.end, poses.start);
    for (const round of poses.rounds) expectNear(round.after, round.before);

    // Closed and opened again at once, during the card's exit, it starts
    // over instead of carrying on where it was.
    const toggle = page.getByRole('button', { name: 'Sakrij kontrole' });
    await page.waitForTimeout(600);
    await board.evaluate((element) => {
        Reflect.set(window, '__demoBoard', element);
    });
    await toggle.click();
    // Reopened mid-exit, the same card comes back rather than a new one.
    await page.getByRole('button', { name: 'Prikaži kontrole' }).click();
    const restarted = await page.evaluate(() => {
        const boards = [...document.querySelectorAll('[data-controls-demo]')];
        const element = boards.at(-1);
        return {
            boards: boards.length,
            sameBoard: element === Reflect.get(window, '__demoBoard'),
            at: Number(
                element
                    ?.getAnimations()
                    .find((animation) => animation instanceof CSSAnimation)
                    ?.currentTime ?? Number.NaN,
            ),
        };
    });
    expect(restarted.boards).toBe(1);
    expect(restarted.sameBoard).toBe(true);
    expect(restarted.at).toBeLessThan(400);

    // Switched on while the card is open, reduced motion stops it at rest.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(readAnimations).toEqual([]);
    expect(await readPhase()).toBeCloseTo(0.75, 5);

    // And switched off again, the demonstration plays once more.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(readAnimations).toHaveLength(1);
});

test('the touch demonstration pauses its fingertip rings with the board while the garden is paused', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ height: 844, width: 390 });
    await mount(<ItemsHudControlsTooltipStory />);
    const board = page.locator('[data-controls-demo]');
    await expect(board).toHaveAttribute('data-controls-demo', 'playing');
    // The board's demonstration and each fingertip ring's ping.
    const playStates = () =>
        board.evaluate((element) =>
            element
                .getAnimations({ subtree: true })
                .flatMap((animation) =>
                    animation instanceof CSSAnimation &&
                    /controls-(demo|ping)/u.test(animation.animationName)
                        ? [
                              `${animation.animationName.includes('ping') ? 'ring' : 'board'}:${animation.playState}`,
                          ]
                        : [],
                ),
        );
    const states = await playStates();
    expect(states).toContain('board:running');
    expect(states).toContain('ring:running');

    const setRuntime = (active: boolean) =>
        page.evaluate(
            (detail) =>
                window.dispatchEvent(
                    new CustomEvent('test-scene-runtime', { detail }),
                ),
            active,
        );
    await setRuntime(false);
    await expect(board).toHaveAttribute('data-controls-demo', 'paused');
    const paused = await playStates();
    expect(paused.length).toBe(states.length);
    expect(paused.every((state) => state.endsWith(':paused'))).toBe(true);

    await setRuntime(true);
    await expect(board).toHaveAttribute('data-controls-demo', 'playing');
    expect(
        (await playStates()).every((state) => state.endsWith(':running')),
    ).toBe(true);
});

for (const viewport of [
    { height: 800, width: 1280 },
    { height: 900, width: 1440 },
    { height: 1000, width: 1709 },
    { height: 844, width: 390 },
]) {
    test(`controls instructions open as the popup of their button at ${viewport.width.toString()} px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(viewport);
        // The popup zooms and slides in; measure where it rests, not mid-way.
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await mount(<ItemsHudControlsTooltipStory />);

        const guide = page.locator('[data-controls-tooltip-hud="open"]');
        const toggle = page.getByTitle('Sakrij kontrole');
        const close = guide.getByRole('button', { name: 'Zatvori' });
        await expect(guide).toBeVisible();
        await expect(guide).toHaveAccessibleName('Kontrole');

        const [guideBox, toggleBox, railBox, pickerBox, closeBox] =
            await Promise.all([
                guide.boundingBox(),
                toggle.boundingBox(),
                page.getByTestId('bottom-controls').boundingBox(),
                page.locator('[data-items-hud]').boundingBox(),
                close.boundingBox(),
            ]);
        if (!guideBox || !toggleBox || !railBox || !pickerBox || !closeBox) {
            throw new Error('Expected the guide, its button and the tray');
        }
        const railInset = await page
            .getByTestId('bottom-controls')
            .evaluate((node) =>
                Number.parseFloat(window.getComputedStyle(node).paddingLeft),
            );

        // Just above its button, starting at the button row's inset. The
        // popup can land on a half pixel, so allow one pixel either way.
        const gapAboveToggle = toggleBox.y - (guideBox.y + guideBox.height);
        expect(Math.abs(gapAboveToggle - 16)).toBeLessThanOrEqual(1);
        expect(Math.round(guideBox.x)).toBe(Math.round(railBox.x + railInset));
        expect(guideBox.x + guideBox.width).toBeGreaterThanOrEqual(
            toggleBox.x + toggleBox.width,
        );
        expect(guideBox.x + guideBox.width).toBeLessThanOrEqual(
            viewport.width - 8,
        );
        // Clear of the item tray beside or below the button row.
        expect(
            guideBox.x + guideBox.width <= pickerBox.x ||
                guideBox.y + guideBox.height <= pickerBox.y,
        ).toBe(true);
        // The close check is seated inside the card's corner.
        expect(closeBox.x + closeBox.width).toBeLessThanOrEqual(
            guideBox.x + guideBox.width,
        );
        expect(closeBox.y).toBeGreaterThanOrEqual(guideBox.y);
        await expectTailOnToggleCentre(page);
        await expectTailJoinsCardRim(
            page.locator('[data-controls-tooltip-tail]'),
            guide,
            page.locator('button[aria-controls="game-controls-tooltip"]'),
        );
    });
}

/**
 * A tail's side corners sit in its card's 6 px bottom rim, so its plain
 * top half stays over the card and never shows as a loose diamond, its
 * two rimmed edges are alike, and its tip still stops above what it points
 * at.
 */
async function expectTailJoinsCardRim(
    tail: Locator,
    card: Locator,
    target: Locator,
) {
    // A square turned exactly 45deg, so both rimmed edges leave the rim at
    // the same angle.
    const turn = await tail.evaluate((node) => {
        const { a, b } = new DOMMatrix(getComputedStyle(node).transform);
        return (Math.atan2(b, a) * 180) / Math.PI;
    });
    expect(Math.abs((((turn % 90) + 90) % 90) - 45)).toBeLessThan(0.5);

    const [tailBox, cardBox, targetBox] = await Promise.all([
        tail.boundingBox(),
        card.boundingBox(),
        target.boundingBox(),
    ]);
    if (!tailBox || !cardBox || !targetBox) {
        throw new Error('Expected the tail, its card and what it points at');
    }
    const edges = await tail.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
            right: Number.parseFloat(style.borderRightWidth),
            bottom: Number.parseFloat(style.borderBottomWidth),
        };
    });
    expect(edges.right).toBe(edges.bottom);
    // Each edge's end rises from a side corner to the rim's inner edge.
    const cardBottom = cardBox.y + cardBox.height;
    const tailCentre = tailBox.y + tailBox.height / 2;
    expect(
        Math.abs(tailCentre - (cardBottom - 6 + edges.bottom * Math.SQRT1_2)),
    ).toBeLessThanOrEqual(0.75);
    expect(tailBox.y + tailBox.height).toBeLessThan(targetBox.y);
}

/** The card's tail points at the centre of the controls button. */
async function expectTailOnToggleCentre(page: Page) {
    const tail = page.locator('[data-controls-tooltip-tail]');
    const toggle = page.locator(
        'button[aria-controls="game-controls-tooltip"]',
    );
    // The card can still be settling into place after it opens.
    await expect
        .poll(async () => {
            const [tailBox, toggleBox] = await Promise.all([
                tail.boundingBox(),
                toggle.boundingBox(),
            ]);
            if (!tailBox || !toggleBox) return Number.POSITIVE_INFINITY;
            return Math.abs(
                tailBox.x +
                    tailBox.width / 2 -
                    (toggleBox.x + toggleBox.width / 2),
            );
        })
        .toBeLessThanOrEqual(1.5);
}

test('controls instructions tail follows its button when the card is pushed in from the edge', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ height: 640, width: 320 });
    await mount(<ItemsHudControlsTooltipStory />);
    await expect(
        page.locator('[data-controls-tooltip-hud="open"]'),
    ).toBeVisible();
    await expectTailOnToggleCentre(page);
    await expect(
        page
            .locator('[data-controls-tooltip-hud="open"]')
            .getByRole('button', { name: 'Zatvori' }),
    ).toBeInViewport({ ratio: 1 });

    // Push the button row inward so the card is clamped against the
    // viewport's right edge instead of starting at the row's inset.
    await page.getByTestId('bottom-controls').evaluate((node) => {
        if (node instanceof HTMLElement) node.style.paddingLeft = '120px';
    });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await expectTailOnToggleCentre(page);
});

test('controls instructions tail tracks a position-only shift in the button row', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ height: 800, width: 1280 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<ItemsHudControlsTooltipStory />);

    const card = page.locator('[data-controls-tooltip-hud="open"]');
    const toggle = page.getByTitle('Sakrij kontrole');
    const row = page.getByTestId('bottom-controls');
    await row.evaluate((node) => {
        if (node instanceof HTMLElement) node.style.width = '320px';
    });
    await expect(card).toBeVisible();
    await expectTailOnToggleCentre(page);
    const cardBefore = await card.boundingBox();
    const toggleBefore = await toggle.boundingBox();
    if (!cardBefore || !toggleBefore) throw new Error('Missing controls');

    await row.evaluate((node) => {
        const insertedControl = document.createElement('div');
        insertedControl.className = 'h-10 w-8 shrink-0';
        insertedControl.setAttribute('aria-hidden', 'true');
        node.prepend(insertedControl);
    });

    await expectTailOnToggleCentre(page);
    const cardAfter = await card.boundingBox();
    const toggleAfter = await toggle.boundingBox();
    if (!cardAfter || !toggleAfter) throw new Error('Missing moved controls');
    expect(toggleAfter.x).toBeGreaterThan(toggleBefore.x + 20);
    expect(toggleAfter.width).toBe(toggleBefore.width);
    expect(cardAfter.width).toBe(cardBefore.width);
    expect(Math.abs(cardAfter.x - cardBefore.x)).toBeLessThanOrEqual(1);
    expect(
        Math.abs(toggleAfter.y - cardAfter.y - cardAfter.height - 16),
    ).toBeLessThanOrEqual(1);
});

test('automatically opening controls instructions preserve focus', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await page.evaluate(() => {
        window.localStorage.setItem(
            'game-controls-tooltip-v1',
            JSON.stringify({
                tablet: { dismissedAt: Date.now(), seenVersion: 3 },
            }),
        );
    });
    await mount(<ItemsHudControlsTooltipStory />);

    const toggle = page.locator(
        'button[aria-controls="game-controls-tooltip"]',
    );
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('title', 'Prikaži kontrole');
    await toggle.focus();
    await expect(toggle).toBeFocused();

    await page.evaluate(() => {
        window.localStorage.removeItem('game-controls-tooltip-v1');
        window.dispatchEvent(new Event('resize'));
    });

    await expect(
        page.locator('[data-controls-tooltip-hud="open"]'),
    ).toBeVisible();
    await expect(toggle).toBeFocused();
});

test('controls instructions close when entering closeup view', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await page.evaluate(() => {
        window.localStorage.removeItem('game-controls-tooltip-v1');
    });
    await mount(<ControlsTooltipCloseupStory />);

    const guide = page.locator('[data-controls-tooltip-hud="open"]');
    await expect(guide).toBeVisible();

    await page.getByRole('button', { name: 'Uđi u gredicu' }).click();

    await expect(guide).toHaveCount(0);
    await expect(page.getByTitle('Prikaži kontrole')).toHaveAttribute(
        'aria-expanded',
        'false',
    );
});

test('item picker does not show the recycle drop target while idle', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await expect(
        page.locator('[data-items-hud-drop-target="true"]'),
    ).toHaveCount(0);
});

test('item picker reveals a recycle drop target during pickup', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDropTargetStory />);

    const picker = page.locator('[data-items-hud]');
    await expect(picker).toHaveAttribute('data-items-hud-drop-target', 'true');
    await expect(picker).toHaveAttribute(
        'data-items-hud-drop-target-active',
        'false',
    );
    await expect(page.getByText('Recikliranje')).toBeVisible();
    await expect(picker).toHaveAttribute('data-tone', 'grass');
    await expect(picker).toHaveCSS('border-top-style', 'dashed');
    await expect(
        picker.locator('[data-block-options-medallion="recycle"]'),
    ).toBeVisible();
});

test('sandbox item picker reveals a delete drop target during pickup', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<SandboxItemsHudDropTargetStory />);

    const picker = page.locator('[data-items-hud]');
    await expect(picker).toHaveAttribute('data-items-hud-drop-target', 'true');
    await expect(page.getByText('Obriši')).toBeVisible();
    await expect(picker).toHaveAttribute('data-tone', 'ripe');
    await expect(
        picker.locator('[data-block-options-medallion="delete"]'),
    ).toBeVisible();
    await expect(
        page.locator('[data-sandbox-block-trash-drop-target="true"]'),
    ).toHaveCount(0);
});

test('item picker highlights while the picked block is over the drop target', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ActiveItemsHudDropTargetStory />);

    const picker = page.locator('[data-items-hud]');
    await expect(picker).toHaveAttribute('data-items-hud-drop-target', 'true');
    await expect(picker).toHaveAttribute(
        'data-items-hud-drop-target-active',
        'true',
    );
    await expect(picker).toHaveCSS('border-top-style', 'solid');
});

test('pots and mulch are listed under the decoration picker', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await expect(page.getByRole('button', { name: 'Posude' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Dekoracija' }).click();

    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Posude' }),
    ).toBeVisible();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Kamenje' }),
    ).toBeVisible();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Malč' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Posude' }).click();

    await expect(
        page.getByRole('button', { name: 'PotLowBowl' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'PotWideLippedCup' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Natrag' }).click();
    await page.getByRole('button', { name: 'Malč' }).click();

    await expect(
        page.getByRole('button', { name: 'Malč - kora drveta' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Malč - kokosova kora' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Malč - slama' }),
    ).toBeVisible();

    await expect(
        page.getByRole('img', { name: 'Malč - kora drveta' }).first(),
    ).toHaveAttribute('src', /MulchWood\.webp/u);

    await page.getByRole('button', { name: 'Malč - kora drveta' }).click();

    await expect(
        page.getByText(
            'Malč od kore drveta koristi se za zadržavanje vlage, zaštitu tla i smanjenje rasta korova.',
        ),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: /Postavi.*20/u }),
    ).toBeVisible();
});

test('trees are listed under the decoration tree picker', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await expect(page.getByRole('button', { name: 'Drveće' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Dekoracija' }).click();

    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Drveće' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Tree', exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'PalmTree' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Drveće' }).click();

    await expect(
        page.getByRole('button', { name: 'Tree', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pine' })).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'DeadTreeTall' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'DeadTreeStump' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'PalmTree' })).toBeVisible();
});

test('decorations are grouped into summer, furniture, pets, and signs', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();

    for (const label of ['Ljeto', 'Namještaj', 'Ljubimci', 'Znakovi']) {
        await expect(
            page.getByRole('button', { name: label, exact: true }),
        ).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Putokazi' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'WoodenSign' })).toHaveCount(
        0,
    );

    await page.getByRole('button', { name: 'Ljeto' }).click();
    await expect(
        page.getByRole('button', { name: 'BeachUmbrella' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'LemonadeStand' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Natrag' }).click();

    await page.getByRole('button', { name: 'Namještaj' }).click();
    await expect(
        page.getByRole('button', { name: 'WoodenBench' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Drveni izložbeni stol' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Natrag' }).click();

    await page.getByRole('button', { name: 'Ljubimci' }).click();
    await expect(page.getByRole('button', { name: 'BirdHouse' })).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Kokošinjac' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Zaklon za kozu' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'DogHouse' })).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Staja za konja' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Obor za praščića' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Zaklon za kravu' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Kućica za zeca' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Tor za ovcu' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Chicken', exact: true }),
    ).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Piglet', exact: true }),
    ).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Frog', exact: true }),
    ).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Žaba', exact: true }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Natrag' }).click();

    await page.getByRole('button', { name: 'Znakovi' }).click();
    await expect(
        page.getByRole('button', { name: 'ArrowSignWhiteRight' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'WoodenSign' }),
    ).toBeVisible();
});

test('terrain blocks are grouped by biome or material type', async ({
    mount,
    page,
}) => {
    // Ten groups, each popping its sockets and its Natrag in before they
    // take a press: without the pops the walk fits the usual time.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Blokovi' }).click();

    const groups = [
        ['Trava', 'Block Grass Angle'],
        ['Zemlja', 'Block Ground Corner'],
        ['Suha zemlja', 'Suha zemlja obrnuti kut'],
        ['Močvara', 'Močvarna voda'],
        ['Kamen', 'Kutne kamene stube'],
        ['Polirani kamen', 'Kutne polirane kamene stube'],
        ['Šljunak', 'Šljunak rub'],
        ['Pijesak', 'Block Sand Reverse Corner'],
        ['Snijeg', 'Block Snow Reverse Corner'],
        ['Voda', 'Block Water'],
    ];

    for (const [groupLabel, representativeItemLabel] of groups) {
        await expect(
            page.getByRole('button', { name: groupLabel, exact: true }),
        ).toBeVisible();
        await page
            .getByRole('button', { name: groupLabel, exact: true })
            .click();
        await expect(
            page.getByRole('button', {
                name: representativeItemLabel,
                exact: true,
            }),
        ).toBeVisible();
        await page.getByRole('button', { name: 'Natrag' }).click();
    }
});

test('sandbox terrain groups variants and only offers current corner stairs', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);

    const cornerStairs = page.getByRole('button', {
        name: 'Kutne kamene stube',
        exact: true,
    });
    const fallingSnow = page.getByRole('button', {
        name: 'Block Snow Falling',
        exact: true,
    });

    await page.getByRole('button', { name: 'Blokovi', exact: true }).click();
    await expect(cornerStairs).toHaveCount(0);
    await expect(fallingSnow).toHaveCount(0);

    await page.getByRole('button', { name: 'Kamen', exact: true }).click();
    await expect(cornerStairs).toHaveCount(1);
    await expect(cornerStairs).toBeVisible();

    await page.getByRole('button', { name: 'Natrag' }).click();
    await page.getByRole('button', { name: 'Snijeg', exact: true }).click();
    await expect(fallingSnow).toBeVisible();
});

test('tool picker lists functional garden boxes outside sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Alat' }).click();
    await expect(page.getByRole('button', { name: 'GardenBox' })).toBeVisible();
});

test('sandbox tool picker hides nonfunctional garden boxes', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<SandboxItemsHudStory />);

    await page.getByRole('button', { name: 'Alat' }).click();
    await expect(page.getByRole('button', { name: 'GardenBox' })).toHaveCount(
        0,
    );
    await expect(page.getByRole('button', { name: 'Bucket' })).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'WateringCan' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'ShovelSmall' }),
    ).toBeVisible();
});

test('sandbox decoration picker includes special blocks', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<SandboxItemsHudStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();

    await expect(page.getByRole('button', { name: 'Besplatno' })).toHaveCount(
        0,
    );
    await expect(
        page.getByRole('button', { name: 'Suncokreti 0' }),
    ).not.toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Snowman' })).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Mali drveni most' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Namještaj' }).click();
    await expect(
        page.getByRole('button', { name: 'Drveni izložbeni stol' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Natrag' }).click();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Poklon kutije' }),
    ).toBeVisible();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Drveće' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'GiftBox RedWhite' }),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'PineAdvent' })).toHaveCount(
        0,
    );

    await page.getByRole('button', { name: 'Poklon kutije' }).click();

    await expect(
        page.getByRole('button', { name: 'GiftBox RedWhite' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Natrag' }).click();
    await page.getByRole('button', { name: 'Drveće' }).click();

    await expect(
        page.getByRole('button', { name: 'PineAdvent' }),
    ).toBeVisible();

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Blokovi' }).click();
    await page.getByRole('button', { name: 'Snijeg', exact: true }).click();

    await expect(
        page.getByRole('button', { name: 'Block Snow Falling' }),
    ).toBeVisible();
});

test('small wooden bridge uses the published shop price', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Mali drveni most' }).click();
    await expect(
        page.getByRole('button', { name: /Postavi.*80/u }),
    ).toBeVisible();
});

test('stackable display table is offered at its catalog price', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Namještaj' }).click();
    await page.getByRole('button', { name: 'Drveni izložbeni stol' }).click();
    await expect(
        page.getByRole('button', { name: /Postavi.*40/u }),
    ).toBeVisible();
});

test('garden lights are grouped under Rasvjeta', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Rasvjeta' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Rasvjeta' }).click();

    for (const label of [
        'Staklenka s krijesnicom',
        'Emajlirana vrtna lampa',
        'Dvostruki drveni rasvjetni stup',
        'Svjetleći luk od lijeske',
        'Fenjer od starog crijepa',
        'Pleteni vrtni fenjer',
        'Drveni ručni fenjer',
        'Mjesečeva bačva',
    ]) {
        await expect(page.getByRole('button', { name: label })).toBeVisible();
    }
});

test('connected fences are grouped under Ograde', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Ograde' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Ograde' }).click();

    await expect(
        page.getByRole('button', { name: 'Ograda', exact: true }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Bijela ograda' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Kamena ograda' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Ograda od poliranog kamena' }),
    ).toBeVisible();
    for (const label of [
        'Vrata za drvenu ogradu',
        'Vrata za bijelu ogradu',
        'Vrata za kamenu ogradu',
        'Vrata za ogradu od poliranog kamena',
    ]) {
        await expect(page.getByRole('button', { name: label })).toBeVisible();
    }
});

for (const item of newBlockCatalogItems) {
    test(`${item.label} uses the published shop price`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(TABLET_VIEWPORT);
        await mount(<ItemsHudAlignmentStory />);

        await page.getByRole('button', { name: 'Dekoracija' }).click();
        if (item.picker !== 'Dekoracija') {
            await page.getByRole('button', { name: item.picker }).click();
        }
        await page.getByRole('button', { name: item.label }).click();
        await expect(
            page.getByRole('button', {
                name: new RegExp(`Postavi.*${item.price}`, 'u'),
            }),
        ).toBeVisible();
    });
}

test('local sandbox decoration picker includes current decoration blocks', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();

    await expect(page.getByRole('button', { name: 'Sunflower' })).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'SmallWoodenBridge' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Namještaj' }).click();
    await expect(
        page.getByRole('button', { name: 'Drveni izložbeni stol' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Natrag' }).click();
    await expect(
        page.getByRole('button', { name: 'WoodenWalkway' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Kamena staza' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Ribarska barka' }),
    ).toBeVisible();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Rasvjeta' }),
    ).toBeVisible();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Malč' }),
    ).toBeVisible();
    await expect(
        page
            .locator('[data-items-picker-group-label]')
            .filter({ hasText: 'Ograde' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Ljubimci' }).click();
    await expect(
        page.getByRole('button', { name: 'Kokošinjac' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Zaklon za kozu' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Staja za konja' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Obor za praščića' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Zaklon za kravu' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Kućica za zeca' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Tor za ovcu' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Natrag' }).click();

    await page.getByRole('button', { name: 'Malč' }).click();

    await expect(page.getByRole('button', { name: 'MulchWood' })).toBeVisible();
});

test('item picker price buttons use the sunflower chip', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();

    const priceButton = page
        .locator('button')
        .filter({ hasText: '10' })
        .first();
    await expect(priceButton).toBeVisible();
    await expect(priceButton).toHaveCSS(
        'background-color',
        'rgb(255, 244, 194)',
    );
});

for (const viewport of [MOBILE_VIEWPORT, { width: 1280, height: 800 }]) {
    test(`item details cover the price buttons behind them at ${viewport.width} px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await mount(<ItemsHudAlignmentStory />);
        await page.getByRole('button', { name: 'Dekoracija' }).click();
        await page
            .getByRole('button', {
                name: autumnShrub.information.label,
                exact: true,
            })
            .click();

        const details = page
            .locator('[data-items-picker-content]')
            .getByRole('dialog');
        await expect(details).toBeVisible();

        // A visible card can still have a clickable price painted over it.
        const hits = await details.evaluate((card) => {
            const prices = document.querySelectorAll(
                '[data-items-hud-entity] + button',
            );
            const hits = [];
            for (const price of prices) {
                const { x, y, width, height } = price.getBoundingClientRect();
                const layers = document.elementsFromPoint(
                    x + width / 2,
                    y + height / 2,
                );
                if (layers.includes(price) && layers.includes(card)) {
                    hits.push(card.contains(layers[0]));
                }
            }
            return hits;
        });
        expect(hits.length).toBeGreaterThan(0);
        expect(hits).not.toContain(false);
    });
}

test('the flyout tail opens out of the card rim above its socket', async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<ItemsHudAlignmentStory />);

    const socket = page.getByRole('button', { name: 'Gredica 1 × 2' });
    await socket.click();
    const flyout = page.locator('[data-items-picker-layout="flyout"]');
    await expect(flyout).toBeVisible();
    await expectTailJoinsCardRim(
        flyout.locator('[data-items-flyout-tail]'),
        flyout,
        socket,
    );
});

for (const [width, name, side] of [
    [1440, 'Block_Stone', 'right'],
    [820, 'Block_Stone_Stairs_Corner', 'left'],
] as const) {
    test(`flyout details keep Kamen visible with the card on the ${side}`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await mount(<ItemsHudAlignmentStory />);
        await page
            .getByRole('button', { name: 'Blokovi', exact: true })
            .click();
        await page.getByRole('button', { name: 'Kamen', exact: true }).click();
        const socket = page.locator(`[data-items-hud-entity="${name}"]`);
        await socket.click();
        const tail = page.locator('[data-items-details-tail]');
        await expect(tail).toHaveAttribute('data-side', side);
        const card = page.locator(
            '[data-items-hud-surface]:has(> [data-items-details-tail])',
        );
        await settleMotion(card);
        const [box, back, tip, target] = await Promise.all([
            card.boundingBox(),
            page.getByRole('button', { name: 'Natrag' }).boundingBox(),
            tail.boundingBox(),
            socket.boundingBox(),
        ]);
        if (!box || !back || !tip || !target) {
            throw new Error('Expected the card, heading, tail and item');
        }
        expect(box.y).toBeGreaterThan(back.y + back.height);
        expect(box.x).toBeGreaterThanOrEqual(8);
        expect(box.x + box.width).toBeLessThanOrEqual(width - 8);
        expect(
            Math.abs(tip.y + tip.height / 2 - (target.y + target.height / 2)),
        ).toBeLessThanOrEqual(1.5);
        if (side === 'right') {
            expect(tip.x).toBeGreaterThan(target.x + target.width);
        } else {
            expect(tip.x + tip.width).toBeLessThan(target.x);
        }
    });
}

test('the item details card points its tail at a socket in the lower rows of the sheet', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<ItemsHudAlignmentStory />);
    await page.getByRole('button', { name: 'Jesen' }).click();
    await page.getByRole('button', { name: 'Topla večer' }).click();
    const socket = page.locator(
        '[data-items-hud-entity="WickerGardenLantern"]',
    );
    await socket.click();
    const tail = page.locator('[data-items-details-tail]');
    await expect(tail).toBeVisible();
    await expect(tail).toHaveAttribute('data-side', 'top');
    const card = page.locator(
        '[data-items-hud-surface]:has(> [data-items-details-tail])',
    );
    // The card can still be settling into place after it opens.
    await expect
        .poll(async () => {
            const [tailBox, socketBox] = await Promise.all([
                tail.boundingBox(),
                socket.boundingBox(),
            ]);
            if (!tailBox || !socketBox) return Number.POSITIVE_INFINITY;
            return Math.abs(
                tailBox.x +
                    tailBox.width / 2 -
                    (socketBox.x + socketBox.width / 2),
            );
        })
        .toBeLessThanOrEqual(1.5);
    await expectTailJoinsCardRim(tail, card, socket);
});

test('on a short screen the details card opens beside its socket, its tail on that edge', async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // No room above or below the socket: the card opens to its right.
    await page.setViewportSize({ width: 1280, height: 260 });
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Namještaj' }).click();
    const socket = page.getByRole('button', { name: 'Stool' });
    await socket.click();
    const tail = page.locator('[data-items-details-tail]');
    await expect(tail).toHaveAttribute('data-side', 'right');
    const card = page.locator(
        '[data-items-hud-surface]:has(> [data-items-details-tail])',
    );
    // Level with the socket's middle once the card has settled.
    await expect
        .poll(async () => {
            const [tailBox, socketBox] = await Promise.all([
                tail.boundingBox(),
                socket.boundingBox(),
            ]);
            if (!tailBox || !socketBox) return Number.POSITIVE_INFINITY;
            return Math.abs(
                tailBox.y +
                    tailBox.height / 2 -
                    (socketBox.y + socketBox.height / 2),
            );
        })
        .toBeLessThanOrEqual(1.5);
    const turn = await tail.evaluate((node) => {
        const { a, b } = new DOMMatrix(getComputedStyle(node).transform);
        return (Math.atan2(b, a) * 180) / Math.PI;
    });
    expect(Math.abs((((turn % 90) + 90) % 90) - 45)).toBeLessThan(0.5);
    const [tailBox, cardBox, socketBox] = await Promise.all([
        tail.boundingBox(),
        card.boundingBox(),
        socket.boundingBox(),
    ]);
    if (!tailBox || !cardBox || !socketBox) {
        throw new Error('Expected the tail, its card and its socket');
    }
    // Its middle sits on the card's left rim, as on the top edge, and it
    // stops short of the socket.
    const rim = await card.evaluate((node) =>
        Number.parseFloat(getComputedStyle(node).borderLeftWidth),
    );
    expect(
        Math.abs(
            tailBox.x +
                tailBox.width / 2 -
                (cardBox.x + rim - 4 * Math.SQRT1_2),
        ),
    ).toBeLessThanOrEqual(0.75);
    expect(tailBox.x).toBeGreaterThan(socketBox.x + socketBox.width);
});

test('item sockets in a flyout show no name but keep their accessible name', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Gredica 1 × 2' }).click();

    const item = page.getByRole('button', {
        name: 'Raised Bed 1 × 2',
        exact: true,
    });
    await expect(item).toBeVisible();
    await expect(item).toHaveAttribute('title', 'Raised Bed 1 × 2');
    // Only the socket and its price chip; no name under the socket.
    await expect(page.locator('[data-items-picker-scroll]')).not.toContainText(
        'Raised Bed',
    );
});

test('raised-bed picker offers one complete 1 x 2 bed at the combined price', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Gredica 1 × 2' }).click();

    const raisedBedButton = page.getByRole('button', {
        name: 'Raised Bed 1 × 2',
        exact: true,
    });
    await expect(raisedBedButton).toBeVisible();
    await raisedBedButton.click();

    await expect(page.getByText('Raised Bed 1 × 2')).toBeVisible();
    await expect(
        page.getByRole('button', { name: /Postavi.*20/u }),
    ).toBeEnabled();
});

test('item picker disables purchase buttons above the sunflower balance', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Alat' }).click();

    const affordablePriceButton = page
        .getByRole('button', { name: /10/u })
        .first();
    await expect(affordablePriceButton).toBeEnabled();

    const expensivePriceButton = page.getByRole('button', { name: /100/u });
    await expect(expensivePriceButton).toBeVisible();
    await expect(expensivePriceButton).toBeDisabled();

    await page.getByRole('button', { name: 'PaintRoller' }).click();

    const detailsPlaceButton = page.getByRole('button', {
        name: /Postavi.*100/u,
    });
    await expect(detailsPlaceButton).toBeDisabled();
    await expect(page.getByText('Nedovoljno suncokreta.')).toBeVisible();
});

test('dragging an affordable picker item requests a scene drop without opening details', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudDragStateStory />);

    const dragState = page.getByTestId('hud-placement-drag-state');
    await expect(dragState).toHaveText('idle');

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Ograde' }).click();

    const fenceButton = page.getByRole('button', {
        name: 'Ograda',
        exact: true,
    });
    await dragLocatorByMouse(page, fenceButton);

    await expect(dragState).toHaveText('Fence:drag');
    await page.mouse.up();
    await expect(dragState).toHaveText('Fence:drop');
    await expect(
        page.getByText('Mock block for HUD layout tests.'),
    ).toHaveCount(0);
});

test('releasing a stone dragged from the flyout leaves its details closed', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudDragStateStory />);

    await page.getByRole('button', { name: 'Blokovi', exact: true }).click();
    await page.getByRole('button', { name: 'Kamen', exact: true }).click();
    const stone = page.locator('[data-items-hud-entity="Block_Stone"]');
    const dragState = page.getByTestId('hud-placement-drag-state');

    await dragLocatorByMouse(page, stone);
    await page.mouse.move(100, 250, { steps: 5 });
    await expect(dragState).toHaveText('Block_Stone:drag');
    await expect(stone).toBeHidden();
    await page.mouse.up();

    await expect(dragState).toHaveText('Block_Stone:drop');
    await expect(stone).toBeVisible();
    await expect(stone).toHaveAttribute('aria-expanded', 'false');

    await stone.press('Enter');
    await expect(stone).toHaveAttribute('aria-expanded', 'true');
});

test('closing the flyout during a drag cancels placement when the socket unmounts', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudDragStateStory />);

    const category = page.getByRole('button', { name: 'Blokovi', exact: true });
    await category.click();
    await page.getByRole('button', { name: 'Kamen', exact: true }).click();
    const stone = page.locator('[data-items-hud-entity="Block_Stone"]');
    const dragState = page.getByTestId('hud-placement-drag-state');

    await dragLocatorByMouse(page, stone);
    await expect(dragState).toHaveText('Block_Stone:drag');
    await expect(stone).toBeHidden();
    await expect(stone).toHaveCount(1);

    await category.press('Enter');
    await expect(stone).toHaveCount(0);
    await expect(dragState).toHaveText('idle');

    await page.mouse.up();
    await expect(dragState).toHaveText('idle');
    await expect(category).toHaveAttribute('aria-expanded', 'false');
});

test('releasing during the picker exit animation does not request a drop', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudDragStateStory />);
    // The picker is hidden while an item is dragged, so closing it then
    // has nothing to move and it would leave at once. Hold it in its exit.
    await page.addStyleTag({
        content: `
            @keyframes test-picker-exit-hold {
                to {
                    opacity: 0.99;
                }
            }
            [data-items-picker-content][data-ending-style] {
                animation: test-picker-exit-hold 5s !important;
            }
        `,
    });

    const category = page.getByRole('button', { name: 'Blokovi', exact: true });
    await category.click();
    await page.getByRole('button', { name: 'Kamen', exact: true }).click();
    const picker = page.locator('[data-items-picker-content="true"]');
    const stone = picker.locator('[data-items-hud-entity="Block_Stone"]');
    const dragState = page.getByTestId('hud-placement-drag-state');

    await dragLocatorByMouse(page, stone);
    await page.mouse.move(100, 250, { steps: 5 });
    await expect(dragState).toHaveText('Block_Stone:drag');

    await category.press('Enter');
    await expect(picker).toHaveAttribute('data-ending-style', '');
    await expect(stone).toHaveCount(1);
    await page.mouse.up();
    await expect(stone).toHaveCount(1);
    await expect(dragState).toHaveText('idle');
});

test('losing pointer capture before release cancels placement and restores the flyout', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudDragStateStory />);

    await page.getByRole('button', { name: 'Blokovi', exact: true }).click();
    await page.getByRole('button', { name: 'Kamen', exact: true }).click();
    const stone = page.locator('[data-items-hud-entity="Block_Stone"]');
    const dragState = page.getByTestId('hud-placement-drag-state');
    await stone.evaluate((element) => {
        element.addEventListener(
            'gotpointercapture',
            (event) => {
                if (event instanceof PointerEvent) {
                    element.setAttribute(
                        'data-test-pointer-id',
                        String(event.pointerId),
                    );
                }
            },
            { once: true },
        );
    });

    const point = await dragLocatorByMouse(page, stone);
    await expect(dragState).toHaveText('Block_Stone:drag');
    const released = await stone.evaluate((element) => {
        const pointerId = Number(element.getAttribute('data-test-pointer-id'));
        if (!element.hasPointerCapture(pointerId)) {
            return false;
        }
        element.releasePointerCapture(pointerId);
        return true;
    });
    expect(released).toBe(true);

    // Chromium delivers the lost-capture event with the next pointer input.
    await page.mouse.move(point.x, point.y - 10);
    await expect(dragState).toHaveText('idle');
    await expect(stone).toBeVisible();

    await page.mouse.up();
    await expect(dragState).toHaveText('idle');
});

test('a stone socket click opens details after drag click suppression expires', async ({
    mount,
    page,
}) => {
    await page.clock.install();
    await mount(<ItemsHudDragStateStory />);

    await page.getByRole('button', { name: 'Blokovi', exact: true }).click();
    await page.getByRole('button', { name: 'Kamen', exact: true }).click();
    const stone = page.locator('[data-items-hud-entity="Block_Stone"]');

    const pointerId = await dispatchTouchDrag({
        endEvent: 'pointerup',
        locator: stone,
        page,
    });
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'Block_Stone:drop',
    );
    await expect(stone).toBeVisible();
    await page.clock.fastForward(1_000);

    // Use the same pointer and button without resetting suppression on down.
    await stone.evaluate((element, pointerId) => {
        element.dispatchEvent(
            new PointerEvent('click', {
                bubbles: true,
                button: 0,
                cancelable: true,
                detail: 1,
                pointerId,
                pointerType: 'touch',
            }),
        );
    }, pointerId);
    await expect(stone).toHaveAttribute('aria-expanded', 'true');
});

// Native touch input lets Chromium decide whether to scroll or cancel the
// pointer. Dispatching pointer events alone cannot exercise that decision.
async function touchSocket(
    page: Page,
    socket: Locator,
    gesture: (move: (offsetY: number) => Promise<void>) => Promise<void>,
) {
    // The sheet slides up and its items pop in: a point read before that
    // is stale by the time the finger lands.
    await waitForItemPickerMotion(socket);
    await expect(socket).toBeInViewport({ ratio: 1 });
    const box = await socket.boundingBox();
    if (!box) throw new Error('Missing socket bounds');
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    const touch = await createBlockOptionsTouch(page);
    try {
        await touch.start({ x, y });
        await gesture((offsetY) => touch.move({ x, y: y + offsetY }));
        await touch.end();
    } finally {
        await touch.detach();
    }
}

test.describe('touch item grid', () => {
    test.use({ hasTouch: true });

    for (const [layout, viewport] of [
        ['sheet', { width: 360, height: 640 }],
        ['flyout', { width: 844, height: 520 }],
    ] as const) {
        test(`swiping an affordable decoration scrolls the ${layout} without picking it up`, async ({
            mount,
            page,
        }) => {
            await page.setViewportSize(viewport);
            await mount(<ItemsHudDragStateStory accountSunflowers={500} />);
            await page.getByRole('button', { name: 'Dekoracija' }).tap();
            const picker = page.locator(
                `[data-items-picker-layout="${layout}"]`,
            );
            const grid = picker.locator('[data-items-picker-scroll]');
            const rake = grid.locator('[data-items-hud-entity="LeafRake"]');
            const drag = page.getByTestId('hud-placement-drag-state');
            await waitForPickerMotion(picker);

            await touchSocket(page, rake, async (move) => {
                await move(-24);
                await move(-90);
                await expect
                    .poll(() => grid.evaluate((el) => el.scrollTop))
                    .toBeGreaterThan(0);
                await expect(drag).toHaveText('idle');
            });

            await expect(picker).toBeVisible();
            await expect(drag).toHaveText('idle');
            await expect(rake).toHaveAttribute('aria-expanded', 'false');
            await expect(
                page.locator('[data-pending-placement-hint]'),
            ).toHaveCount(0);
        });
    }

    test('tapping a decoration in a scrollable grid still starts tap placement', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 640 });
        await mount(<ItemsHudDragStateStory accountSunflowers={500} />);
        await page.getByRole('button', { name: 'Dekoracija' }).tap();
        await page.locator('[data-items-hud-entity="LeafRake"]').tap();
        await expect(
            page.locator('[data-pending-placement-hint]'),
        ).toBeVisible();
        await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
            'idle',
        );
    });

    test('holding a decoration before moving drags it out of the scrollable grid', async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 640 });
        await mount(<ItemsHudDragStateStory accountSunflowers={500} />);
        await page.getByRole('button', { name: 'Dekoracija' }).tap();
        const grid = page.locator('[data-items-picker-scroll]');
        const rake = grid.locator('[data-items-hud-entity="LeafRake"]');
        const drag = page.getByTestId('hud-placement-drag-state');

        await grid.evaluate((el) => el.scrollTo({ top: 50 }));
        await touchSocket(page, rake, async (move) => {
            await expect(rake).toHaveAttribute('data-active', 'true');
            await expect(drag).toHaveText('idle');
            await move(-6);
            await move(-24);
            await move(-150);
            await expect(drag).toHaveText('LeafRake:drag');
            await expect(grid).toBeHidden();
        });

        await expect(drag).toHaveText('LeafRake:drop');
        await expect(grid).toBeVisible();
        await expect(rake).not.toHaveAttribute('data-active', 'true');
        await expect(rake).toHaveAttribute('aria-expanded', 'false');
        expect(await grid.evaluate((el) => el.scrollTop)).toBe(50);
    });
});

test.describe('phone item socket', () => {
    test.use({ hasTouch: true, viewport: MOBILE_VIEWPORT });

    // Tap-then-confirm placement (#5928): a tap shows the item in the
    // garden for "Postavi" instead of opening its details.
    test('a plain touch tap shows the stone in the garden instead of its details', async ({
        mount,
        page,
    }) => {
        await mount(<ItemsHudDragStateStory />);

        await page.getByRole('button', { name: 'Blokovi', exact: true }).tap();
        await page.getByRole('button', { name: 'Kamen', exact: true }).tap();
        const stone = page.locator('[data-items-hud-entity="Block_Stone"]');
        await expect(stone).toHaveAttribute('aria-expanded', 'false');

        await stone.tap();
        await expect(
            page.locator('[data-pending-placement-hint] [aria-live="polite"]'),
        ).toHaveText('Povuci Kamen ili dodirni mjesto');
        await expect(
            page.locator('[data-items-picker-layout="sheet"]'),
        ).toBeHidden();
        await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
            'idle',
        );
    });

    test('dragging a stone requests a drop and the next tap still registers', async ({
        mount,
        page,
    }) => {
        await mount(<ItemsHudDragStateStory finishDrop />);

        await page.getByRole('button', { name: 'Blokovi', exact: true }).tap();
        await page.getByRole('button', { name: 'Kamen', exact: true }).tap();
        const sheet = page.locator('[data-items-picker-layout="sheet"]');
        const stone = sheet.locator('[data-items-hud-entity="Block_Stone"]');
        const dragState = page.getByTestId('hud-placement-drag-state');
        await touchSocket(page, stone, async (move) => {
            await move(-24);
            await move(-180);
            await expect(dragState).toHaveText('Block_Stone:drag');
            await expect(sheet).toBeHidden();
        });

        await expect(dragState).toHaveText('Block_Stone:drop');
        await expect(stone).toBeVisible();
        await expect(stone).toHaveAttribute('aria-expanded', 'false');

        // The scene normally consumes the drop in its next effect. This
        // HUD-only fixture leaves it pending until the test finishes it.
        await page
            .getByTestId('finish-hud-placement-drop')
            .dispatchEvent('click');
        await expect(dragState).toHaveText('idle');

        // A fling must not swallow it: the tap starts tap placement.
        await stone.tap();
        await expect(
            page.locator('[data-pending-placement-hint] [aria-live="polite"]'),
        ).toHaveText('Povuci Kamen ili dodirni mjesto');
        await expect(stone).toHaveAttribute('aria-expanded', 'false');
    });
});

test('dragging a nested picker item hides and restores the same picker state on desktop', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudDragStateStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Malč' }).click();

    const pickerContent = page.locator('[data-items-picker-content="true"]');
    await expect(pickerContent).toHaveAttribute(
        'data-active-items-picker',
        'Malč',
    );

    const mulchButton = page.getByRole('button', {
        name: 'Malč - kora drveta',
    });
    await expect(mulchButton).toBeVisible();

    await dragLocatorByMouse(page, mulchButton);

    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'MulchWood:drag',
    );
    await expect(pickerContent).toHaveAttribute(
        'data-items-picker-drag-hidden',
        'true',
    );

    await page.mouse.up();

    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'MulchWood:drop',
    );
    await expect(pickerContent).toHaveAttribute(
        'data-items-picker-drag-hidden',
        'false',
    );
    await expect(pickerContent).toHaveAttribute(
        'data-active-items-picker',
        'Malč',
    );
    await expect(mulchButton).toBeVisible();
    await expect(
        pickerContent.locator(
            '[data-items-picker-group-label][aria-pressed="true"]',
        ),
    ).toHaveText('Malč');
});

test('dismissing a nested picker keeps its content during the close animation', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Malč' }).click();

    const pickerContent = page.locator('[data-items-picker-content="true"]');
    await expect(pickerContent).toHaveAttribute(
        'data-active-items-picker',
        'Malč',
    );

    await page.keyboard.press('Escape');

    await expect(pickerContent).toHaveAttribute(
        'data-active-items-picker',
        'Malč',
    );
    await expect(
        pickerContent.locator(
            '[data-items-picker-group-label][aria-pressed="true"]',
        ),
    ).toHaveText('Malč');

    await page.waitForTimeout(220);
    await expect(pickerContent).toHaveCount(0);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.locator('[data-items-picker-content="true"]'),
    ).toHaveAttribute('data-active-items-picker', 'Dekoracija');
});

/**
 * Notes every animation and transition that starts inside the open picker
 * from now on, as `kind:name|where`: the header label, the header
 * medallion, the Natrag button, a grid socket or the card itself.
 */
async function recordPickerMotion(page: Page) {
    await page.evaluate(() => {
        const started: string[] = [];
        Object.assign(window, { __pickerMotion: started });
        const whereIs = (target: EventTarget | null) => {
            if (!(target instanceof HTMLElement)) return 'other';
            if (target.matches('[data-items-picker-content]')) return 'card';
            if (target.closest('[data-items-picker-scroll]')) return 'grid';
            if (target.matches('button[aria-label="Natrag"]')) return 'back';
            if (target.matches('[data-game-medallion]')) return 'medallion';
            if (target.matches('span') && target.childElementCount === 0) {
                return `label:${target.textContent ?? ''}`;
            }
            return 'other';
        };
        document.addEventListener('animationstart', (event) => {
            started.push(
                `animation:${event.animationName}|${whereIs(event.target)}`,
            );
        });
        document.addEventListener('transitionrun', (event) => {
            started.push(
                `transition:${event.propertyName}|${whereIs(event.target)}`,
            );
        });
    });
    return {
        read: () =>
            page.evaluate(() => {
                const started: unknown = Reflect.get(window, '__pickerMotion');
                return Array.isArray(started) ? started.map(String) : [];
            }),
        clear: () =>
            page.evaluate(() => {
                const started: unknown = Reflect.get(window, '__pickerMotion');
                if (Array.isArray(started)) started.length = 0;
            }),
    };
}

test('switching category fades the old flyout out quickly, while closing still shrinks it', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);
    // Notes how each leaving flyout leaves, a frame into its exit.
    await page.evaluate(() => {
        const exits: string[] = [];
        Reflect.set(window, '__pickerExits', exits);
        new MutationObserver((records) => {
            for (const record of records) {
                const element = record.target;
                if (
                    !(element instanceof HTMLElement) ||
                    !element.hasAttribute('data-items-picker-content') ||
                    !element.hasAttribute('data-ending-style')
                ) {
                    continue;
                }
                requestAnimationFrame(() => {
                    const style = getComputedStyle(element);
                    // What is running, not what the style now asks for:
                    // an exit keeps the timing it started with.
                    const running = element
                        .getAnimations()
                        .flatMap((animation) => {
                            const milliseconds = String(
                                animation.effect?.getComputedTiming().duration,
                            );
                            if (animation instanceof CSSTransition) {
                                return [
                                    `${animation.transitionProperty}:${milliseconds}`,
                                ];
                            }
                            return animation instanceof CSSAnimation &&
                                animation.animationName.includes(
                                    'items-flyout-switch-out',
                                )
                                ? [`switch-out:${milliseconds}`]
                                : [];
                        })
                        .join(',');
                    exits.push(
                        `${style.transitionProperty}|${style.transitionDuration}|${style.getPropertyValue('scale')}|${running}`,
                    );
                });
            }
        }).observe(document.body, {
            attributeFilter: ['data-ending-style'],
            attributes: true,
            subtree: true,
        });
    });
    async function takeExits() {
        return page.evaluate(() => {
            const exits = Reflect.get(window, '__pickerExits');
            return Array.isArray(exits) ? exits.splice(0) : [];
        });
    }
    const picker = page.locator('[data-items-picker-content="true"]');

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await settleMotion(picker);
    await page.getByRole('button', { name: 'Blokovi', exact: true }).click();
    let switching: string[] = [];
    await expect
        .poll(async () => {
            switching = switching.concat(await takeExits());
            return switching.length;
        })
        .toBe(1);

    await expect(picker).toHaveCount(1);
    await settleMotion(picker);
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);
    const closing = await takeExits();
    expect(closing).toHaveLength(1);

    // Each exit as what it transitions, its longest duration and its scale.
    const exit = (entry: string) => {
        const [properties = '', durations = '', scale, running = ''] =
            entry.split('|');
        return {
            properties: properties.split(',').map((value) => value.trim()),
            running: running
                .split(',')
                .filter(Boolean)
                .map((value) => {
                    const [property, milliseconds] = value.split(':');
                    return { milliseconds: Number(milliseconds), property };
                }),
            seconds: Math.max(
                ...durations
                    .split(',')
                    .map((value) => Number.parseFloat(value)),
            ),
            scale,
        };
    };
    const switched = exit(switching[0] ?? '');
    const closed = exit(closing[0] ?? '');
    // Closing shrinks back to the socket over the ordinary exit.
    expect(closed.seconds).toBeGreaterThan(0);
    expect(closed.scale).not.toBe('none');
    // Switching only fades, and quicker than that.
    expect(switched.properties).toEqual(['opacity']);
    expect(switched.scale).toBe('none');
    expect(switched.seconds).toBeGreaterThan(0);
    expect(switched.seconds).toBeLessThan(closed.seconds);
    // The fade that runs is that quick one: the ordinary exit had already
    // started, so the quick fade takes it over, and nothing shrinks.
    expect(switched.running).toContainEqual({
        milliseconds: switched.seconds * 1000,
        property: 'switch-out',
    });
    expect(switched.running.map(({ property }) => property)).not.toContain(
        'scale',
    );
    const closedRunning = closed.running.map(({ property }) => property);
    expect(closedRunning).toContain('scale');
    expect(closedRunning).not.toContain('switch-out');
});

test('switching a sub-category pops the header and the grid in again', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    const pickerContent = page.locator('[data-items-picker-content="true"]');
    await settleMotion(pickerContent);
    const motion = await recordPickerMotion(page);

    await page.getByRole('button', { name: 'Malč' }).click();
    await expect(pickerContent).toHaveAttribute(
        'data-active-items-picker',
        'Malč',
    );
    await expect
        .poll(motion.read)
        .toEqual(
            expect.arrayContaining([
                expect.stringMatching(
                    /^animation:.*items-label-in.*\|label:Malč$/u,
                ),
                expect.stringMatching(/^animation:.*game-pop.*\|medallion$/u),
                expect.stringMatching(/^animation:.*game-pop.*\|back$/u),
                expect.stringMatching(
                    /^animation:.*items-socket-pop.*\|grid$/u,
                ),
            ]),
        );

    await settleMotion(pickerContent);
    await motion.clear();
    await page.getByRole('button', { name: 'Natrag' }).click();
    await expect(pickerContent).toHaveAttribute(
        'data-active-items-picker',
        'Dekoracija',
    );
    await expect(page.getByRole('button', { name: 'Natrag' })).toHaveCount(0);
    await expect
        .poll(motion.read)
        .toEqual(
            expect.arrayContaining([
                expect.stringMatching(
                    /^animation:.*items-label-in.*\|label:Dekoracija$/u,
                ),
                expect.stringMatching(/^animation:.*game-pop.*\|medallion$/u),
                expect.stringMatching(
                    /^animation:.*items-socket-pop.*\|grid$/u,
                ),
            ]),
        );

    // Round trips leave exactly one artwork medallion in the header: the
    // medallion and the label are keyed apart, so neither is left behind.
    const headerMedallions = () =>
        pickerContent.evaluate((card) => {
            const header = [...card.querySelectorAll('div')].find((element) =>
                [...element.children].some((child) =>
                    child.matches('[data-game-medallion]'),
                ),
            );
            return header
                ? [...header.children].filter((child) =>
                      child.matches('[data-game-medallion]'),
                  ).length
                : 0;
        });
    for (let round = 0; round < 3; round += 1) {
        await page.getByRole('button', { name: 'Malč' }).click();
        await expect(pickerContent).toHaveAttribute(
            'data-active-items-picker',
            'Malč',
        );
        expect(await headerMedallions()).toBe(1);
        await page.getByRole('button', { name: 'Natrag' }).click();
        await expect(pickerContent).toHaveAttribute(
            'data-active-items-picker',
            'Dekoracija',
        );
        expect(await headerMedallions()).toBe(1);
    }
});

test('a picker hidden for a drag fades and rises back, while opening does not rise', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudDragStateStory />);
    const motion = await recordPickerMotion(page);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    const pickerContent = page.locator('[data-items-picker-content="true"]');
    await settleMotion(pickerContent);
    const opening = (await motion.read()).filter((entry) =>
        entry.endsWith('|card'),
    );
    expect(opening).toEqual(expect.arrayContaining(['transition:scale|card']));
    expect(opening).not.toContain('transition:translate|card');

    await page.getByRole('button', { name: 'Malč' }).click();
    const mulchButton = page.getByRole('button', {
        name: 'Malč - kora drveta',
    });
    await dragLocatorByMouse(page, mulchButton);
    await expect(pickerContent).toHaveAttribute(
        'data-items-picker-drag-hidden',
        'true',
    );
    await motion.clear();

    await page.mouse.up();
    await expect(pickerContent).toHaveAttribute(
        'data-items-picker-drag-hidden',
        'false',
    );
    await expect
        .poll(motion.read)
        .toEqual(
            expect.arrayContaining([
                'transition:opacity|card',
                'transition:translate|card',
            ]),
        );
    await settleMotion(pickerContent);
    await expect(pickerContent).toHaveCSS('opacity', '1');
    await expect(pickerContent).toHaveCSS('translate', 'none');
});

test('the recycle badge shrinks away when the carry ends while the tray is live at once', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mount(<ItemsHudTapPlacementStory raceControls />);
    const pickup = page.getByRole('button', {
        name: 'Promijeni nošenje bloka',
    });
    const tray = page.locator('[data-items-hud]');
    const badgeLabel = tray.getByText('Recikliranje');

    await pickup.dispatchEvent('click');
    await expect(badgeLabel).toBeVisible();
    await settleMotion(tray);

    // The exit lasts 140 ms: read it in the same task as the press.
    const leaving = await pickup.evaluate(async (button) => {
        if (!(button instanceof HTMLElement)) throw new Error('Not a button');
        button.click();
        await new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
        const trayElement = document.querySelector('[data-items-hud]');
        const label = Array.from(
            trayElement?.querySelectorAll('span') ?? [],
        ).find((span) => span.textContent === 'Recikliranje');
        const overlay = label?.parentElement?.parentElement;
        return {
            dropTarget:
                trayElement?.getAttribute('data-items-hud-drop-target') ?? null,
            overlayAnimations:
                overlay
                    ?.getAnimations()
                    .flatMap((animation) =>
                        animation instanceof CSSAnimation
                            ? [animation.animationName]
                            : [],
                    ) ?? null,
        };
    });
    expect(leaving.dropTarget).toBeNull();
    expect(leaving.overlayAnimations).toEqual([
        expect.stringContaining('game-pop-out'),
    ]);
    await expect(badgeLabel).toHaveCount(0);
});

test('touch drag cancellation clears HUD item placement', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudDragStateStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Namještaj' }).click();

    const stoolButton = page.getByRole('button', { name: 'Stool' });
    await dispatchTouchDrag({
        endEvent: 'pointercancel',
        locator: stoolButton,
        page,
    });

    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'idle',
    );
});

test('unaffordable item icons do not start HUD drag placement', async ({
    mount,
    page,
}) => {
    await mount(<LowSunflowerBalanceItemsHudDragStateStory />);

    await page.getByRole('button', { name: 'Alat' }).click();

    const paintRollerButton = page.getByRole('button', {
        name: 'PaintRoller',
    });
    await dragLocatorByMouse(page, paintRollerButton);
    await page.mouse.up();

    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'idle',
    );
});

test('item details place button keeps the soft color treatment', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Namještaj' }).click();
    await page.getByRole('button', { name: 'Stool' }).click();

    const placeButton = page.getByRole('button', { name: /Postavi.*10/u });
    await expect(placeButton).toBeVisible();
    await expect(placeButton).toHaveClass(/bg-primary\/10/u);

    const pricePill = placeButton.locator('div').filter({ hasText: '10' });
    await expect(pricePill).toHaveClass(/bg-primary\/15/u);
});

test('horse placement requires and persists one explicit coat variant', async ({
    mount,
    page,
}) => {
    const placementBodies: unknown[] = [];
    await page.route(
        /\/api(?:\/gredice)?\/gardens\/1\/blocks$/u,
        async (route) => {
            placementBodies.push(route.request().postDataJSON());
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 'placed-horse',
                    position: { x: 0, y: 0 },
                    variant: 4,
                }),
            });
        },
    );

    await mount(<HorseItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Ljubimci' }).click();
    await page.getByRole('button', { name: 'Staja za konja' }).click();

    const coatPicker = page.getByRole('group', { name: 'Boja dlake' });
    await expect(coatPicker).toBeVisible();
    await expect(coatPicker.getByRole('radio')).toHaveCount(6);

    const placeButton = page.getByRole('button', { name: /Postavi.*500/u });
    await expect(placeButton).toBeDisabled();
    await expect(
        page.getByText('Odaberi boju dlake prije postavljanja.'),
    ).toBeVisible();

    await coatPicker.getByText('Palomino', { exact: true }).click();
    await expect(
        coatPicker.getByRole('radio', { name: 'Palomino' }),
    ).toBeChecked();
    await expect(placeButton).toBeEnabled();
    await placeButton.click();

    await expect.poll(() => placementBodies.length).toBe(1);
    expect(placementBodies[0]).toMatchObject({
        blockName: 'HorseStable',
        variant: 4,
    });
    await expect(coatPicker).toHaveCount(0);
});

test('horse coat picker uses the mobile viewport without overflowing its controls', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mount(<HorseItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Ljubimci' }).click();
    await page.getByRole('button', { name: 'Staja za konja' }).click();

    const coatPicker = page.getByRole('group', { name: 'Boja dlake' });
    const details = coatPicker.locator(
        'xpath=ancestor::*[@data-items-hud-surface="true"][1]',
    );
    await expect(details).toBeVisible();
    // The card grows out of its item; measure it once it has settled.
    await settleMotion(details);

    const detailsBox = await details.boundingBox();
    expect(detailsBox).not.toBeNull();
    expect(detailsBox?.width ?? 0).toBeGreaterThan(320);
    expect(detailsBox?.x ?? 0).toBeGreaterThanOrEqual(0);
    expect((detailsBox?.x ?? 0) + (detailsBox?.width ?? 0)).toBeLessThanOrEqual(
        MOBILE_VIEWPORT.width,
    );

    const controlsFit = await coatPicker
        .locator('label')
        .evaluateAll((labels) =>
            labels.every((label) => label.scrollWidth <= label.clientWidth),
        );
    expect(controlsFit).toBe(true);
});

test('horse drag placement is unavailable until a coat is selected and carries it', async ({
    mount,
    page,
}) => {
    await mount(<HorseItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Ljubimci' }).click();

    const horseButton = page.getByRole('button', {
        name: 'Staja za konja',
    });
    await dragLocatorByMouse(page, horseButton);
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'idle',
    );

    await horseButton.click();
    await page.getByText('Sivac', { exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Sivac' })).toBeChecked();
    await page.keyboard.press('Escape');
    await dragLocatorByMouse(page, horseButton);

    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'HorseStable:drag:3',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'HorseStable:drop:3',
    );
});

test('item placement starts near the current camera target', async ({
    mount,
    page,
}) => {
    const placeRequestPositions: Array<{ x: number; y: number }> = [];

    await page.route(
        /\/api(?:\/gredice)?\/gardens\/1\/blocks$/u,
        async (route) => {
            const position = getPlacementRequestPosition(
                route.request().postDataJSON(),
            );
            if (position) {
                placeRequestPositions.push(position);
            }

            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 'placed-block-1',
                    position: { x: 12, y: -8 },
                }),
            });
        },
    );

    await mount(<ItemsHudCameraTargetStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Namještaj' }).click();
    await page.getByRole('button', { name: 'Stool' }).click();
    await page.getByRole('button', { name: /Postavi.*10/u }).click();

    await expect.poll(() => placeRequestPositions.length).toBe(1);
    expect(placeRequestPositions).toEqual([{ x: 12, y: -8 }]);
});

test('item placement reserves local positions while requests are pending', async ({
    mount,
    page,
}) => {
    const placeRequestPositions: Array<{ x: number; y: number }> = [];
    const releaseResponses: Array<() => void> = [];

    await page.route(
        /\/api(?:\/gredice)?\/gardens\/1\/blocks$/u,
        async (route) => {
            const position = getPlacementRequestPosition(
                route.request().postDataJSON(),
            );
            if (position) {
                placeRequestPositions.push(position);
            }
            const blockId = `placed-block-${placeRequestPositions.length.toString()}`;

            await new Promise<void>((resolve) => {
                releaseResponses.push(resolve);
            });

            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: blockId,
                    position: { x: 0, y: 0 },
                }),
            });
        },
    );

    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Blokovi' }).click();
    await page.getByRole('button', { name: 'Trava' }).click();
    await page
        .getByRole('button', { name: 'Block Grass', exact: true })
        .click();

    const placeButton = page.getByRole('button', { name: /Postavi.*10/u });
    await expect(placeButton).toBeEnabled();

    await placeButton.dblclick();
    await expect.poll(() => placeRequestPositions.length).toBe(2);
    await expect(placeButton).toBeEnabled();
    expect(placeRequestPositions[0]).not.toEqual(placeRequestPositions[1]);

    for (const releaseResponse of releaseResponses) {
        releaseResponse();
    }
});

test('item placement subtracts pending sunflower spends before enabling more purchases', async ({
    mount,
    page,
}) => {
    const placeRequestPositions: Array<{ x: number; y: number }> = [];
    const releaseResponses: Array<() => void> = [];

    await page.route(
        /\/api(?:\/gredice)?\/gardens\/1\/blocks$/u,
        async (route) => {
            const position = getPlacementRequestPosition(
                route.request().postDataJSON(),
            );
            if (position) {
                placeRequestPositions.push(position);
            }
            const blockId = `placed-block-${placeRequestPositions.length.toString()}`;

            await new Promise<void>((resolve) => {
                releaseResponses.push(resolve);
            });

            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: blockId,
                    position: { x: 0, y: 0 },
                }),
            });
        },
    );

    await mount(<LowSunflowerBalanceItemsHudStory />);

    await page.getByRole('button', { name: 'Blokovi' }).click();
    await page.getByRole('button', { name: 'Trava' }).click();
    await page
        .getByRole('button', { name: 'Block Grass', exact: true })
        .click();

    const placeButton = page.getByRole('button', { name: /Postavi.*10/u });
    await expect(placeButton).toBeEnabled();

    await placeButton.dblclick();
    await expect.poll(() => placeRequestPositions.length).toBe(2);
    await expect(placeButton).toBeDisabled();

    for (const releaseResponse of releaseResponses) {
        releaseResponse();
    }
});

test('decoration picker scrolls when the viewport is too short for all items', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(SHORT_MOBILE_VIEWPORT);
    await mount(<ItemsHudAlignmentStory />);

    await page.getByRole('button', { name: 'Dekoracija' }).click();

    const firstItem = page.getByRole('button', { name: 'Posude' });
    const lastItem = page.getByRole('button', { name: 'CactusPricklyPear' });

    await expect(firstItem).toBeVisible();
    await waitForPickerMotion(
        page.locator('[data-items-picker-content="true"]'),
    );

    const scrollArea = page.locator('[data-items-picker-scroll]');
    const popoverBox = await scrollArea.boundingBox();
    expect(popoverBox).not.toBeNull();
    expect(
        (popoverBox?.y ?? 0) + (popoverBox?.height ?? 0),
    ).toBeLessThanOrEqual(SHORT_MOBILE_VIEWPORT.height + 1);

    const scrollState = await scrollArea.evaluate((node) => ({
        scrollHeight: node.scrollHeight,
        clientHeight: node.clientHeight,
    }));
    expect(scrollState.scrollHeight).toBeGreaterThan(scrollState.clientHeight);

    await expect(lastItem).not.toBeInViewport();
    await lastItem.scrollIntoViewIfNeeded();
    await expect(lastItem).toBeInViewport();
});

test('harvest pumpkin picker stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeHarvestPumpkins={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', { name: 'Ukrasne bundeve' }),
    ).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Ukrasna bundeva – narančasta' }),
    ).toHaveCount(0);
});

test('winter items stay out of the shop until they are published', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory />);
    const winter = page.getByRole('button', { name: 'Zima', exact: true });
    await expect(
        page.getByRole('button', { name: 'Jesen', exact: true }),
    ).toBeVisible();
    await expect(winter).toHaveCount(0);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(winter).toHaveCount(0);
});

test('winter items appear once inside the local sandbox picker', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', { name: 'Drvene sanjke' }),
    ).toHaveCount(0);
    const picker = page.locator('[data-items-picker-content]');
    await picker.getByRole('button', { name: 'Zima', exact: true }).click();
    const groups = picker.locator(
        '[data-items-picker-scroll] [data-items-picker-group-label]',
    );
    const labels = await groups.allTextContents();
    const seen: string[] = [];
    for (const label of labels) {
        await picker
            .locator('[data-items-picker-scroll]')
            .getByRole('button', { name: label, exact: true })
            .click();
        const entities = picker.locator('[data-items-hud-entity^="Winter"]');
        await expect(entities.first()).toBeVisible();
        for (const button of await entities.all()) {
            const name = await button.getAttribute('data-items-hud-entity');
            // The same isometric cover every other item shows.
            const src = decodeURIComponent(
                (await button.locator('img').first().getAttribute('src')) ?? '',
            );
            expect(src).toContain(`/assets/blocks/${name}.webp`);
            seen.push(name ?? '');
        }
        await picker.getByRole('button', { name: 'Natrag' }).click();
    }
    expect(seen.toSorted()).toEqual(
        winterCollection.map(({ name }) => name).toSorted(),
    );
});

for (const { freezeTime, tray, other } of [
    {
        freezeTime: '2026-12-16T12:00:00.000Z',
        tray: { label: 'Zima', group: 'Zimske životinje' },
        other: { label: 'Jesen', group: 'Jesenska berba' },
    },
    {
        freezeTime: '2026-10-16T12:00:00.000Z',
        tray: { label: 'Jesen', group: 'Jesenska berba' },
        other: { label: 'Zima', group: 'Zimske životinje' },
    },
]) {
    test(`the tray holds ${tray.label} on a phone and ${other.label} waits among the decorations`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await mount(<WinterItemsHudStory freezeTime={freezeTime} />);
        const trayRow = page.locator('[data-items-hud] > div').last();
        expect(
            await trayRow.evaluate(
                (node) => node.scrollWidth <= node.clientWidth,
            ),
        ).toBe(true);
        await expect(
            page.getByRole('button', { name: other.label, exact: true }),
        ).toHaveCount(0);
        await page
            .getByRole('button', { name: tray.label, exact: true })
            .click();
        await page
            .getByRole('button', { name: tray.group, exact: true })
            .click();
        await expect(
            page.locator(`[data-active-items-picker="${tray.group}"]`),
        ).toBeVisible();
        await page.keyboard.press('Escape');

        await page
            .getByRole('button', { name: 'Dekoracija', exact: true })
            .click();
        await page
            .getByRole('button', { name: other.label, exact: true })
            .click();
        await page
            .getByRole('button', { name: other.group, exact: true })
            .click();
        // Back goes up one group at a time. The first sheet may still be
        // closing, so each button is looked up in its own group.
        for (const label of [other.group, other.label]) {
            const group = page.locator(`[data-active-items-picker="${label}"]`);
            await expect(group).toBeVisible();
            await group.getByRole('button', { name: 'Natrag' }).click();
        }
        await expect(
            page.locator('[data-active-items-picker="Dekoracija"]'),
        ).toBeVisible();
    });
}

for (const { season, freezeTime, tray } of [
    { season: 'winter', freezeTime: '2026-12-31T20:00:00.000Z', tray: 'Zima' },
    {
        season: 'summer',
        freezeTime: '2026-07-01T12:00:00.000Z',
        tray: 'Dekoracija',
    },
]) {
    test(`firework boxes are sold under ${tray} in ${season}, each at its own price`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await mount(
            <WinterItemsHudStory
                freezeTime={freezeTime}
                includeFireworkBoxes
            />,
        );
        await page.getByRole('button', { name: tray, exact: true }).click();
        await page
            .getByRole('button', { name: 'Vatromet', exact: true })
            .click();
        const group = page.locator('[data-active-items-picker="Vatromet"]');
        const boxes = group.locator('[data-items-hud-entity]');
        await expect(boxes).toHaveCount(fireworkBoxNames.length);
        expect(
            await boxes.evaluateAll((nodes) =>
                nodes.map((node) => node.getAttribute('data-items-hud-entity')),
            ),
        ).toEqual(fireworkBoxNames);
        const [box] = fireworkBoxCollection;
        await group.locator(`[data-items-hud-entity="${box?.name}"]`).click();
        await expect(
            page.getByRole('button', {
                name: new RegExp(`Postavi.*${box?.sunflowers}`, 'u'),
            }),
        ).toBeVisible();
    });
}

test('firework boxes stay out of the shop until they are published', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<WinterItemsHudStory freezeTime="2026-12-31T20:00:00.000Z" />);
    const fireworks = page.getByRole('button', {
        name: 'Vatromet',
        exact: true,
    });
    await page.getByRole('button', { name: 'Zima', exact: true }).click();
    await expect(
        page.getByRole('button', { name: 'Zimske životinje', exact: true }),
    ).toBeVisible();
    await expect(fireworks).toHaveCount(0);
});

test('a winter animal is sold at its own price', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<WinterItemsHudStory freezeTime="2026-12-16T12:00:00.000Z" />);
    await page.getByRole('button', { name: 'Zima', exact: true }).click();
    await page
        .getByRole('button', { name: 'Zimske životinje', exact: true })
        .click();
    await page.locator('[data-items-hud-entity="WinterPenguin"]').click();
    const price = winterCollection.find(
        ({ name }) => name === 'WinterPenguin',
    )?.sunflowers;
    await expect(
        page.getByRole('button', {
            name: new RegExp(`Postavi.*${price}`, 'u'),
        }),
    ).toBeDisabled();
    await expect(
        page.getByText('Nedovoljno suncokreta.', { exact: true }),
    ).toBeVisible();
});

test('harvest pumpkin sandbox items appear only inside their picker', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', { name: 'Ukrasna bundeva – narančasta' }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Ukrasne bundeve' }).click();
    for (const item of harvestPumpkins) {
        await expect(
            page.getByRole('button', {
                name: item.information.label,
                exact: true,
            }),
        ).toHaveCount(1);
    }
});

test('harvest pumpkin drag keeps the exact purchased shape and colour', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await page.getByRole('button', { name: 'Ukrasne bundeve' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasna tikvica – zelena',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'HarvestPumpkinGourdGreen:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'HarvestPumpkinGourdGreen:drop',
    );
});

test('scarecrow stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeGardenScarecrow={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', { name: 'Vrtno strašilo', exact: true }),
    ).toHaveCount(0);
});

test('scarecrow appears once in the local sandbox', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', { name: 'Vrtno strašilo', exact: true }),
    ).toHaveCount(1);
});

test('scarecrow drag keeps the catalogue identity', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={100} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', { name: 'Vrtno strašilo', exact: true }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'GardenScarecrow:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'GardenScarecrow:drop',
    );
});

test('harvest crates stay hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeHarvestCrates={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    for (const item of harvestCrates) {
        await expect(
            page.getByRole('button', {
                name: item.information.label,
                exact: true,
            }),
        ).toHaveCount(0);
    }
});

test('harvest crates each appear once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    for (const item of harvestCrates) {
        await expect(
            page.getByRole('button', {
                name: item.information.label,
                exact: true,
            }),
        ).toHaveCount(1);
    }
});

for (const item of harvestCrates) {
    test(`harvest crate drag keeps ${item.name} identity`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(TABLET_VIEWPORT);
        await mount(<ItemsHudDragStateStory accountSunflowers={100} />);
        await page.getByRole('button', { name: 'Dekoracija' }).click();
        await dragLocatorByMouse(
            page,
            page.getByRole('button', {
                name: item.information.label,
                exact: true,
            }),
        );
        await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
            `${item.name}:drag`,
        );
        await page.mouse.up();
        await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
            `${item.name}:drop`,
        );
    });
}

test('wheelbarrow stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeHarvestWheelbarrow={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasna kolica s bundevama 2 × 1',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('wheelbarrow appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasna kolica s bundevama 2 × 1',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('wheelbarrow drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasna kolica s bundevama 2 × 1',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'HarvestWheelbarrow:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'HarvestWheelbarrow:drop',
    );
});

test('autumn asters stay hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeAutumnAsterPots={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    for (const item of autumnAsterPots) {
        await expect(
            page.getByRole('button', {
                name: item.information.label,
                exact: true,
            }),
        ).toHaveCount(0);
    }
});

test('autumn asters each appear once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    for (const item of autumnAsterPots) {
        await expect(
            page.getByRole('button', {
                name: item.information.label,
                exact: true,
            }),
        ).toHaveCount(1);
    }
});

for (const item of autumnAsterPots) {
    test(`autumn aster drag keeps ${item.name} identity`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(TABLET_VIEWPORT);
        await mount(<ItemsHudDragStateStory accountSunflowers={100} />);
        await page.getByRole('button', { name: 'Dekoracija' }).click();
        await dragLocatorByMouse(
            page,
            page.getByRole('button', {
                name: item.information.label,
                exact: true,
            }),
        );
        await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
            `${item.name}:drag`,
        );
        await page.mouse.up();
        await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
            `${item.name}:drop`,
        );
    });
}

test('autumn shrub stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeAutumnShrub={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Listopadni ukrasni grm',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('autumn shrub appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Listopadni ukrasni grm',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('autumn shrub drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Listopadni ukrasni grm',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnShrub:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnShrub:drop',
    );
});

test('woodland mushrooms stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeWoodlandMushrooms={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasne šumske gljive',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('woodland mushrooms appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasne šumske gljive',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('woodland mushrooms drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasne šumske gljive',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'WoodlandMushrooms:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'WoodlandMushrooms:drop',
    );
});

test('fallen log stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeFallenLog={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Palo deblo s mahovinom',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('fallen log appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Palo deblo s mahovinom',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('fallen log drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Palo deblo s mahovinom',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'FallenLog:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'FallenLog:drop',
    );
});

test('autumn leaf piles stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeAutumnLeafPiles={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Ukrasno jesensko lišće/,
        }),
    ).toHaveCount(0);
});

test('autumn leaf piles appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Ukrasno jesensko lišće/,
        }),
    ).toHaveCount(2);
});

test('autumn leaf piles drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasno jesensko lišće – niska hrpa',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnLeafPileMound:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnLeafPileMound:drop',
    );
});

test('leaf rake stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeLeafRake={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Grablje s hrpom lišća',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('leaf rake appears once in the local sandbox', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Grablje s hrpom lišća',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('leaf rake drag keeps the catalogue identity', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Grablje s hrpom lišća',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'LeafRake:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'LeafRake:drop',
    );
});

test('blanket bench stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeAutumnBlanketBench={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Drvena klupa s jesenskom dekom 2 × 1',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('blanket bench appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Drvena klupa s jesenskom dekom 2 × 1',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('blanket bench drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Drvena klupa s jesenskom dekom 2 × 1',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnBlanketBench:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnBlanketBench:drop',
    );
});

test('tea table stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeGardenTeaTable={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Vrtni stolić s čajem',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('tea table appears once in the local sandbox', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Vrtni stolić s čajem',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('tea table drag keeps the catalogue identity', async ({ mount, page }) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Vrtni stolić s čajem',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'GardenTeaTable:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'GardenTeaTable:drop',
    );
});

test('chestnut cart stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeChestnutRoastingCart={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Kolica s pečenim kestenima 2 × 1',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('chestnut cart appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Kolica s pečenim kestenima 2 × 1',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('chestnut cart drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Kolica s pečenim kestenima 2 × 1',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'ChestnutRoastingCart:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'ChestnutRoastingCart:drop',
    );
});

test('stacked firewood stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeStackedFirewood={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Složena drva za ogrjev',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('stacked firewood appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Složena drva za ogrjev',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('stacked firewood drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Složena drva za ogrjev',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'StackedFirewood:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'StackedFirewood:drop',
    );
});

test('garden brazier stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeGardenBrazier={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasno vrtno ložište',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('garden brazier appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasno vrtno ložište',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('garden brazier drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasno vrtno ložište',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'GardenBrazier:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'GardenBrazier:drop',
    );
});

test('autumn grasses stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeAutumnGrasses={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Ukrasne jesenske trave/,
        }),
    ).toHaveCount(0);
});

test('autumn grasses appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Ukrasne jesenske trave/,
        }),
    ).toHaveCount(2);
});

test('autumn grasses drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasne jesenske trave – niski zlatni busen',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnGrassTuft:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnGrassTuft:drop',
    );
});

test('seed drying rack stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeSeedDryingRack={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasni stalak za sušenje sjemena',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('seed drying rack appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasni stalak za sušenje sjemena',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('seed drying rack drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasni stalak za sušenje sjemena',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'SeedDryingRack:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'SeedDryingRack:drop',
    );
});

test('woodland arrangements stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeWoodlandArrangements={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Šumski ukras/,
        }),
    ).toHaveCount(0);
});

test('woodland arrangements appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Šumski ukras/,
        }),
    ).toHaveCount(3);
});

test('woodland arrangements drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Šumski ukras – žirevi',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'WoodlandAcorns:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'WoodlandAcorns:drop',
    );
});

test('autumn entrances stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeAutumnEntrances={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Jesenski ulaz/,
        }),
    ).toHaveCount(0);
});

test('autumn entrances appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Jesenski ulaz/,
        }),
    ).toHaveCount(3);
});

test('autumn entrances drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Jesenski ulaz – vijenac na stupu',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnWreathPost:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'AutumnWreathPost:drop',
    );
});

test('seasonal maple stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeSeasonalMaple={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasni javor',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('seasonal maple appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasni javor',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('seasonal maple drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasni javor',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'SeasonalMaple:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'SeasonalMaple:drop',
    );
});

test('bird feeder stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeBirdFeeder={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasna hranilica za ptice',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('bird feeder appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Ukrasna hranilica za ptice',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('bird feeder drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Ukrasna hranilica za ptice',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'BirdFeeder:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'BirdFeeder:drop',
    );
});

test('pumpkin lanterns stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includePumpkinLanterns={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Bundeva svjetiljka/,
        }),
    ).toHaveCount(0);
});

test('pumpkin lanterns appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Bundeva svjetiljka/,
        }),
    ).toHaveCount(2);
});

test('pumpkin lanterns drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Bundeva svjetiljka – osmijeh',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'PumpkinLanternSmile:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'PumpkinLanternSmile:drop',
    );
});

test('halloween accents stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeHalloweenAccents={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Dobroćudni duh|Paučina na drvenom okviru/,
        }),
    ).toHaveCount(0);
});

test('halloween accents appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: /Dobroćudni duh|Paučina na drvenom okviru/,
        }),
    ).toHaveCount(2);
});

test('halloween accents drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Dobroćudni duh',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'FriendlyGhost:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'FriendlyGhost:drop',
    );
});

test('hedgehog shelter stays hidden before catalogue publication', async ({
    mount,
    page,
}) => {
    await mount(<ItemsHudAlignmentStory includeHedgehogShelter={false} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Sklonište za ježa',
            exact: true,
        }),
    ).toHaveCount(0);
});

test('hedgehog shelter appears once in the local sandbox', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<LocalSandboxItemsHudStory />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await expect(
        page.getByRole('button', {
            name: 'Sklonište za ježa',
            exact: true,
        }),
    ).toHaveCount(1);
});

test('hedgehog shelter drag keeps the catalogue identity', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(TABLET_VIEWPORT);
    await mount(<ItemsHudDragStateStory accountSunflowers={150} />);
    await page.getByRole('button', { name: 'Dekoracija' }).click();
    await dragLocatorByMouse(
        page,
        page.getByRole('button', {
            name: 'Sklonište za ježa',
            exact: true,
        }),
    );
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'HedgehogShelter:drag',
    );
    await page.mouse.up();
    await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
        'HedgehogShelter:drop',
    );
});
