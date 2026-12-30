import { expect, test } from '@playwright/experimental-ct-react';
import {
    GardenBoxStoreHookStory,
    InventoryHudAdventBackpackStory,
    InventoryHudBackpackOpenStory,
    InventoryHudClosedStory,
    InventoryHudGardenBoxesOpenStory,
    InventoryHudStoredPacksStory,
    InventoryHudTriggerlessStory,
} from './InventoryHudStory';
import { settleMotion } from './motionTestSupport';

test('a retired pack link opens the backpack with only the ordinary tabs', async ({
    mount,
    page,
}) => {
    const requests: string[] = [];
    page.on('request', (request) => {
        if (request.url().includes('/garden-pack'))
            requests.push(request.url());
    });
    await mount(<InventoryHudBackpackOpenStory tab="gardenPacks" />);
    await expect(page.getByRole('tab', { name: /^Ruksak/ })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    await expect(page.getByRole('tab', { name: /Kutije/ })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(2);
    expect(requests).toEqual([]);
});

test('only eligible Advent blocks can be placed from the backpack', async ({
    mount,
    page,
}) => {
    await mount(<InventoryHudAdventBackpackStory />);
    for (const name of ['Zelena poklon kutija', 'Kanta', 'Adventski bor']) {
        await page.getByRole('button', { name: new RegExp(name, 'u') }).click();
        const detail = page.getByRole('dialog', { name, exact: true });
        const place = detail.getByRole('button', { name: 'Dodaj u vrt' });
        if (name === 'Adventski bor') await expect(place).toBeEnabled();
        else await expect(place).toHaveCount(0);
        await detail.getByRole('button', { name: 'Zatvori' }).click();
    }
});

test('Advent gift block placement refreshes inventory and replays its operation after a missing response', async ({
    mount,
    page,
}) => {
    const operationIds: string[] = [];
    let gardenRefreshes = 0;
    await page.route('**/api/gardens/selected', (route) => {
        gardenRefreshes++;
        return route.fulfill({
            json: { id: 1, name: 'Test garden', isSandbox: false, stacks: {} },
        });
    });
    await page.route('**/api/inventory', (route) =>
        route.fulfill({
            json: {
                items:
                    operationIds.length < 2
                        ? [
                              {
                                  entityId: '389',
                                  entityTypeName: 'block',
                                  amount: 1,
                                  adventPlaceable: true,
                              },
                          ]
                        : [],
                nextCursor: null,
                gardenBoxes: [],
            },
        }),
    );
    await page.route(
        '**/api/inventory/advent/1/items/block/389/place',
        (route) => {
            operationIds.push(route.request().postDataJSON().operationId);
            if (operationIds.length === 1) return route.abort('failed');
            return route.fulfill({
                json: {
                    id: 'advent-gift-block',
                    position: { x: 1, y: 1 },
                    item: {
                        entityTypeName: 'block',
                        entityId: '389',
                        amount: 1,
                    },
                },
            });
        },
    );
    await mount(<InventoryHudAdventBackpackStory />);
    const gift = page.getByRole('button', { name: /Crvena poklon kutija/u });
    const detail = page.getByRole('dialog', { name: 'Crvena poklon kutija' });
    const place = detail.getByRole('button', { name: 'Dodaj u vrt' });

    await gift.click();
    await place.click();
    await expect(detail.getByRole('alert')).toHaveText(
        'Predmet nije moguće postaviti. Pokušaj ponovno.',
    );
    await detail.getByRole('button', { name: 'Zatvori' }).click();
    await gift.click();
    await place.click();

    await expect(detail).toBeHidden();
    await expect(gift).toHaveCount(0);
    expect(gardenRefreshes).toBeGreaterThanOrEqual(2);
    expect(operationIds).toHaveLength(2);
    expect(operationIds[0]).toMatch(/^[a-f0-9-]{36}$/u);
    expect(operationIds[1]).toBe(operationIds[0]);
});

test('inventory requests responsive plant thumbnails at their rendered size', async ({
    mount,
    page,
}) => {
    await mount(<InventoryHudBackpackOpenStory />);

    const plantImage = page.getByRole('img', { name: 'Cherry rajčica' });
    // Measure the backpack once it has grown in, not mid-pop.
    await settleMotion(page.getByRole('dialog', { name: 'Inventar' }));

    await expect(plantImage).toHaveAttribute(
        'sizes',
        '(max-width: 767px) calc((100vw - 5.5rem) / 6), 68px',
    );
    expect(
        await plantImage.evaluate(
            (image) => image.getBoundingClientRect().width,
        ),
    ).toBeGreaterThan(64);
});

test('inventory HUD badge counts backpack items without garden box contents', async ({
    mount,
    page,
}) => {
    await mount(<InventoryHudClosedStory />);

    const inventoryButton = page.locator('button[title="Inventar"]');
    const inventoryIcon = inventoryButton.locator(
        '[data-inventory-trigger-icon]',
    );
    const inventoryHudShell = page.locator('[data-inventory-hud-shell]');

    await expect(inventoryButton).toBeVisible();
    await expect(inventoryButton).toHaveAccessibleName(
        'Inventar, broj predmeta: 3',
    );
    // The trigger is a large grass medallion with no label under it.
    await expect(inventoryHudShell).toHaveCSS('width', '56px');
    await expect(inventoryHudShell).toHaveCSS('height', '56px');
    await expect(inventoryHudShell).toHaveCSS('border-radius', '9999px');
    await expect(
        inventoryHudShell.locator('[data-game-medallion][data-tone="grass"]'),
    ).toBeVisible();
    await expect(inventoryIcon).toHaveAttribute(
        'src',
        '/assets/hud/inventory-backpack.webp',
    );
    const inventoryBadge = inventoryButton.getByText('3', { exact: true });
    await expect(inventoryBadge).toBeVisible();
    await expect(inventoryBadge).toHaveCSS('pointer-events', 'none');
    await expect(inventoryButton.getByText('32', { exact: true })).toHaveCount(
        0,
    );
    await expect(inventoryButton.getByText('29', { exact: true })).toHaveCount(
        0,
    );
});

test('inventory can open directly on garden boxes tab', async ({
    mount,
    page,
}) => {
    await mount(<InventoryHudGardenBoxesOpenStory />);

    const inventoryDialog = page.getByRole('dialog');
    const modalIcon = inventoryDialog.locator('[data-inventory-modal-icon]');

    await expect(inventoryDialog).toBeVisible();
    await expect(modalIcon).toHaveAttribute(
        'src',
        '/assets/hud/inventory-backpack.webp',
    );
    await modalIcon.evaluate(async (artwork) => {
        const image = new Image();
        image.src = artwork.getAttribute('src') ?? '';
        await image.decode();
    });
    const backpackTab = page.getByRole('tab', { name: /^Ruksak\b/u });
    const backpackArtwork = backpackTab.locator('svg image');
    await expect(backpackArtwork).toHaveAttribute('href', /backpack.*\.webp/u);
    await backpackArtwork.evaluate(async (artwork) => {
        const image = new Image();
        image.src = artwork.getAttribute('href') ?? '';
        await image.decode();
    });
    await expect(
        page.getByRole('tab', { name: /Kutije\s+1/u }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Vrtna kutija 1')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Bucket' })).toBeVisible();
    await expect(page.getByText(/Predmeti u ruksaku koje možeš/u)).toBeHidden();
});

test('backpack explanation opens from the help medallion beside the close one', async ({
    mount,
    page,
}) => {
    await mount(<InventoryHudBackpackOpenStory />);

    const dialog = page.getByRole('dialog', { name: 'Inventar' });
    await expect(dialog).toBeVisible();
    await expect(page.getByText(/Predmeti u ruksaku koje možeš/u)).toBeHidden();
    await expect(
        page.getByText('Predmeti se dodaju kroz kupnju ili nagrade.'),
    ).toHaveCount(0);

    const help = dialog.getByRole('button', { name: 'O ruksaku' });
    const close = dialog.getByRole('button', { name: 'Zatvori' });
    await expect(help).toHaveAttribute('title', 'O ruksaku');
    // Measure the medallions once the backpack has grown in, not mid-pop.
    await settleMotion(dialog);
    const [helpBox, closeBox] = await Promise.all([
        help.boundingBox(),
        close.boundingBox(),
    ]);
    if (!helpBox || !closeBox) {
        throw new Error('Expected the help and close medallions');
    }
    expect(helpBox.width).toBe(44);
    expect(helpBox.y).toBe(closeBox.y);
    expect(closeBox.x - (helpBox.x + helpBox.width)).toBe(0);

    await help.focus();
    await page.keyboard.press('Enter');
    const tip = page.locator('[data-game-modal-help-tip]');
    await expect(tip).toBeVisible();
    await expect(tip).toHaveAccessibleName('O ruksaku');
    await expect(tip).toContainText(
        'Predmeti u ruksaku koje možeš iskoristiti pri sadnji ili izvođenju radnji u vrtu.',
    );
    await expect(tip).toContainText('Klikni na predmet za više informacija.');
    await expect
        .poll(() =>
            tip.evaluate((node) => node.contains(document.activeElement)),
        )
        .toBe(true);
    // The card portals into the dialog; the close medallion stays seated.
    expect(await close.boundingBox()).toEqual(closeBox);

    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await expect(help).toBeFocused();
    await expect(dialog).toBeVisible();
});

test('backpack help medallion sits in the corner of the phone bottom sheet', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ height: 844, width: 390 });
    await mount(<InventoryHudBackpackOpenStory />);

    const dialog = page.getByRole('dialog', { name: 'Inventar' });
    const help = dialog.getByRole('button', { name: 'O ruksaku' });
    await expect(help).toBeVisible();
    await settleMotion(dialog);
    const [helpBox, dialogBox] = await Promise.all([
        help.boundingBox(),
        dialog.boundingBox(),
    ]);
    if (!helpBox || !dialogBox) {
        throw new Error('Expected the help medallion and the sheet');
    }
    expect(dialogBox.x + dialogBox.width - (helpBox.x + helpBox.width)).toBe(6);
    expect(helpBox.y - dialogBox.y).toBeLessThan(12);

    await help.click();
    const tip = page.locator('[data-game-modal-help-tip]');
    await expect(tip).toBeVisible();
    const tipBox = await tip.boundingBox();
    expect(tipBox).not.toBeNull();
    expect((tipBox?.x ?? 0) + (tipBox?.width ?? 0)).toBeLessThanOrEqual(390);
    expect(tipBox?.x ?? 0).toBeGreaterThanOrEqual(0);
});

