import { expect, test } from '@playwright/experimental-ct-react';
import type { Page, Request } from '@playwright/test';
import {
    ItemsHudAlignmentStory,
    ItemsHudTapPlacementStory,
} from './ItemsHudStory';

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const placeRoute = /\/api(?:\/gredice)?\/gardens\/1\/blocks$/u;
const rotateRoute = /\/api(?:\/gredice)?\/gardens\/1\/blocks\/[^/]+$/u;

type RecordedRequest = { method: string; url: string; body: unknown };

/** Answers the purchase and rotate calls and records every one of them. */
async function routeGardenBlockWrites(page: Page) {
    const requests: RecordedRequest[] = [];
    const record = (request: Request) =>
        requests.push({
            method: request.method(),
            url: request.url(),
            body: request.postDataJSON(),
        });

    await page.route(placeRoute, async (route) => {
        record(route.request());
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ id: 'placed-block-1', variant: null }),
        });
    });
    await page.route(rotateRoute, async (route) => {
        record(route.request());
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({}),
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
