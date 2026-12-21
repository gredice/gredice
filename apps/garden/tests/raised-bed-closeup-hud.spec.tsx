import { expect, test } from '@playwright/experimental-ct-react';
import { RaisedBedCloseupHudFixture } from './RaisedBedCloseupSceneFixture';
import {
    findRaisedBedCloseupLayoutProblems,
    readRaisedBedCloseupBoxes,
    readRaisedBedCloseupFrame,
    routeRaisedBedCloseupRequests,
    waitForRaisedBedCloseupEntrance,
} from './raisedBedCloseupTestSupport';

// The close-up's whole HUD (title, fields, side buttons, action bar and the
// garden HUD around them) at real screen sizes. The scene behind it is
// covered by raised-bed-closeup-scene.spec.tsx.

const phones = [
    { height: 640, width: 360 },
    { height: 667, width: 375 },
    { height: 844, width: 390 },
    { height: 915, width: 412 },
    // A phone browser with its toolbars showing.
    { height: 548, width: 375 },
    // The phones #5929 was accepted at, the narrowest one and a short one,
    // by day and at night, when the HUD turns dark.
    { height: 568, width: 320 },
    { height: 568, night: true, width: 320 },
    { height: 640, width: 390 },
    { height: 640, night: true, width: 390 },
];

async function mountCloseup(
    {
        mount,
        page,
    }: Pick<Parameters<Parameters<typeof test>[2]>[0], 'mount' | 'page'>,
    viewport: { height: number; width: number },
    props: Parameters<typeof RaisedBedCloseupHudFixture>[0] = {},
) {
    await page.setViewportSize(viewport);
    await routeRaisedBedCloseupRequests(page);
    await mount(<RaisedBedCloseupHudFixture {...props} />);
    const grid = page.locator('[data-raised-bed-field-grid]');
    await expect(grid.locator('[data-field-appearance]')).toHaveCount(18);
    // The HUD fades in once the camera would have reached the bed.
    await expect(page.locator('[data-raised-bed-closeup-hud]')).toHaveCSS(
        'opacity',
        '1',
    );
    // The fields, title and bar pop and rise in; measure them once settled.
    await waitForRaisedBedCloseupEntrance(page);
    await expect(page.locator('[data-raised-bed-title-cluster]')).toBeVisible();
    await expect(page.locator('[data-raised-bed-action-bar]')).toBeVisible();
    if (props.night) {
        await expect(page.locator('html')).toHaveClass(/\bdark\b/u);
    }
    return grid;
}