test('garden box block item can be placed back into the garden', async ({
    mount,
    page,
}) => {
    let placeRequestCount = 0;
    await page.route(
        /\/api(?:\/gredice)?\/inventory\/garden-boxes\/1\/garden-box-1\/items\/block\/1\/place$/u,
        async (route) => {
            placeRequestCount += 1;
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 'placed-block-1',
                    position: { x: 0, y: 0 },
                    item: {
                        amount: 1,
                        entityId: '1',
                        entityTypeName: 'block',
                    },
                }),
            });
        },
    );

    await mount(<InventoryHudGardenBoxesOpenStory />);

    await page
        .locator('button', { has: page.getByRole('img', { name: 'Bucket' }) })
        .click();

    await expect(page.getByRole('dialog', { name: 'Bucket' })).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Dodaj u vrt' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Dodaj u vrt' }).click();

    await expect.poll(() => placeRequestCount).toBe(1);
    await expect(page.getByRole('dialog', { name: 'Bucket' })).toBeHidden();
});

test('inventory opens without a HUD shell for avatar garden box interactions', async ({
    mount,
    page,
}) => {
    await mount(<InventoryHudTriggerlessStory />);

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('Vrtna kutija 1')).toBeVisible();
    await expect(page.locator('[data-inventory-hud-shell]')).toHaveCount(0);
    await expect(page.locator('button[title="Inventar"]')).toHaveCount(0);
});

