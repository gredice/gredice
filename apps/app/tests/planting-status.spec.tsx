import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { PlantingFormsHarness } from '../playwright/PlantingFormsHarness';
import { SelectedPlantingScheduleRowHarness } from '../playwright/SelectedPlantingScheduleRowHarness';

test.use({ timezoneId: 'Europe/Zagreb' });

const refund =
    'Kupac dobiva natrag plaćeni iznos: 1.200 🌻, najviše jednom po sadnji.';
const deduction = 'Farmeru se oduzima 50 % njegove cijene sijanja.';
const message = 'Kupac će dobiti obavijest.';
const permanent = 'To se ne može poništiti, ni ako kasnije promijeniš stanje.';
const tooEarly = [
    'Kupac ne dobiva povrat: od sijanja nije prošlo 15 punih dana.',
    'Farmeru se ništa ne oduzima.',
    message,
];

test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-09-20T12:00:00Z'));
});

async function savedActions(page: Page) {
    const saved = await page
        .locator('html')
        .getAttribute('data-planting-actions');
    return JSON.parse(saved ?? '[]');
}

async function pickFieldStatus(page: Page, name: string) {
    await page.getByRole('combobox', { name: 'Stanje' }).click();
    await page.getByRole('option', { name, exact: true }).click();
}

test('a field shows what „Nije proklijala” does on the chosen date before it is saved', async ({
    mount,
    page,
}) => {
    await mount(<PlantingFormsHarness />);
    await page.getByTitle('Promijeni stanje i datum biljke').click();
    const consequences = page.getByRole('listitem');
    await expect(consequences).toHaveCount(0);

    await pickFieldStatus(page, 'Nije proklijalo');
    await expect(consequences).toHaveText([
        refund,
        deduction,
        message,
        permanent,
    ]);

    const date = page.getByLabel('Datum', { exact: true });
    await date.fill('2026-09-15');
    await expect(consequences).toHaveText(tooEarly);
    await date.fill('2026-09-16');
    await expect(consequences).toHaveText([
        refund,
        deduction,
        message,
        permanent,
    ]);

    expect(await savedActions(page)).toEqual([]);
    await page.getByRole('button', { name: 'Spremi', exact: true }).click();
    await expect
        .poll(() => savedActions(page))
        .toMatchObject([
            [
                'raisedBedFieldUpdatePlant',
                {
                    status: 'notSprouted',
                    timestamp: '2026-09-16T10:00:00.000Z',
                },
            ],
        ]);
});

test('a field says that the customer is notified only when a message is sent', async ({
    mount,
    page,
}) => {
    const component = await mount(<PlantingFormsHarness status="planned" />);
    await page.getByTitle('Promijeni stanje i datum biljke').click();
    await expect(page.getByText(message)).toHaveCount(0);
    await pickFieldStatus(page, 'Sijano');
    await expect(page.getByText(message)).toBeVisible();
    await pickFieldStatus(page, 'Novo');
    await expect(page.getByText(message)).toHaveCount(0);

    await component.update(
        <PlantingFormsHarness status="planned" withoutEconomy="noCustomer" />,
    );
    await pickFieldStatus(page, 'Sijano');
    await expect(page.getByText(message)).toHaveCount(0);
});

test('a field in a play garden has no refund, deduction or message', async ({
    mount,
    page,
}) => {
    await mount(<PlantingFormsHarness withoutEconomy="playGarden" />);
    await page.getByTitle('Promijeni stanje i datum biljke').click();
    await pickFieldStatus(page, 'Nije proklijalo');
    await expect(page.getByRole('listitem')).toHaveText([
        'Vrt za igru: nema povrata, odbitka farmeru ni obavijesti.',
    ]);
});

test('the schedule asks before „Nije proklijala” and keeps the old status when cancelled', async ({
    mount,
    page,
}) => {
    await mount(
        <SelectedPlantingScheduleRowHarness
            item={{
                purchase: { currency: 'sunflower', sunflowerAmount: 1200 },
                statusChanges: [{ status: 'sowed' }],
            }}
        />,
    );
    const status = page.getByRole('combobox');
    const dialog = page.getByRole('alertdialog', {
        name: 'Promijeniti stanje biljke „Rajčica” u „Nije proklijala”?',
    });

    await status.click();
    await page.getByRole('option', { name: 'Nije proklijala' }).click();
    await expect(dialog.getByRole('listitem')).toHaveText([
        refund,
        deduction,
        message,
        permanent,
    ]);
    await expect(dialog).toHaveAccessibleDescription(
        [refund, deduction, message, permanent].join(' '),
    );
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toBeHidden();
    await expect(status).toHaveText('Posijana');
    expect(await savedActions(page)).toEqual([]);

    await status.click();
    await page.getByRole('option', { name: 'Nije proklijala' }).click();
    await dialog.getByRole('button', { name: 'Promijeni stanje' }).click();
    await expect
        .poll(async () =>
            (await savedActions(page)).map((saved: unknown[]) =>
                saved.slice(0, 3),
            ),
        )
        .toEqual([
            [
                'updateSelectedPlantingLifecycleStatusAction',
                expect.objectContaining({ plantingId: 20 }),
                'notSprouted',
            ],
        ]);
});

