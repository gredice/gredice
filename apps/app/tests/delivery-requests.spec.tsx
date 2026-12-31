import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { DeliveryGroupReviewProvider } from '../app/admin/delivery/requests/DeliveryGroupReviewProvider';
import { DeliveryRequestGroupStatusAction } from '../app/admin/delivery/requests/DeliveryRequestGroupStatusAction';
import { DeliveryRequestActionsHarness } from '../playwright/DeliveryRequestActionsHarness';

test.use({ timezoneId: 'Europe/Zagreb' });

const customerNotice = 'Kupac će dobiti obavijest.';

const calls = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.deliveryCalls ?? '[]'),
    );
const slotMenu = (page: Page) =>
    page.getByRole('button', { name: 'Promijeni termin dostave' });
const statusMenu = (page: Page) =>
    page.getByRole('button', { name: 'Promijeni status zahtjeva' });

async function setMock(page: Page, values: Record<string, string>) {
    await page.evaluate((entries) => {
        Object.assign(document.documentElement.dataset, entries);
    }, values);
}

async function finishSaving(page: Page) {
    await page.evaluate(() => {
        window.dispatchEvent(new Event('delivery-saved'));
    });
}

async function pickOtherSlot(page: Page) {
    await slotMenu(page).click();
    await page
        .getByRole('menuitem', { name: '06. 07. 2099. 10:00 - 12:00' })
        .click();
}

test('another slot is saved once, and only after both times and the message are shown', async ({
    mount,
    page,
}) => {
    await mount(<DeliveryRequestActionsHarness state="confirmed" />);
    await setMock(page, { deliveryWaits: 'yes' });
    const dialog = page.getByRole('alertdialog', {
        name: 'Promijeniti termin za „Ana Primjer”?',
    });

    await pickOtherSlot(page);
    await expect(dialog).toContainText(
        'Stari termin: 05. 01. 2099. 10:00 - 12:00',
    );
    await expect(dialog).toContainText(
        'Novi termin: 06. 07. 2099. 10:00 - 12:00',
    );
    await expect(dialog).toContainText(customerNotice);
    expect(await calls(page)).toEqual([]);

    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await calls(page)).toEqual([]);

    await pickOtherSlot(page);
    await dialog.getByRole('button', { name: 'Promijeni termin' }).dblclick();
    await expect(dialog).toHaveCount(0);
    await expect(slotMenu(page)).toBeDisabled();
    await expect(page.getByLabel('Spremanje…')).toBeVisible();
    expect(await calls(page)).toEqual([
        ['changeSlot', { requestId: 'request-1', slotId: '2' }],
    ]);

    await finishSaving(page);
    await expect(slotMenu(page)).toBeEnabled();
    await expect(page.getByLabel('Osvježavanja')).toHaveText('1');
    expect(await calls(page)).toHaveLength(1);
});

test('the slot it already has asks and changes nothing', async ({
    mount,
    page,
}) => {
    await mount(<DeliveryRequestActionsHarness state="confirmed" />);

    await slotMenu(page).click();
    const current = page.getByRole('menuitem', {
        name: '05. 01. 2099. 10:00 - 12:00',
    });
    await expect(current).toBeDisabled();
    await current.click({ force: true });

    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect(await calls(page)).toEqual([]);
});

for (const state of ['cancelled', 'fulfilled']) {
    test(`a ${state} request shows its time as plain text`, async ({
        mount,
        page,
    }) => {
        await mount(<DeliveryRequestActionsHarness state={state} />);

        await expect(
            page.getByText('05. 01. 2099. 10:00 - 12:00'),
        ).toBeVisible();
        await expect(slotMenu(page)).toHaveCount(0);
    });
}