test('exact stored units stay separate from ordinary blocks and retain retry identity after a lost response', async ({
    mount,
    page,
}) => {
    const operations: string[] = [];
    let placed = false;
    const purchaseId = '12345678-1234-4234-8234-123456789012';
    await page.route(
        '**/api/accounts/current/garden-packs/**/retrieve',
        async (route) => {
            const request = route.request().postDataJSON();
            operations.push(request.operationId);
            expect(route.request().url()).toContain(
                `${purchaseId}/units/bucket/1/retrieve`,
            );
            expect(request.gardenBoxBlockId).toBe('garden-box-1');
            if (operations.length === 1) {
                await route.abort('failed');
                return;
            }
            placed = true;
            await route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({
                    blockId: 'stored-block-1',
                    variant: null,
                    position: { x: 0, y: 0 },
                }),
            });
        },
    );
    await page.route('**/api/inventory', (route) =>
        route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify({
                items: [],
                nextCursor: null,
                gardenBoxes: [
                    {
                        blockId: 'garden-box-1',
                        gardenId: 1,
                        gardenName: 'Test garden',
                        items: [
                            {
                                entityId: '1',
                                entityTypeName: 'block',
                                amount: 1,
                                name: 'Bucket',
                            },
                            ...(placed ? [2] : [1, 2]).map((unitOrdinal) => ({
                                entityId: '1',
                                entityTypeName: 'block',
                                amount: 1,
                                name: 'Bucket',
                                packUnit: {
                                    purchaseId,
                                    lineId: 'bucket',
                                    unitOrdinal,
                                },
                                blockId: `stored-block-${unitOrdinal}`,
                                variant: null,
                            })),
                        ],
                    },
                ],
            }),
        }),
    );
    await mount(<InventoryHudStoredPacksStory />);
    await expect(page.locator('[data-stored-pack-unit]')).toHaveCount(2);
    await expect(page.getByText('1/6 vrsta · 3/60 blokova')).toBeVisible();
    await page
        .locator(`[data-stored-pack-unit="${purchaseId}:bucket:1"]`)
        .click();
    await page
        .getByRole('button', { name: 'Dodaj u vrt', exact: true })
        .click();
    await expect(
        page.getByText(/Failed to fetch|NetworkError|Load failed/u),
    ).toBeVisible();
    await expect(page.locator('[data-stored-pack-unit]')).toHaveCount(2);
    await page
        .getByRole('button', { name: 'Dodaj u vrt', exact: true })
        .click();
    await expect(
        page.locator(`[data-stored-pack-unit="${purchaseId}:bucket:1"]`),
    ).toHaveCount(0);
    await expect(
        page.locator(`[data-stored-pack-unit="${purchaseId}:bucket:2"]`),
    ).toHaveCount(1);
    expect(operations).toHaveLength(2);
    expect(operations[1]).toBe(operations[0]);
});

