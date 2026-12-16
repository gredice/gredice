import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page, Route } from '@playwright/test';
import { WoodenSignModalStory } from './WoodenSignModalStory';

const woodenSignTestGardenId = 42;
const woodenSignTestBlockId = 'wooden-sign-1';
const woodenSignInitialMessage = 'DOBRO\nDOŠLI!!';
const woodenSignMaximumMessage = 'ABCDEFGHIJKL\nMNOPQRSTUVWX';

const updatePath = `/api/gredice/api/gardens/${woodenSignTestGardenId.toString()}/blocks/${woodenSignTestBlockId}`;

function gardenApiResponse(message: string) {
    return {
        id: woodenSignTestGardenId,
        name: 'Vrt s natpisom',
        isSandbox: false,
        isPublic: false,
        backgroundPalette: 'default',
        farmId: null,
        homeCamera: null,
        latitude: 45.739,
        longitude: 16.572,
        previewImage: null,
        previewSourceRevision: null,
        raisedBeds: [],
        stacks: {
            0: {
                0: [
                    {
                        id: woodenSignTestBlockId,
                        message,
                        name: 'WoodenSign',
                        rotation: 0,
                    },
                ],
            },
        },
    };
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
    await route.fulfill({
        body: JSON.stringify(body),
        contentType: 'application/json',
        status,
    });
}

async function mockWoodenSignRequests(
    page: Page,
    {
        responseBody = null,
        responseMessage = woodenSignInitialMessage,
        responseReady,
        responseStatus = 200,
    }: {
        responseBody?: unknown;
        responseMessage?: string;
        responseReady?: Promise<void>;
        responseStatus?: number;
    } = {},
) {
    const updatePayloads: unknown[] = [];

    await page.route('**/api/gredice/api/gardens/**', async (route) => {
        const request = route.request();
        const { pathname } = new URL(request.url());

        if (request.method() === 'PUT' && pathname === updatePath) {
            updatePayloads.push(request.postDataJSON());
            await responseReady;
            await fulfillJson(route, responseBody, responseStatus);
            return;
        }

        if (
            request.method() === 'GET' &&
            pathname ===
                `/api/gredice/api/gardens/${woodenSignTestGardenId.toString()}`
        ) {
            await fulfillJson(route, gardenApiResponse(responseMessage));
            return;
        }

        throw new Error(
            `Unexpected wooden sign request: ${request.method()} ${pathname}`,
        );
    });

    return updatePayloads;
}

const themes = ['light', 'dark'] as const;

/** The editor once its opening motion is over. */
async function openedSign(page: Page) {
    const dialog = page.getByRole('dialog', { name: 'Uredi drveni natpis' });
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toHaveAttribute('data-starting-style');
    return {
        cancel: dialog.getByRole('button', { name: 'Odustani' }),
        dialog,
        editor: dialog.getByLabel('Tekst na drvenom natpisu'),
        save: dialog.getByRole('button', { name: 'Spremi natpis' }),
    };
}

async function boxOf(locator: Locator) {
    const box = await locator.boundingBox();
    if (!box) throw new Error('The element has no box.');
    return {
        ...box,
        bottom: box.y + box.height,
        right: box.x + box.width,
    };
}

