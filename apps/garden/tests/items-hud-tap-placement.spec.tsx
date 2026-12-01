import { expect, test } from '@playwright/experimental-ct-react';
import type { Page, Request } from '@playwright/test';
import {
    ItemsHudAlignmentStory,
    ItemsHudTapPlacementStory,
} from './ItemsHudStory';

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const placeRoute = /\/api(?:\/gredice)?\/gardens\/\d+\/blocks$/u;
const rotateRoute = /\/api(?:\/gredice)?\/gardens\/\d+\/blocks\/[^/]+$/u;

type RecordedRequest = { method: string; url: string; body: unknown };

/** Answers the purchase and rotate calls and records every one of them. */
async function routeGardenBlockWrites(
    page: Page,
    respond?: (
        request: RecordedRequest,
        count: number,
    ) => number | Promise<number>,
) {
    const requests: RecordedRequest[] = [];
    const record = (request: Request) => {
        const recorded = {
            method: request.method(),
            url: request.url(),
            body: request.postDataJSON(),
        };
        requests.push(recorded);
        return recorded;
    };

    // Fail closed on any unexpected API write, including a wrong endpoint.
    await page.route('**/api/**', async (route) => {
        const request = route.request();
        if (request.method() === 'GET') {
            const path = new URL(request.url()).pathname;
            if (path.endsWith('/accounts/current/sunflowers')) {
                return route.fulfill({ json: { amount: 50, history: [] } });
            }
            if (path.endsWith('/accounts/current')) {
                return route.fulfill({ json: { id: 'test-account' } });
            }
            return route.fulfill({ status: 503 });
        }
        record(request);
        await route.abort();
    });

    await page.route(placeRoute, async (route) => {
        const request = record(route.request());
        const status = (await respond?.(request, requests.length)) ?? 200;
        await route.fulfill({
            status,
            json:
                status === 200
                    ? { id: 'placed-block-1', variant: null }
                    : { error: 'Placement rejected' },
        });
    });
    await page.route(rotateRoute, async (route) => {
        const request = record(route.request());
        const status = (await respond?.(request, requests.length)) ?? 200;
        await route.fulfill({
            status,
            json: status === 200 ? {} : { error: 'Rotation rejected' },
        });
    });

    return requests;
}

/** Opens Blokovi → Kamen in the phone sheet and taps the stone socket. */
async function tapStoneInSheet(page: Page) {
    await page.getByRole('button', { name: 'Blokovi', exact: true }).tap();
    await page.getByRole('button', { name: 'Kamen', exact: true }).tap();
    const sheet = page.locator('[data-items-picker-layout="sheet"]');
    const stone = sheet.locator('[data-items-hud-entity="Block_Stone"]');
    await expect(stone).toBeVisible();
    await stone.tap();
    return { sheet, stone };
}

function confirmButton(page: Page) {
    return page.getByRole('button', { name: /Postavi.*5/u });
}

function expectStonePurchase(request: RecordedRequest, gardenId = 1) {
    expect(request.method).toBe('POST');
    expect(new URL(request.url).pathname).toMatch(
        new RegExp(`/gardens/${gardenId.toString()}/blocks$`, 'u'),
    );
    expect(request.body).toEqual({
        blockName: 'Block_Stone',
        expectedExistingBlocks: [],
        operationId: expect.any(String),
        position: { x: 12, y: -8 },
    });
}

function expectStoneRotation(request: RecordedRequest) {
    expect(request.method).toBe('PUT');
    expect(new URL(request.url).pathname).toMatch(
        /\/gardens\/1\/blocks\/placed-block-1$/u,
    );
    expect(request.body).toEqual({ rotation: 1 });
}