test('a linked farm update opens the bed diary immediately', async ({
    mount,
    page,
}) => {
    await mountCloseup(
        { mount, page },
        { width: 390, height: 844 },
        { startInBedDiary: true },
    );

    const diary = page.getByRole('dialog', { name: 'Informacije o gredici' });
    await expect(diary).toBeVisible();
    await expect(diary.getByRole('tab', { name: 'Dnevnik' })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    await page.keyboard.press('Escape');
    await expect(diary).not.toBeVisible();
});

for (const phone of phones) {
    for (const bed of ['full', 'crowded'] as const) {
        test(`every field and control is clear on a ${phone.width} × ${phone.height} phone with a ${bed} bed${phone.night ? ' at night' : ''}`, async ({
            mount,
            page,
        }) => {
            await mountCloseup({ mount, page }, phone, {
                bed,
                night: phone.night,
            });

            await expect
                .poll(async () =>
                    findRaisedBedCloseupLayoutProblems(
                        await readRaisedBedCloseupBoxes(page),
                    ),
                )
                .toEqual([]);

            const boxes = await readRaisedBedCloseupBoxes(page);
            expect(boxes.tiles).toHaveLength(18);
            for (const piece of [...boxes.tiles, ...boxes.controls]) {
                expect(
                    Math.min(piece.width, piece.height),
                    `${piece.name} is a 44 px touch target`,
                ).toBeGreaterThanOrEqual(44);
            }

            const names = boxes.controls.map((control) => control.name);
            expect(names).toEqual(
                expect.arrayContaining([
                    'Završi uređivanje',
                    'Pitaj Suncokreta o ovoj gredici',
                    'Suncokreti',
                    'Dodaj biljku u polje',
                    'Sakrij dobre i loše susjede',
                ]),
            );
            // The action bar is one row of round buttons, like the pill
            // around them; watering shows only its drop.
            const actionBarControls = boxes.controls.filter(
                (control) => control.card === 'action bar',
            );
            expect(actionBarControls.length).toBeGreaterThan(1);
            for (const control of actionBarControls) {
                expect(
                    control.y + control.height / 2,
                    `${control.name} stands in the action bar's one row`,
                ).toBeCloseTo(
                    (actionBarControls[0]?.y ?? 0) +
                        (actionBarControls[0]?.height ?? 0) / 2,
                    0,
                );
            }
            const actionBar = page.locator('[data-raised-bed-action-bar]');
            const watering = actionBar.getByRole('button', {
                name: 'Zalijevanje',
            });
            await expect(watering).toHaveCSS('border-radius', '9999px');
            expect(await watering.boundingBox()).toMatchObject({
                height: 44,
                width: 44,
            });
            if (bed === 'crowded') {
                await expect(
                    page
                        .locator('[data-quick-sowing-recommendations] button')
                        .first(),
                ).toHaveCSS('border-radius', '9999px');
                // Quick sowing, the basket and the tasks all show.
                expect(boxes.cards.map((card) => card.name)).toContain(
                    'quick sowing',
                );
                expect(names).toEqual(
                    expect.arrayContaining([
                        'Košara, broj stavki: 1',
                        'Zadaci 0/1',
                    ]),
                );
            }
        });
    }
}

for (const viewport of [
    { height: 844, width: 390 },
    { height: 568, width: 320 },
    { height: 800, width: 1280 },
]) {
    test(`a guest can finish bed editing at ${viewport.width} × ${viewport.height}`, async ({
        mount,
        page,
    }) => {
        await mountCloseup({ mount, page }, viewport, { guest: true });

        const signIn = page.getByRole('button', {
            name: 'Prijava ili registracija',
        });
        const finish = page.getByRole('button', { name: 'Završi uređivanje' });
        await expect(signIn).toBeHidden();
        await finish.click();
        const closeup = page.locator('[data-raised-bed-closeup-hud]');
        await expect(closeup).toHaveAttribute('inert', '');
        await expect(closeup).toHaveCSS('opacity', '0');
        await expect(signIn).toBeVisible();
    });
}

test('a phone gives the top row to the bed title and shortens a large balance', async ({
    mount,
    page,
}) => {
    // Measure the resting gap. The balance slides in from the right.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mountCloseup({ mount, page }, { height: 640, width: 360 });

    // The profile card makes room for the title bar; it keeps its place.
    await expect(page.getByRole('button', { name: 'Profil' })).toBeHidden();
    const title = page.locator('[data-raised-bed-title-cluster]');
    const balance = page.locator('[data-sunflowers-hud-target]');
    await expect(
        balance.locator('[data-sunflowers-hud-compact-amount]'),
    ).toHaveText('1,2 M');
    // Screen readers still hear the exact balance.
    await expect(balance).toHaveAccessibleName(/1\.212\.281/u);

    const titleBox = await title.boundingBox();
    const balanceBox = await balance.boundingBox();
    expect(titleBox).not.toBeNull();
    expect(balanceBox).not.toBeNull();
    expect(titleBox?.x).toBe(8);
    expect(titleBox?.y).toBe(8);
    expect((titleBox?.x ?? 0) + (titleBox?.width ?? 0)).toBeLessThanOrEqual(
        (balanceBox?.x ?? 0) - 8,
    );

    // The card the balance opens shows it in full.
    await balance.click();
    await expect(page.locator('[data-sunflowers-card-balance]')).toHaveText(
        '1.212.281',
    );
});

test('a phone keeps a balance below a million exact', async ({
    mount,
    page,
}) => {
    await mountCloseup(
        { mount, page },
        { height: 640, width: 360 },
        { sunflowers: 999_999 },
    );

    const balance = page.locator('[data-sunflowers-hud-target]');
    await expect(balance).toContainText('999.999');
    await expect(
        balance.locator('[data-sunflowers-hud-compact-amount]'),
    ).toHaveCount(0);
});

test('the fields shrink with the screen but stay 44 px touch targets', async ({
    mount,
    page,
}) => {
    const grid = await mountCloseup(
        { mount, page },
        { height: 640, width: 360 },
    );
    const scaleAt = async () =>
        (await readRaisedBedCloseupFrame(page)).scale ?? 0;

    // 360 × 640 draws the fields a little smaller than full size.
    await expect.poll(scaleAt).toBeLessThan(1);
    await expect.poll(scaleAt).toBeGreaterThan(0.85);
    const gridBox = await grid.boundingBox();
    expect(gridBox?.width).toBeCloseTo(240 * (await scaleAt()), 0);
    expect(gridBox?.height).toBeCloseTo(510 * (await scaleAt()), 0);

    // A screen too short for the whole bed stops at the smallest size.
    await page.setViewportSize({ height: 420, width: 360 });
    await expect.poll(scaleAt).toBe(0.65);
    const boxes = await readRaisedBedCloseupBoxes(page);
    for (const tile of boxes.tiles) {
        expect(Math.min(tile.width, tile.height)).toBeGreaterThanOrEqual(44);
    }

    // A tall phone draws the bed at full size again.
    await page.setViewportSize({ height: 915, width: 412 });
    await expect.poll(scaleAt).toBe(1);
});

test('the frame sent to the camera matches where the fields are drawn', async ({
    mount,
    page,
}) => {
    const viewport = { height: 640, width: 360 };
    const grid = await mountCloseup({ mount, page }, viewport);

    await expect
        .poll(async () => (await readRaisedBedCloseupFrame(page)).scale)
        .not.toBeNull();
    const frame = await readRaisedBedCloseupFrame(page);
    const gridBox = await grid.boundingBox();
    expect(gridBox).not.toBeNull();
    const centerX = (gridBox?.x ?? 0) + (gridBox?.width ?? 0) / 2;
    const centerY = (gridBox?.y ?? 0) + (gridBox?.height ?? 0) / 2;
    expect(frame.scale).toBeCloseTo((gridBox?.width ?? 0) / 240, 3);
    expect(frame.offsetX).toBeCloseTo(centerX - viewport.width / 2, 1);
    // The fields sit 1 px above the bed they are drawn over.
    expect(frame.offsetY).toBeCloseTo(centerY + 1 - viewport.height / 2, 1);
});

for (const screen of [
    { height: 1024, name: 'tablet', width: 768 },
    { height: 800, name: 'desktop', width: 1280 },
]) {
    test(`a ${screen.name} keeps the full-size bed in the middle with its title on top`, async ({
        mount,
        page,
    }) => {
        const grid = await mountCloseup({ mount, page }, screen, {
            bed: 'crowded',
        });

        await expect
            .poll(async () =>
                findRaisedBedCloseupLayoutProblems(
                    await readRaisedBedCloseupBoxes(page),
                ),
            )
            .toEqual([]);

        const gridBox = await grid.boundingBox();
        expect(gridBox).toEqual({
            height: 510,
            width: 240,
            x: screen.width / 2 - 120,
            y: screen.height / 2 - 256,
        });
        const titleBox = await page
            .locator('[data-raised-bed-title-cluster]')
            .boundingBox();
        expect(titleBox?.x).toBe(gridBox?.x);
        expect((titleBox?.y ?? 0) + (titleBox?.height ?? 0)).toBe(
            (gridBox?.y ?? 0) - 10,
        );

        // The garden HUD stays as it is outside the close-up.
        await expect(
            page.getByRole('button', { name: 'Profil' }),
        ).toBeVisible();
        await expect(
            page.locator('[data-sunflowers-hud-target]'),
        ).toContainText('1.212.281');
        await expect(
            page.getByRole('button', { name: 'Zalijevanje' }),
        ).toBeVisible();
        expect((await readRaisedBedCloseupFrame(page)).scale).toBe(1);
    });
}

const shortDesktops = [
    { height: 620, width: 1280 },
    // The desktop window #5929 was accepted at, by day and at night.
    { height: 600, width: 1280 },
    { height: 600, night: true, width: 1280 },
];

for (const screen of shortDesktops) {
    for (const bed of ['full', 'crowded'] as const) {
        test(`a short ${screen.width} × ${screen.height} desktop window${screen.night ? ' at night' : ''} fits a ${bed} bed between its title and the action bar`, async ({
            mount,
            page,
        }) => {
            await mountCloseup({ mount, page }, screen, {
                bed,
                night: screen.night,
            });

            await expect
                .poll(async () =>
                    findRaisedBedCloseupLayoutProblems(
                        await readRaisedBedCloseupBoxes(page),
                    ),
                )
                .toEqual([]);
            const scale = (await readRaisedBedCloseupFrame(page)).scale ?? 1;
            expect(scale).toBeLessThan(1);
            expect(scale).toBeGreaterThan(0.65);
        });
    }
}

test('on a phone the title waits for the account pill to leave its row', async ({
    mount,
    page,
}) => {
    // The fixture has no camera move to wait for, like a linked bed.
    await mountCloseup({ mount, page }, { height: 844, width: 390 });
    const title = page.locator(':has(> [data-raised-bed-title-cluster])');
    // The pill fades out in 150 ms; the title starts after it.
    await expect(title).toHaveCSS('animation-delay', /0\.18s/);
});