for (const theme of themes) {
    test(`shows only the sign with two round buttons in the ${theme} theme`, async ({
        mount,
        page,
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        if (theme === 'dark') {
            await page.evaluate(() =>
                document.documentElement.classList.add('dark'),
            );
        }
        await mount(<WoodenSignModalStory />);
        const { cancel, dialog, editor, save } = await openedSign(page);

        // No card around the sign: no rim, background, shadow or header.
        await expect(dialog).toHaveCSS('border-top-width', '0px');
        await expect(dialog).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(dialog).toHaveCSS(
            'box-shadow',
            /^(none|(rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(, )?)+)$/,
        );
        await expect(dialog.locator('h2:not(.sr-only)')).toHaveCount(0);
        await expect(dialog.getByRole('button')).toHaveCount(2);
        await expect(dialog).toHaveAccessibleDescription(
            'Upiši tekst koji će se prikazati na drvenom natpisu u vrtu.',
        );

        await expect(editor).toHaveValue(woodenSignInitialMessage);
        await expect(editor).not.toHaveAttribute('aria-describedby');
        await expect(editor).toBeFocused();

        for (const button of [cancel, save]) {
            await expect(button.locator('img')).toHaveJSProperty(
                'complete',
                true,
            );
            const { height, width } = await boxOf(button);
            expect(height).toBeGreaterThanOrEqual(44);
            expect(width).toBeCloseTo(height, 0);
        }
        await expect(save.locator('[data-game-medallion]')).toHaveAttribute(
            'data-tone',
            'grass',
        );
    });
}

const keyboardLayouts = [
    { height: 568, keyboard: 253, name: 'small phone', width: 320 },
    { height: 640, keyboard: 300, name: '360 px phone', width: 360 },
    { height: 844, keyboard: 336, name: 'phone', width: 390 },
    { height: 390, keyboard: 209, name: 'phone on its side', width: 844 },
] as const;

for (const { height, keyboard, name, width } of keyboardLayouts) {
    test(`the sign and its buttons stay clear of the keyboard on a ${name}`, async ({
        mount,
        page,
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ height, width });
        await mount(<WoodenSignModalStory />);
        const { cancel, dialog, editor, save } = await openedSign(page);

        // The keyboard waits until the player taps the sign.
        await expect(dialog).toBeFocused();

        const boxes = await Promise.all([editor, cancel, save].map(boxOf));
        for (const box of boxes) {
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.right).toBeLessThanOrEqual(width);
            expect(box.bottom).toBeLessThanOrEqual(height - keyboard);
        }
        const overflow = await dialog.evaluate((element) => ({
            x: element.scrollWidth - element.clientWidth,
            y: element.scrollHeight - element.clientHeight,
        }));
        expect(overflow).toEqual({ x: 0, y: 0 });
    });
}

for (const dismissal of ['Escape', 'outside press'] as const) {
    test(`${dismissal} cancels the edit and returns focus`, async ({
        mount,
        page,
    }) => {
        const updatePayloads = await mockWoodenSignRequests(page);
        await mount(<WoodenSignModalStory open={false} />);
        const opener = page.getByRole('button', { name: 'Otvori natpis' });
        await opener.click();
        const { dialog, editor } = await openedSign(page);
        await editor.fill('NE SPREMAJ');

        if (dismissal === 'Escape') {
            await page.keyboard.press('Escape');
        } else {
            await page.mouse.click(8, 8);
        }

        await expect(dialog).toHaveCount(0);
        await expect(opener).toBeFocused();
        expect(updatePayloads).toEqual([]);
    });
}

test('saves from the keyboard and keeps focus inside the sign', async ({
    mount,
    page,
}) => {
    let releaseResponse: () => void = () => undefined;
    const responseReady = new Promise<void>((resolve) => {
        releaseResponse = resolve;
    });
    const updatePayloads = await mockWoodenSignRequests(page, {
        responseMessage: 'VRT',
        responseReady,
    });
    await mount(<WoodenSignModalStory />);
    const { cancel, dialog, editor, save } = await openedSign(page);
    await editor.fill('VRT');

    await page.keyboard.press('Tab');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(save).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await expect(save).toBeFocused();
    await expect(dialog.getByRole('status')).toHaveText('Spremanje natpisa…');
    await expect(cancel).toBeDisabled();
    await expect(editor).toHaveAttribute('readonly', '');

    // A second press while saving sends nothing more.
    await page.keyboard.press('Enter');
    releaseResponse();
    await expect(dialog).toHaveCount(0);
    expect(updatePayloads).toEqual([{ message: 'VRT' }]);
});

test('shows an empty sign that can be cancelled while the garden loads', async ({
    mount,
    page,
}) => {
    await page.route('**/api/gredice/api/gardens/**', () => undefined);
    await mount(<WoodenSignModalStory gardenLoaded={false} />);
    const { cancel, dialog, editor, save } = await openedSign(page);

    await expect(editor).toHaveCount(0);
    await expect(save).toBeDisabled();
    await expect(
        dialog.getByRole('status').filter({ hasText: 'Učitavanje natpisa…' }),
    ).toHaveCount(1);
    await cancel.click();
    await expect(dialog).toHaveCount(0);
});