test('store hook retains an exact command after a lost response and clears it after a definitive rejection', async ({
    mount,
    page,
}) => {
    const operations: string[] = [];
    await page.route('**/store-in-garden-box', async (route) => {
        const request = route.request().postDataJSON();
        operations.push(request.operationId);
        expect(request.sourcePosition).toEqual({ x: 0, z: 0 });
        expect(request.blockIndex).toBe(1);
        if (operations.length === 1) await route.abort('failed');
        else
            await route.fulfill({
                status: 409,
                contentType: 'application/json',
                body: JSON.stringify({ error: 'Changed source' }),
            });
    });
    await page.route('**/api/inventory', (route) => route.abort());
    await mount(<GardenBoxStoreHookStory />);
    await page
        .getByRole('button', { name: 'Store exact fixture block' })
        .click();
    await expect(page.getByTestId('store-error')).toContainText(
        /Failed to fetch|NetworkError|Load failed/,
    );
    await page
        .getByRole('button', { name: 'Store exact fixture block' })
        .click();
    await expect(page.getByTestId('store-error')).toContainText(
        'Changed source',
    );
    expect(operations[1]).toBe(operations[0]);
    await page
        .getByRole('button', { name: 'Store exact fixture block' })
        .click();
    await expect.poll(() => operations.length).toBe(3);
    expect(operations[2]).not.toBe(operations[1]);
});
for (const scope of ['account', 'garden']) {
    test(`store hook rejects ${scope} changes during optimistic mutation before sending`, async ({
        mount,
        page,
    }) => {
        let requests = 0;
        await page.route('**/store-in-garden-box', async (route) => {
            requests++;
            await route.abort();
        });
        await mount(<GardenBoxStoreHookStory />);
        await page
            .getByRole('button', { name: `Store and switch ${scope}` })
            .click();
        await expect(page.getByTestId('store-error')).toContainText(
            'promijenio se',
        );
        expect(requests).toBe(0);
    });
}