test('a refused or lost change says why on the page', async ({
    mount,
    page,
}) => {
    const nativeDialogs: string[] = [];
    page.on('dialog', async (nativeDialog) => {
        nativeDialogs.push(nativeDialog.message());
        await nativeDialog.dismiss();
    });
    await mount(<DeliveryRequestActionsHarness state="confirmed" />);
    const refused =
        'Zahtjev je otkazan pa se termin ne može promijeniti. Osvježi stranicu.';
    await setMock(page, {
        deliveryResult: JSON.stringify({ success: false, message: refused }),
    });

    await pickOtherSlot(page);
    await page.getByRole('button', { name: 'Promijeni termin' }).click();
    await expect(page.getByRole('alert')).toHaveText(refused);

    await setMock(page, { deliveryBreaks: 'yes' });
    await pickOtherSlot(page);
    await page.getByRole('button', { name: 'Promijeni termin' }).click();
    await expect(page.getByRole('alert')).toHaveText(
        'Promjena nije potvrđena. Osvježi stranicu i provjeri zahtjev.',
    );
    await expect(page.getByLabel('Osvježavanja')).toHaveText('0');
    expect(nativeDialogs).toEqual([]);
});

test('restoring a cancelled delivery first says what the customer will read', async ({
    mount,
    page,
}) => {
    await mount(<DeliveryRequestActionsHarness state="cancelled" />);
    const dialog = page.getByRole('alertdialog', {
        name: 'Vratiti zahtjev za „Ana Primjer” u potvrđeno?',
    });
    const restore = page.getByRole('menuitem', { name: 'Vrati u potvrđeno' });

    await statusMenu(page).click();
    await restore.click();
    await expect(dialog).toContainText(
        'Kupac sada vidi da je dostava otkazana. Kupac će dobiti obavijest da je ponovno potvrđena za 05. 01. 2099. 10:00 - 12:00.',
    );
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await calls(page)).toEqual([]);

    await statusMenu(page).click();
    await restore.click();
    await dialog.getByRole('button', { name: 'Vrati u potvrđeno' }).dblclick();
    await expect(page.getByLabel('Osvježavanja')).toHaveText('1');
    expect(await calls(page)).toEqual([
        ['restore', { requestId: 'request-1' }],
    ]);
});