test.describe('phone tap-then-confirm placement', () => {
    test.use({ hasTouch: true, viewport: MOBILE_VIEWPORT });

    test('a tapped item waits in the garden and Postavi buys and places it once', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        const { sheet } = await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        await expect(state).toHaveText('Block_Stone@12,-8:r0');
        await expect(sheet).toBeHidden();
        await expect(page.locator('[data-items-hud]')).toBeHidden();
        await expect(page.getByTestId('hud-placement-drag-state')).toHaveText(
            'idle',
        );

        const hint = page.locator('[data-pending-placement-hint]');
        await expect(hint).toHaveText('Povuci Kamen ili dodirni mjesto');
        await expect(hint).toHaveAttribute(
            'data-pending-placement-hint',
            'ready',
        );
        const bar = page.getByRole('group', { name: 'Postavljanje predmeta' });
        const controls = [
            bar.getByRole('button', { name: 'Odustani' }),
            bar.getByRole('button', { name: 'Okreni predmet lijevo' }),
            bar.getByRole('button', { name: 'Okreni predmet desno' }),
            confirmButton(page),
        ];
        for (const control of controls) {
            await expect(control).toBeEnabled();
            const box = await control.boundingBox();
            expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
            expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
        // Showing the item buys nothing.
        expect(requests).toEqual([]);

        await confirmButton(page).tap();

        await expect.poll(() => requests.length).toBe(1);
        expect(requests[0]).toMatchObject({
            method: 'POST',
            body: {
                blockName: 'Block_Stone',
                position: { x: 12, y: -8 },
            },
        });
        await expect(state).toHaveText('idle');
        await expect(page.locator('[data-pending-placement-hud]')).toHaveCount(
            0,
        );
        await expect(page.locator('[data-items-hud]')).toBeVisible();
        await expect(sheet).toBeHidden();
        // Facing 0: no rotate call follows the purchase.
        await page.waitForTimeout(300);
        expect(requests).toHaveLength(1);
    });

    test('the chosen rotation is saved with a rotate call after the purchase', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        const rotateLeft = page.getByRole('button', {
            name: 'Okreni predmet lijevo',
        });
        const rotateRight = page.getByRole('button', {
            name: 'Okreni predmet desno',
        });

        await rotateRight.tap();
        await expect(state).toHaveText('Block_Stone@12,-8:r-1');
        await rotateLeft.tap();
        await rotateLeft.tap();
        await expect(state).toHaveText('Block_Stone@12,-8:r1');
        await expect(confirmButton(page)).toHaveAttribute(
            'data-pending-placement-rotation',
            '1',
        );
        expect(requests).toEqual([]);

        await confirmButton(page).tap();

        await expect.poll(() => requests.length).toBe(2);
        expect(requests.map((request) => request.method)).toEqual([
            'POST',
            'PUT',
        ]);
        expect(requests[0].body).toMatchObject({
            blockName: 'Block_Stone',
            position: { x: 12, y: -8 },
        });
        expect(requests[0].body).not.toHaveProperty('rotation');
        expect(requests[1].url).toMatch(/\/blocks\/placed-block-1$/u);
        expect(requests[1].body).toEqual({ rotation: 1 });
        await expect(state).toHaveText('idle');
    });

    test('three turns right are saved as the one turn left they make', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        await tapStoneInSheet(page);
        const rotateRight = page.getByRole('button', {
            name: 'Okreni predmet desno',
        });
        await rotateRight.tap();
        await rotateRight.tap();
        await rotateRight.tap();
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'Block_Stone@12,-8:r-3',
        );

        await confirmButton(page).tap();

        await expect.poll(() => requests.length).toBe(2);
        expect(requests[1].body).toEqual({ rotation: 1 });
    });

    for (const delay of ['optimistic update', 'purchase response']) {
        test(`switching gardens during the ${delay} keeps both writes in the confirmed garden`, async ({
            mount,
            page,
        }) => {
            const purchase = Promise.withResolvers<number>();
            const waitForOptimisticUpdate = delay === 'optimistic update';
            const requests = await routeGardenBlockWrites(page, (request) =>
                request.method === 'POST' && !waitForOptimisticUpdate
                    ? purchase.promise
                    : 200,
            );
            await mount(<ItemsHudTapPlacementStory raceControls />);

            try {
                await tapStoneInSheet(page);
                await page
                    .getByRole('button', { name: 'Okreni predmet lijevo' })
                    .tap();
                if (waitForOptimisticUpdate) {
                    await page
                        .getByRole('button', {
                            name: 'Zadrži optimističko ažuriranje',
                        })
                        .click();
                }
                await confirmButton(page).tap();
                if (waitForOptimisticUpdate) {
                    expect(requests).toEqual([]);
                } else {
                    await expect.poll(() => requests.length).toBe(1);
                }

                await page.getByRole('button', { name: 'Drugi vrt' }).click();
                await expect(page.getByTestId('selected-garden')).toHaveText(
                    '2',
                );
                await expect(
                    page.getByTestId('pending-placement-state'),
                ).toHaveText('idle');
                if (waitForOptimisticUpdate) {
                    await page
                        .getByRole('button', {
                            name: 'Pusti optimističko ažuriranje',
                        })
                        .click();
                }
                purchase.resolve(200);

                await expect.poll(() => requests.length).toBe(2);
                expectStonePurchase(requests[0]);
                expectStoneRotation(requests[1]);
            } finally {
                purchase.resolve(200);
            }
        });
    }

    test('a rejected rotation offers a retry for the same purchased block in the original garden', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page, (_, count) =>
            count === 2 ? 409 : 200,
        );
        await mount(<ItemsHudTapPlacementStory raceControls />);
        await tapStoneInSheet(page);
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();
        await confirmButton(page).tap();

        const notice = page.getByRole('alert').filter({
            hasText: 'Predmet je kupljen, ali okretanje nije spremljeno.',
        });
        await expect(notice).toBeVisible();
        await page.getByRole('button', { name: 'Drugi vrt' }).click();
        await expect(page.getByTestId('selected-garden')).toHaveText('2');
        await notice.getByRole('button', { name: 'Pokušaj ponovno' }).tap();

        await expect(notice).toHaveCount(0);
        expect(requests).toHaveLength(3);
        expectStonePurchase(requests[0]);
        expectStoneRotation(requests[1]);
        expectStoneRotation(requests[2]);
    });

    test('a rejected purchase restores the preview and reports that nothing was charged', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page, (_, count) =>
            count === 1 ? 409 : 200,
        );
        await mount(<ItemsHudTapPlacementStory />);
        await tapStoneInSheet(page);
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();
        await confirmButton(page).tap();

        await expect(
            page
                .getByRole('alert')
                .filter({ hasText: 'Suncokreti nisu naplaćeni.' }),
        ).toBeVisible();
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'Block_Stone@12,-8:r1',
        );
        await expect(confirmButton(page)).toBeEnabled();
        expect(requests).toHaveLength(1);
        expectStonePurchase(requests[0]);

        await confirmButton(page).tap();
        await expect.poll(() => requests.length).toBe(3);
        expectStonePurchase(requests[1]);
        expectStoneRotation(requests[2]);
    });

    test('an unconfirmed purchase retries the exact same operation', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page, (_, count) =>
            count === 1 ? 503 : 200,
        );
        await mount(<ItemsHudTapPlacementStory />);
        await tapStoneInSheet(page);
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();
        await confirmButton(page).tap();

        const notice = page
            .getByRole('alert')
            .filter({ hasText: 'Kupnja nije potvrđena.' });
        await expect(notice).toBeVisible();
        await notice.getByRole('button', { name: 'Pokušaj ponovno' }).tap();

        await expect(notice).toHaveCount(0);
        await expect.poll(() => requests.length).toBe(3);
        expectStonePurchase(requests[0]);
        expect(requests[1]).toEqual(requests[0]);
        expectStoneRotation(requests[2]);
    });

    test('a pack layout clears the preview and a carried block refuses a new preview without closing the sheet', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory raceControls />);
        const state = page.getByTestId('pending-placement-state');
        const pack = page.getByRole('button', {
            name: 'Promijeni raspored paketa',
        });
        const pickup = page.getByRole('button', {
            name: 'Promijeni nošenje bloka',
        });
        await tapStoneInSheet(page);
        await pack.click();
        await expect(state).toHaveText('idle');
        await expect(confirmButton(page)).toHaveCount(0);
        expect(requests).toEqual([]);
        await pack.click();

        await page.getByRole('button', { name: 'Blokovi', exact: true }).tap();
        await page.getByRole('button', { name: 'Kamen', exact: true }).tap();
        const sheet = page.locator('[data-items-picker-layout="sheet"]');
        const stone = sheet.locator('[data-items-hud-entity="Block_Stone"]');
        await pickup.dispatchEvent('click');
        await stone.tap();
        await expect(state).toHaveText('idle');
        await expect(sheet).toBeVisible();
        await expect(page.locator('[data-items-hud]')).toHaveAttribute(
            'data-items-hud-drop-target',
            'true',
        );
        expect(requests).toEqual([]);

        await pickup.dispatchEvent('click');
        await stone.tap();
        await confirmButton(page).tap();
        await expect.poll(() => requests.length).toBe(1);
        expectStonePurchase(requests[0]);
    });

    test('a 3 × 2 lemonade stand cannot be confirmed when the rotated footprint is occupied', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(
            <ItemsHudTapPlacementStory occupiedCells={[{ x: 12, z: -6 }]} />,
        );
        const confirm = page.getByRole('button', { name: /Postavi.*10/u });
        await page
            .getByRole('button', { name: 'Dekoracija', exact: true })
            .tap();
        await page.getByRole('button', { name: 'Ljeto', exact: true }).tap();
        await page
            .locator(
                '[data-items-picker-layout="sheet"] [data-items-hud-entity="LemonadeStand"]',
            )
            .tap();
        await expect(confirm).toBeEnabled();
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'LemonadeStand@12,-8:r0',
        );
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();
        await expect(confirm).toBeDisabled();
        expect(requests).toEqual([]);
    });

    test('Odustani brings the sheet back and closing it places and charges nothing', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        const { sheet, stone } = await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        await expect(state).toHaveText('Block_Stone@12,-8:r0');
        await page.getByRole('button', { name: 'Okreni predmet lijevo' }).tap();

        await page.getByRole('button', { name: 'Odustani' }).tap();

        await expect(state).toHaveText('idle');
        await expect(page.locator('[data-pending-placement-hud]')).toHaveCount(
            0,
        );
        // The sheet comes back in the group the item was tapped in.
        await expect(sheet).toBeVisible();
        await expect(sheet).toHaveAttribute(
            'data-active-items-picker',
            'Kamen',
        );
        await expect(stone).toBeVisible();

        await sheet.getByRole('button', { name: 'Zatvori' }).tap();
        await expect(sheet).toBeHidden();
        await expect(state).toHaveText('idle');
        await page.waitForTimeout(300);
        expect(requests).toEqual([]);
    });

    test('Escape drops the waiting item and nothing is charged', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory />);

        const { sheet } = await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        await expect(state).toHaveText('Block_Stone@12,-8:r0');

        await page.keyboard.press('Escape');
        await expect(state).toHaveText('idle');
        await expect(sheet).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();
        await page.waitForTimeout(300);
        expect(requests).toEqual([]);
    });

    test('a blocked spot shows the blocked state and disables Postavi', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(
            <ItemsHudTapPlacementStory
                moveTarget={{ x: 12, z: -8 }}
                occupiedCells={[{ x: 12, z: -8 }]}
            />,
        );

        await tapStoneInSheet(page);
        const state = page.getByTestId('pending-placement-state');
        // The middle of the view is taken, so the item starts beside it.
        await expect(state).toHaveText(/^Block_Stone@/u);
        await expect(state).not.toHaveText('Block_Stone@12,-8:r0');
        await expect(confirmButton(page)).toBeEnabled();

        // A garden tap moves the item onto the tree.
        await page.getByTestId('pending-placement-move').tap();
        await expect(state).toHaveText('Block_Stone@12,-8:r0');

        const hint = page.locator('[data-pending-placement-hint]');
        await expect(hint).toHaveAttribute(
            'data-pending-placement-hint',
            'blocked',
        );
        await expect(hint).toHaveText(
            'Ovdje se ne može postaviti. Dodirni drugo mjesto.',
        );
        await expect(confirmButton(page)).toBeDisabled();
        await confirmButton(page).tap({ force: true });
        await expect(state).toHaveText('Block_Stone@12,-8:r0');
        await page.waitForTimeout(300);
        expect(requests).toEqual([]);
    });

    test('without a garden preview, as in the 2D overview, a tap opens the details', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudAlignmentStory />);

        const { stone } = await tapStoneInSheet(page);

        await expect(stone).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('[data-pending-placement-hud]')).toHaveCount(
            0,
        );
        expect(requests).toEqual([]);
    });

    test('an item the balance cannot cover opens its details instead', async ({
        mount,
        page,
    }) => {
        const requests = await routeGardenBlockWrites(page);
        await mount(<ItemsHudTapPlacementStory accountSunflowers={2} />);

        const { stone } = await tapStoneInSheet(page);

        await expect(stone).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'idle',
        );
        expect(requests).toEqual([]);
    });
});

test.describe('narrow screen with a mouse', () => {
    test.use({ viewport: MOBILE_VIEWPORT });

    test('a mouse click on a sheet item still opens its details', async ({
        mount,
        page,
    }) => {
        await mount(<ItemsHudTapPlacementStory />);

        await page
            .getByRole('button', { name: 'Blokovi', exact: true })
            .click();
        await page.getByRole('button', { name: 'Kamen', exact: true }).click();
        const stone = page.locator(
            '[data-items-picker-layout="sheet"] [data-items-hud-entity="Block_Stone"]',
        );
        await stone.click();

        await expect(stone).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'idle',
        );
    });

    test('Enter on a sheet item still opens its details', async ({
        mount,
        page,
    }) => {
        await mount(<ItemsHudTapPlacementStory />);

        await page
            .getByRole('button', { name: 'Blokovi', exact: true })
            .click();
        await page.getByRole('button', { name: 'Kamen', exact: true }).click();
        const stone = page.locator(
            '[data-items-picker-layout="sheet"] [data-items-hud-entity="Block_Stone"]',
        );
        await stone.focus();
        await page.keyboard.press('Enter');

        await expect(stone).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByTestId('pending-placement-state')).toHaveText(
            'idle',
        );
    });
});