test('the schedule makes no promise when it does not know the history or the amount', async ({
    mount,
    page,
}) => {
    await mount(<SelectedPlantingScheduleRowHarness />);
    await page.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Nije proklijala' }).click();
    await expect(
        page.getByRole('alertdialog').getByRole('listitem'),
    ).toHaveText([
        'Ako biljka prije nije proklijala i povrat još nije obrađen, kupac dobiva natrag plaćeni iznos u suncokretima (ako je zapisan).',
        'Ako biljka prije nije proklijala i odbitak još nije obrađen, farmeru se oduzima 50 % njegove cijene sijanja.',
        message,
        permanent,
    ]);
});

test('the schedule saves other statuses at once and shows a failure in the row', async ({
    mount,
    page,
}) => {
    await mount(<SelectedPlantingScheduleRowHarness />);
    await page.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Proklijala', exact: true }).click();
    await expect.poll(async () => (await savedActions(page)).length).toBe(1);
    expect((await savedActions(page))[0][2]).toBe('sprouted');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    await page.evaluate(() => {
        document.documentElement.dataset.plantingActionError = 'Sukob verzija';
    });
    await page.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Nije proklijala' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Promijeni stanje' })
        .click();
    await expect(page.getByRole('alert')).toHaveText(
        'Stanje biljke nije spremljeno. Osvježi stranicu i pokušaj ponovno.',
    );
});

test('both „Otkaži sijanje” dialogs say what is refunded and who is told', async ({
    mount,
    page,
}) => {
    const component = await mount(<PlantingFormsHarness />);
    await page.getByRole('button', { name: 'Otkaži' }).click();
    await expect(
        page.getByText(
            'Kupac dobiva natrag plaćeni iznos u suncokretima, i kad je platio eurima. Vraća se najviše jednom po sadnji. Za biljku iz zalihe nema povrata. Kupac će dobiti obavijest s razlogom otkazivanja. To se ne može poništiti.',
            { exact: true },
        ),
    ).toBeVisible();
    await component.unmount();

    await mount(
        <SelectedPlantingScheduleRowHarness
            item={{ completion: null, status: 'planned' }}
        />,
    );
    await page.getByRole('button', { name: /^Više/ }).click();
    await page.getByRole('button', { name: 'Otkaži' }).click();
    await expect(
        page.getByText(
            'Otkazuje se jedno sijanje koje obuhvaća sva navedena polja. Kupac dobiva natrag plaćeni iznos u suncokretima, i kad je platio eurima. Za biljku iz zalihe nema povrata. Kupac neće dobiti obavijest. To se ne može poništiti.',
            { exact: true },
        ),
    ).toBeVisible();
});

test('verifying a sowing says that the customer is notified', async ({
    mount,
    page,
}) => {
    const component = await mount(<PlantingFormsHarness />);
    await page.getByRole('button', { name: 'Potvrdi' }).click();
    await expect(page.getByRole('dialog').getByText(message)).toBeVisible();
    await component.unmount();

    await mount(
        <SelectedPlantingScheduleRowHarness
            item={{ status: 'pendingVerification' }}
        />,
    );
    await page.getByRole('button', { name: 'Potvrdi' }).click();
    await expect(page.getByRole('dialog').getByText(message)).toBeVisible();
});

test('a sprouting date says that the customer is notified only for a new sprout', async ({
    mount,
    page,
}) => {
    const component = await mount(<PlantingFormsHarness />);
    await page
        .getByRole('button', { name: 'Promijeni datum klijanja' })
        .click();
    await expect(page.getByText(message)).toBeVisible();
    await component.update(<PlantingFormsHarness notifiesCustomer={false} />);
    await expect(page.getByText(message)).toHaveCount(0);
});