test('restoring says when the slot has already passed', async ({
    mount,
    page,
}) => {
    await mount(
        <DeliveryRequestActionsHarness state="cancelled" hasPassedSlot />,
    );

    await statusMenu(page).click();
    await page.getByRole('menuitem', { name: 'Vrati u potvrđeno' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText(
        'Kupac će dobiti obavijest da je ponovno potvrđena i da ćemo novi termin javiti naknadno.',
    );
    await expect(dialog).toContainText(
        'Termin 06. 01. 2020. 10:00 - 12:00 je već prošao. Nakon vraćanja odaberi novi termin.',
    );
});

test('restoring a pickup does not speak of a delivery', async ({
    mount,
    page,
}) => {
    await mount(
        <DeliveryRequestActionsHarness state="cancelled" mode="pickup" />,
    );

    await statusMenu(page).click();
    await page.getByRole('menuitem', { name: 'Vrati u potvrđeno' }).click();
    await expect(page.getByRole('alertdialog')).toContainText(
        'Kupac sada vidi da je preuzimanje otkazano. Kupac će dobiti obavijest da je ponovno potvrđeno za 05. 01. 2099. 10:00 - 12:00.',
    );
});

test('a message that was not sent stays visible when the request leaves the list', async ({
    mount,
    page,
}) => {
    await mount(
        <DeliveryRequestActionsHarness state="cancelled" leavesListOnRefresh />,
    );
    const message =
        'Zahtjev je vraćen u potvrđeno, ali obavijest kupcu nije poslana. Javi se kupcu.';
    await setMock(page, {
        deliveryResult: JSON.stringify({
            success: true,
            notificationFailed: true,
            message,
        }),
    });

    await statusMenu(page).click();
    await page.getByRole('menuitem', { name: 'Vrati u potvrđeno' }).click();
    await page.getByRole('button', { name: 'Vrati u potvrđeno' }).click();

    await expect(page.getByLabel('Osvježavanja')).toHaveText('1');
    await expect(statusMenu(page)).toHaveCount(0);
    const notice = page.getByRole('dialog', { name: 'Obavijest nije poslana' });
    await expect(notice).toContainText(message);
    await notice.getByRole('button', { name: 'Zatvori' }).click();
    await expect(notice).toHaveCount(0);
});

test('"Spreman" says that the customer is told, the other steps do not', async ({
    mount,
    page,
}) => {
    for (const { state, mode, next, notifies } of [
        { state: 'pending', mode: 'delivery', next: 'Potvrdi' },
        { state: 'confirmed', mode: 'delivery', next: 'U pripremi' },
        {
            state: 'preparing',
            mode: 'delivery',
            next: 'Spreman',
            notifies: true,
        },
        { state: 'preparing', mode: 'pickup', next: 'Spreman' },
        { state: 'ready', mode: 'delivery', next: 'Ispunjen' },
    ] as const) {
        const component = await mount(
            <DeliveryRequestActionsHarness state={state} mode={mode} />,
        );
        await statusMenu(page).click();
        await expect(page.getByRole('menuitem')).toHaveText(
            notifies ? `${next}${customerNotice}` : next,
        );
        await component.unmount();
    }
});

test('cancelling promises a message only when one is sent', async ({
    mount,
    page,
}) => {
    for (const { mode, notice } of [
        { mode: 'delivery', notice: 'kupac će dobiti obavijest' },
        { mode: 'pickup', notice: 'Kupac neće dobiti obavijest' },
    ] as const) {
        const component = await mount(
            <DeliveryRequestActionsHarness state="confirmed" mode={mode} />,
        );
        await page.getByRole('button', { name: 'Otkaži zahtjev' }).click();
        await expect(page.getByRole('dialog')).toContainText(notice);
        await component.unmount();
    }
});

test('a cancellation the customer does not know about says so', async ({
    mount,
    page,
}) => {
    await mount(
        <DeliveryRequestActionsHarness state="confirmed" leavesListOnRefresh />,
    );
    const message =
        'Zahtjev je otkazan, ali obavijest kupcu nije poslana. Javi se kupcu.';
    await setMock(page, {
        deliveryResult: JSON.stringify({
            success: true,
            notificationFailed: true,
            message,
        }),
    });

    await page.getByRole('button', { name: 'Otkaži zahtjev' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').fill('Kiša');
    await dialog.getByRole('button', { name: 'Otkaži zahtjev' }).click();

    await expect(page.getByLabel('Osvježavanja')).toHaveText('1');
    await expect(statusMenu(page)).toHaveCount(0);
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toContainText(message);
    await dialog.getByRole('button', { name: 'Zatvori' }).click();
    await expect(dialog).toHaveCount(0);
});

test('the group review says when customers are told', async ({
    mount,
    page,
}) => {
    const slot = {
        id: 1,
        startAt: '2099-01-05T09:00:00.000Z',
        endAt: '2099-01-05T11:00:00.000Z',
    };

    for (const { states, notices } of [
        { states: ['confirmed', 'preparing'], notices: 1 },
        { states: ['confirmed', 'ready'], notices: 0 },
    ]) {
        const component = await mount(
            <DeliveryGroupReviewProvider>
                <DeliveryRequestGroupStatusAction
                    title="Ana Primjer"
                    requests={states.map((state, index) => ({
                        id: `request-${index}`,
                        operationId: index,
                        mode: 'delivery',
                        state,
                        slot,
                    }))}
                />
            </DeliveryGroupReviewProvider>,
        );
        await page.getByRole('button', { name: 'Pregled promjena' }).click();
        const review = page.getByRole('dialog');
        await expect(review).toContainText('Za promjenu · 2 od 2');
        await expect(review.getByText(customerNotice)).toHaveCount(notices);
        await component.unmount();
    }
});