test('automatically wraps continuous typing onto the second row in order', async ({
    mount,
    page,
}) => {
    await mount(<WoodenSignModalStory />);

    const dialog = page.getByRole('dialog', {
        name: 'Uredi drveni natpis',
    });
    const editor = dialog.getByLabel('Tekst na drvenom natpisu');

    await editor.fill('');
    await editor.pressSequentially('ABCDEFGHIJKLMNOPQRSTUVWX');

    await expect(editor).toHaveValue('ABCDEFGHIJKL\nMNOPQRSTUVWX');
});

test('wraps pasted Unicode text and caps the message at two twelve-character rows', async ({
    mount,
    page,
}) => {
    await mount(<WoodenSignModalStory />);

    const dialog = page.getByRole('dialog', {
        name: 'Uredi drveni natpis',
    });
    const editor = dialog.getByLabel('Tekst na drvenom natpisu');

    await editor.fill(`12345678901👩‍🌾ABCDEFGHIJKLZ`);

    await expect(editor).toHaveValue(`12345678901👩‍🌾\nABCDEFGHIJKL`);
});

test('optimistically updates the sign, sends the exact payload, and closes after success', async ({
    mount,
    page,
}) => {
    let releaseResponse: () => void = () => undefined;
    const responseReady = new Promise<void>((resolve) => {
        releaseResponse = resolve;
    });
    const updatePayloads = await mockWoodenSignRequests(page, {
        responseMessage: woodenSignMaximumMessage,
        responseReady,
    });
    await mount(<WoodenSignModalStory />);

    const dialog = page.getByRole('dialog', {
        name: 'Uredi drveni natpis',
    });
    await dialog
        .getByLabel('Tekst na drvenom natpisu')
        .fill(woodenSignMaximumMessage);
    await dialog.getByRole('button', { name: 'Spremi natpis' }).click();

    await expect
        .poll(() => updatePayloads)
        .toEqual([{ message: woodenSignMaximumMessage }]);
    await expect(page.getByTestId('current-sign-message')).toHaveText(
        woodenSignMaximumMessage,
    );

    releaseResponse();

    await expect(dialog).toHaveCount(0);
});

test('keeps the editor open and shows a Croatian error when saving fails', async ({
    mount,
    page,
}) => {
    const updatePayloads = await mockWoodenSignRequests(page, {
        responseBody: {},
        responseStatus: 500,
    });
    await mount(<WoodenSignModalStory />);

    const dialog = page.getByRole('dialog', {
        name: 'Uredi drveni natpis',
    });
    await dialog.getByLabel('Tekst na drvenom natpisu').fill('NEUSPJEH');
    await dialog.getByRole('button', { name: 'Spremi natpis' }).click();

    await expect.poll(() => updatePayloads).toEqual([{ message: 'NEUSPJEH' }]);
    await expect(dialog).toBeVisible();
    await expect(
        dialog.getByRole('alert').filter({
            hasText: 'Natpis se trenutno ne može spremiti. Pokušaj ponovno.',
        }),
    ).toBeVisible();
    await expect(page.getByTestId('current-sign-message')).toHaveText(
        woodenSignInitialMessage,
    );
});

test('cancel closes the editor without sending an update', async ({
    mount,
    page,
}) => {
    const updatePayloads = await mockWoodenSignRequests(page);
    await mount(<WoodenSignModalStory />);

    const dialog = page.getByRole('dialog', {
        name: 'Uredi drveni natpis',
    });
    await dialog.getByLabel('Tekst na drvenom natpisu').fill('NE SPREMAJ');
    await dialog.getByRole('button', { name: 'Odustani' }).click();

    await expect(dialog).toHaveCount(0);
    expect(updatePayloads).toEqual([]);
});

test('saving a blank inscription clears the persisted message', async ({
    mount,
    page,
}) => {
    const updatePayloads = await mockWoodenSignRequests(page, {
        responseMessage: '',
    });
    await mount(<WoodenSignModalStory />);

    const dialog = page.getByRole('dialog', {
        name: 'Uredi drveni natpis',
    });
    await dialog.getByLabel('Tekst na drvenom natpisu').fill('');
    await dialog.getByRole('button', { name: 'Spremi natpis' }).click();

    await expect.poll(() => updatePayloads).toEqual([{ message: null }]);
    await expect(dialog).toHaveCount(0);
});
