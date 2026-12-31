import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { BulkGenerateForm } from '../app/admin/delivery/slots/BulkGenerateForm';
import { CreateTimeSlotForm } from '../app/admin/delivery/slots/CreateTimeSlotForm';
import { EditTimeSlotCloseAtModal } from '../app/admin/delivery/slots/EditTimeSlotCloseAtModal';

test.use({ timezoneId: 'Europe/Zagreb' });

const locations = [{ id: 4, name: 'Vrt Jug' }];

const calls = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.deliveryCalls ?? '[]'),
    );

async function chooseLocationAndType(page: Page) {
    await page.getByRole('combobox').first().click();
    await page.getByRole('option', { name: 'Vrt Jug' }).click();
    await page.getByRole('combobox').last().click();
    await page.getByRole('option', { name: 'Dostava' }).click();
}

/** Clicks twice on a slow connection and waits for the save to end. */
async function saveWithDoubleClick(
    page: Page,
    label: string,
    pendingLabel: string,
) {
    await page.evaluate(() => {
        document.documentElement.dataset.deliveryWaits = 'yes';
    });
    await page.getByRole('button', { name: label }).dblclick();

    const saving = page.getByRole('button', { name: pendingLabel });
    await expect(saving).toBeDisabled();
    await expect(saving.locator('svg')).toBeVisible();
    await expect.poll(() => calls(page)).toHaveLength(1);
    await saving.click({ force: true });
    await expect(saving).toBeDisabled();

    await page.evaluate(() => {
        window.dispatchEvent(new Event('delivery-saved'));
    });
    await expect(page.getByRole('button', { name: label })).toBeEnabled();
    await expect(page.getByText('Spremljeno')).toBeVisible();
    return calls(page);
}

test('a double click creates one slot and shows progress', async ({
    mount,
    page,
}) => {
    await mount(<CreateTimeSlotForm locations={locations} />);
    await chooseLocationAndType(page);
    await page.getByLabel('Datum').fill('2099-01-05');

    expect(
        await saveWithDoubleClick(page, 'Kreiraj slot', 'Kreiranje…'),
    ).toEqual([
        [
            'createSlot',
            {
                timeZone: 'Europe/Zagreb',
                locationId: '4',
                type: 'delivery',
                startDate: '2099-01-05',
                startTime: '08:00',
                closesAt: '',
            },
        ],
    ]);
});

test('a double click generates the slots once and shows progress', async ({
    mount,
    page,
}) => {
    await mount(<BulkGenerateForm locations={locations} />);
    await chooseLocationAndType(page);

    expect(
        await saveWithDoubleClick(page, 'Generiraj slotove', 'Generiranje…'),
    ).toEqual([
        [
            'generateSlots',
            expect.objectContaining({ locationId: '4', type: 'delivery' }),
        ],
    ]);
});

test('the closing time shows on the local clock and is saved once', async ({
    mount,
    page,
}) => {
    await mount(
        <EditTimeSlotCloseAtModal
            slot={{
                id: 9,
                locationId: 4,
                type: 'delivery',
                startAt: new Date('2099-01-05T09:00:00.000Z'),
                endAt: new Date('2099-01-05T11:00:00.000Z'),
                closesAt: new Date('2099-01-04T17:30:00.000Z'),
                status: 'scheduled',
                createdAt: new Date('2098-12-01T09:00:00.000Z'),
                updatedAt: new Date('2098-12-01T09:00:00.000Z'),
            }}
        />,
    );
    await page.getByRole('button', { name: 'Uredi zatvaranje' }).click();
    await expect(page.getByLabel('Zatvara se')).toHaveValue('2099-01-04T18:30');

    expect(await saveWithDoubleClick(page, 'Spremi', 'Spremanje…')).toEqual([
        [
            'closeAt',
            {
                slotId: '9',
                timeZone: 'Europe/Zagreb',
                closesAt: '2099-01-04T18:30',
            },
        ],
    ]);
});
