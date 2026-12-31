import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { DirectoryPagesHarness } from '../playwright/DirectoryPagesHarness';
import { InventoryPagesHarness } from '../playwright/InventoryPagesHarness';

const unset = '- Nije odabrano -';

const calls = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.stockCalls ?? '[]'),
    );
const formWith = (page: Page, button: string) =>
    page
        .locator('form')
        .filter({ has: page.getByRole('button', { name: button }) });

async function choose(page: Page, label: string, option: string) {
    await page.getByRole('combobox', { name: label, exact: true }).click();
    await page.getByRole('option', { name: option }).click();
}

test('changing only the note of a used up item sends the rest as it was', async ({
    mount,
    page,
}) => {
    await mount(<InventoryPagesHarness page="editItem" itemId="12" />);

    for (const label of ['Status', 'Ekološko']) {
        await expect(
            page.getByRole('combobox', { name: label, exact: true }),
        ).toHaveText(unset);
    }
    await page.getByLabel('Bilješke (opcionalno)').fill('Nova bilješka');
    await page.getByRole('button', { name: 'Spremi promjene' }).click();

    await expect
        .poll(() => calls(page))
        .toEqual([
            [
                'updateItem',
                12,
                {
                    entityId: 'none',
                    trackingType: 'pieces',
                    quantity: '0',
                    notes: 'Nova bilješka',
                    lowCountThreshold: '',
                    field_status: '',
                    field_organic: '',
                    field_weight: '',
                },
            ],
        ]);
});

test('an item keeps its serial number in a list that counts pieces', async ({
    mount,
    page,
}) => {
    await mount(<InventoryPagesHarness page="editItem" itemId="15" />);

    await expect(
        page.getByRole('combobox', { name: 'Način praćenja' }),
    ).toHaveText('Serijski broj');
    await page.getByLabel('Bilješke (opcionalno)').fill('Nova bilješka');
    await page.getByRole('button', { name: 'Spremi promjene' }).click();

    await expect
        .poll(() => calls(page))
        .toEqual([
            [
                'updateItem',
                15,
                expect.objectContaining({
                    trackingType: 'serialNumber',
                    serialNumber: 'SN-7',
                    notes: 'Nova bilješka',
                }),
            ],
        ]);
});

test('an item cannot be saved without a quantity', async ({ mount, page }) => {
    await mount(<InventoryPagesHarness page="editItem" itemId="12" />);

    await page.getByLabel('Količina', { exact: true }).fill('');
    await page.getByRole('button', { name: 'Spremi promjene' }).click();

    await expect(page.getByLabel('Količina', { exact: true })).toBeFocused();
    expect(await calls(page)).toEqual([]);
});

test('a new item starts without a choice', async ({ mount, page }) => {
    await mount(<InventoryPagesHarness page="createItem" />);

    await choose(page, 'Ekološko', 'Ne');
    await page.getByRole('button', { name: 'Dodaj stavku' }).click();

    await expect
        .poll(() => calls(page))
        .toEqual([
            [
                'createItem',
                3,
                expect.objectContaining({
                    field_status: '',
                    field_organic: 'false',
                    field_weight: '',
                }),
            ],
        ]);
});

test('a choice the stock list requires has to be made', async ({
    mount,
    page,
}) => {
    await mount(<InventoryPagesHarness page="createItem" inventoryId="4" />);
    const add = page.getByRole('button', { name: 'Dodaj stavku' });

    await add.click();
    await choose(page, 'Ispravno', 'Ne');
    await add.click();
    expect(await calls(page)).toEqual([]);
    await choose(page, 'Polica', 'Druga');
    await add.click();

    await expect
        .poll(() => calls(page))
        .toEqual([
            [
                'createItem',
                4,
                expect.objectContaining({
                    field_works: 'false',
                    field_shelf: 'druga',
                }),
            ],
        ]);
});

test('a required choice that has no options does not block saving', async ({
    mount,
    page,
}) => {
    await mount(<InventoryPagesHarness page="createItem" inventoryId="5" />);

    await page.getByRole('button', { name: 'Dodaj stavku' }).click();

    await expect.poll(async () => (await calls(page)).length).toBe(1);
    await expect(page.getByRole('combobox', { name: 'Boja' })).toHaveCount(0);
});

test('a quick change does not pick a status on its own', async ({
    mount,
    page,
}) => {
    await mount(<InventoryPagesHarness page="editItem" itemId="12" />);

    // By label, because the form above has fields with the same names.
    await page.getByLabel('Nova količina (opcionalno)').fill('4');
    await page.getByLabel('Napomena događaja (opcionalno)').fill('Popis');
    await page.getByRole('button', { name: 'Dodaj događaj' }).click();

    await expect
        .poll(() => calls(page))
        .toEqual([
            ['quickChange', 12, { quantity: '4', state: '', notes: 'Popis' }],
        ]);
});

test('a yes/no status is a choice in the quick change too', async ({
    mount,
    page,
}) => {
    await mount(
        <InventoryPagesHarness page="editItem" inventoryId="4" itemId="14" />,
    );
    const status = page.getByRole('combobox', { name: /Novo stanje/ });

    await expect(status).toHaveText('Da');
    await status.click();
    await expect(page.getByRole('option')).toHaveText([unset, 'Da', 'Ne']);
});

test('the item form does not put back a quantity or status changed below it', async ({
    mount,
    page,
}) => {
    await mount(<InventoryPagesHarness page="editItem" itemId="13" />);
    const quantity = page.getByLabel('Količina', { exact: true });
    const status = page.getByRole('combobox', { name: 'Status', exact: true });
    const quickChange = formWith(page, 'Dodaj događaj');

    await expect(quantity).toHaveValue('5');
    await expect(status).toHaveText('Novo');
    await page.getByLabel('Bilješke (opcionalno)').fill('Nova bilješka');
    await quickChange.locator('[name="quantity"]').fill('0');
    await choose(page, 'Novo stanje (opcionalno)', 'Korišteno');
    await page.getByRole('button', { name: 'Dodaj događaj' }).click();
    await expect(status).toHaveText('Korišteno');
    await expect(quantity).toHaveValue('0');
    await page.getByRole('button', { name: 'Spremi promjene' }).click();

    await expect
        .poll(async () => (await calls(page))[1])
        .toEqual([
            'updateItem',
            13,
            expect.objectContaining({
                quantity: '0',
                notes: 'Nova bilješka',
                field_status: 'korišteno',
                field_organic: 'false',
                field_weight: '2',
            }),
        ]);
});

test('the item form does not put back a status that is plain text', async ({
    mount,
    page,
}) => {
    await mount(
        <InventoryPagesHarness page="editItem" inventoryId="6" itemId="16" />,
    );
    const status = page.getByLabel('Status', { exact: true });

    await expect(status).toHaveValue('novo');
    await page.getByLabel('Serijski broj (opcionalno)').fill('SN-9');
    await page.getByLabel('Novo stanje (opcionalno)').fill('potrošeno');
    await page.getByRole('button', { name: 'Dodaj događaj' }).click();
    await expect(status).toHaveValue('potrošeno');
    await page.getByRole('button', { name: 'Spremi promjene' }).click();

    await expect
        .poll(async () => (await calls(page))[1])
        .toEqual([
            'updateItem',
            16,
            expect.objectContaining({
                serialNumber: 'SN-9',
                field_status: 'potrošeno',
            }),
        ]);
});

test('deleting a stock list asks first and says what it holds', async ({
    mount,
    page,
}) => {
    await mount(<InventoryPagesHarness page="editList" />);
    const trigger = page.getByRole('button', { name: 'Obriši zalihu' });
    const dialog = page.getByRole('alertdialog', {
        name: 'Obrisati zalihu „Sjeme”?',
    });

    await trigger.click();
    await expect(dialog).toContainText(
        'Zaliha sadrži 48 stavki. Brisanjem nestaje i njezin sadržaj. To se ne može poništiti.',
    );
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await calls(page)).toEqual([]);

    await trigger.click();
    await dialog.getByRole('button', { name: 'Obriši zalihu' }).click();
    await expect.poll(() => calls(page)).toEqual([['deleteList', 3]]);
});

test('an empty stock list says so before it is deleted', async ({
    mount,
    page,
}) => {
    await mount(<InventoryPagesHarness page="editList" inventoryId="4" />);

    await page.getByRole('button', { name: 'Obriši zalihu' }).click();
    await expect(
        page.getByRole('alertdialog', { name: 'Obrisati zalihu „Alati”?' }),
    ).toContainText('Zaliha nema stavki. To se ne može poništiti.');
});

for (const [label, pendingLabel, call, props] of [
    [
        'Spremi promjene',
        'Spremanje…',
        ['updateList', 4],
        { page: 'editList', inventoryId: '4' },
    ],
    [
        'Dodaj status atribut',
        'Dodavanje…',
        ['addField', 4, 'status'],
        { page: 'editList', inventoryId: '4' },
    ],
    [
        'Dodaj amount atribut',
        'Dodavanje…',
        ['addField', 4, 'amount'],
        { page: 'editList', inventoryId: '4' },
    ],
    [
        'Dodaj polje',
        'Dodavanje…',
        ['addField', 4, 'boja'],
        { page: 'editList', inventoryId: '4' },
    ],
    [
        'Kreiraj zalihu',
        'Kreiranje…',
        ['createList', expect.objectContaining({ label: 'Gnojivo' })],
        { page: 'createList' },
    ],
    ['Dodaj stavku', 'Dodavanje…', ['createItem', 3], { page: 'createItem' }],
    ['Spremi promjene', 'Spremanje…', ['updateItem', 12], { page: 'editItem' }],
    ['Dodaj događaj', 'Dodavanje…', ['quickChange', 12], { page: 'editItem' }],
] as const) {
    test(`a double click on "${label}" (${props.page}) saves once and shows progress`, async ({
        mount,
        page,
    }) => {
        await mount(<InventoryPagesHarness {...props} />);
        const button = page.getByRole('button', { name: label });

        if (label === 'Kreiraj zalihu') {
            await choose(page, 'Tip entiteta', 'Sorta biljke');
            await page.getByLabel('Naziv zalihe').fill('Gnojivo');
        }
        if (label === 'Dodaj polje') {
            const form = formWith(page, label);
            await form.locator('[name="name"]').fill('boja');
            await form.locator('[name="label"]').fill('Boja');
        }
        await button.dblclick();
        await expect(
            page.getByRole('button', { name: pendingLabel }),
        ).toBeDisabled();
        await expect(button).toBeEnabled();

        const sent = await calls(page);
        expect(sent).toHaveLength(1);
        expect(sent[0].slice(0, call.length)).toEqual([...call]);
    });
}

for (const [name, label] of [
    ['createList', 'Naziv zalihe'],
    ['editList', 'Naziv zalihe'],
    ['createItem', 'Bilješke (opcionalno)'],
    ['editItem', 'Bilješke (opcionalno)'],
] as const) {
    test(`leaving ${name} with unsaved text asks first and keeps it`, async ({
        mount,
        page,
    }) => {
        await page.route('**/admin/inventory', (route) =>
            route.fulfill({ contentType: 'text/html', body: 'Druga stranica' }),
        );
        const prompts: string[] = [];
        page.on('dialog', async (dialog) => {
            prompts.push(dialog.message());
            await dialog.dismiss();
        });
        await mount(<InventoryPagesHarness page={name} />);
        const field = page.getByLabel(label);
        const saved = await field.inputValue();
        const leave = page.getByRole('link', { name: 'Popis zaliha' });

        await field.fill('Nedovršeno');
        await leave.click();
        expect(prompts).toEqual([
            'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?',
        ]);
        await expect(field).toHaveValue('Nedovršeno');

        await field.fill(saved);
        await leave.click();
        await expect(page.getByText('Druga stranica')).toBeVisible();
        expect(prompts).toHaveLength(1);
    });
}

const shelfItem = {
    id: 12,
    entityId: 7,
    lowCountThreshold: null,
    notes: 'Polica 2',
    quantity: 5,
};
const newerItem = { ...shelfItem, id: 20, notes: 'Kutija 5', quantity: 1 };

/** Changes the stock of the record behind the open page, the newest first. */
const setStock = (page: Page, items: object[]) =>
    page.evaluate((stock) => {
        document.documentElement.dataset.stock = JSON.stringify(stock);
    }, items);
const stock = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.stock ?? '[]'),
    );

/** The quantity and the note of every save that was sent. */
const stockSaves = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.directoryCalls ?? '[]').map(
            ([, , , { quantity, notes }]: [
                unknown,
                unknown,
                unknown,
                Record<string, string>,
            ]) => `${quantity} ${notes}`,
        ),
    );

/** Another save on the record page loads it again. */
const refresh = (page: Page) =>
    page.evaluate(() => window.dispatchEvent(new Event('directory-saved')));

const stockCard = (page: Page) => ({
    quantity: page.getByLabel('Količina'),
    note: page.getByLabel('Bilješka'),
    add: page.getByRole('button', { name: 'Dodaj u zalihu' }),
    save: page.getByRole('button', { name: 'Ažuriraj zalihu' }),
});

test('a new note in the stock card leaves the rest of the stock alone', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(quantity).toHaveValue('5');
    await setStock(page, [newerItem, { ...shelfItem, quantity: 3 }]);
    await note.fill('Polica 3');
    await save.click();

    await expect
        .poll(() => stock(page))
        .toEqual([newerItem, { ...shelfItem, quantity: 3, notes: 'Polica 3' }]);
});

test('a new quantity in the stock card leaves a newer note alone', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(note).toHaveValue('Polica 2');
    await setStock(page, [{ ...shelfItem, notes: 'Kutija 9' }]);
    await quantity.fill('4');
    await save.click();

    await expect
        .poll(() => stock(page))
        .toEqual([{ ...shelfItem, quantity: 4, notes: 'Kutija 9' }]);
    await expect(note).toHaveValue('Kutija 9');
});

test('Enter in the stock card saves and leaves the cursor where it was', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { quantity, save } = stockCard(page);

    for (const count of [4, 3]) {
        await quantity.selectText();
        await page.keyboard.type(String(count));
        await page.keyboard.press('Enter');
        await expect
            .poll(() => stock(page))
            .toEqual([{ ...shelfItem, quantity: count }]);
        await expect(save).toBeEnabled();
        await expect(quantity).toBeFocused();
        await expect(quantity).toHaveValue(String(count));
    }
});

for (const { name, field, text, saves } of [
    {
        name: 'a note',
        field: 'note',
        text: 'Polica 3',
        saves: ['4 Polica 2', '4 Polica 3'],
    },
    {
        name: 'another quantity',
        field: 'quantity',
        text: '3',
        saves: ['4 Polica 2', '3 Polica 2'],
    },
    {
        name: 'the quantity from before',
        field: 'quantity',
        text: '5',
        saves: ['4 Polica 2', '5 Polica 2'],
    },
]) {
    test(`Enter while the stock card is saving also saves ${name}`, async ({
        mount,
        page,
    }) => {
        await mount(<DirectoryPagesHarness page="record" />);
        const { note, quantity, save } = stockCard(page);
        const second = field === 'note' ? note : quantity;

        await expect(quantity).toHaveValue('5');
        await quantity.fill('4');
        await quantity.press('Enter');
        await expect(
            page.getByRole('button', { name: 'Spremanje…' }),
        ).toBeDisabled();
        await second.fill(text);
        await second.press('Enter');

        await expect.poll(() => stockSaves(page)).toEqual(saves);
        await expect(save).toBeEnabled();
        await expect(second).toHaveValue(text);
        await expect(second).toBeFocused();
        const [stored] = await stock(page);
        expect(`${stored.quantity} ${stored.notes}`).toBe(saves[1]);
    });
}

test('text typed after an Enter that waits is not saved half finished', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(quantity).toHaveValue('5');
    await quantity.fill('4');
    await quantity.press('Enter');
    await note.fill('Polica 7');
    await note.press('Enter');
    await quantity.selectText();
    await quantity.pressSequentially('1');
    await expect(save).toBeEnabled();
    await quantity.pressSequentially('2');
    await quantity.press('Enter');

    await expect
        .poll(() => stock(page))
        .toEqual([{ ...shelfItem, quantity: 12, notes: 'Polica 7' }]);
    expect(await stockSaves(page)).toEqual(['4 Polica 2', '12 Polica 7']);
});

test('the stock card does not put back a note that changed meanwhile', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(note).toHaveValue('Polica 2');
    await setStock(page, [{ ...shelfItem, notes: 'Kutija 9' }]);
    await refresh(page);
    await expect(note).toHaveValue('Kutija 9');
    await quantity.fill('4');
    await save.click();

    await expect
        .poll(() => stock(page))
        .toEqual([{ ...shelfItem, quantity: 4, notes: 'Kutija 9' }]);
});

test('the stock card says that its item is gone and keeps the typed text', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(note).toHaveValue('Polica 2');
    await setStock(page, [newerItem]);
    await quantity.fill('4');
    await note.fill('Polica 3');
    await save.click();

    await expect(page.getByRole('alert')).toHaveText(
        'Ova zaliha više ne postoji. Osvježi stranicu.',
    );
    await expect(save).toBeEnabled();
    await expect(quantity).toHaveValue('4');
    await expect(note).toHaveValue('Polica 3');
    expect(await stock(page)).toEqual([newerItem]);

    // The refused text was not stored, so the next save has to bring it again.
    await setStock(page, [newerItem, shelfItem]);
    await save.click();
    await expect
        .poll(() => stock(page))
        .toEqual([newerItem, { ...shelfItem, quantity: 4, notes: 'Polica 3' }]);
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a refusal goes away with the item it was about', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(quantity).toHaveValue('5');
    await setStock(page, [newerItem]);
    await quantity.fill('4');
    await save.click();
    await expect(page.getByRole('alert')).toHaveCount(1);
    await refresh(page);

    await expect(note).toHaveValue('Kutija 5');
    await expect(quantity).toHaveValue('1');
    await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const { device, width, height } of [
    { device: 'phone', width: 390, height: 844 },
    { device: 'tablet', width: 820, height: 1180 },
]) {
    test(`a ${device} shows a refusal although the details were closed meanwhile`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height });
        await mount(<DirectoryPagesHarness page="record" />);
        const { quantity, save } = stockCard(page);
        const details = page.getByRole('button', { name: 'Detalji' });
        const refusal = page.getByRole('alert');

        await details.click();
        await expect(quantity).toHaveValue('5');
        await setStock(page, [newerItem]);
        await quantity.fill('4');
        await save.click();
        await page.getByRole('button', { name: 'Zatvori detalje' }).click();
        await expect(quantity).toBeHidden();
        await expect(refusal).toHaveCount(0);

        await details.click();
        await expect(refusal).toHaveText(
            'Ova zaliha više ne postoji. Osvježi stranicu.',
        );
        await expect(quantity).toHaveValue('4');
    });
}

test('the save after the first stock of a record goes into the new item', async ({
    mount,
    page,
}) => {
    await setStock(page, []);
    await mount(<DirectoryPagesHarness page="record" />);
    const { add, quantity, save } = stockCard(page);

    await expect(quantity).toHaveValue('0');
    await quantity.fill('3');
    await add.click();
    await expect(save).toBeEnabled();
    await expect(quantity).toHaveValue('3');
    await quantity.fill('2');
    await save.click();

    await expect
        .poll(() => stock(page))
        .toEqual([expect.objectContaining({ entityId: 7, quantity: 2 })]);
});

test('a note typed while the first stock is saved stays and is saved next', async ({
    mount,
    page,
}) => {
    await setStock(page, []);
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(quantity).toHaveValue('0');
    await quantity.fill('3');
    await quantity.press('Enter');
    await note.fill('Polica 3');
    await expect(save).toBeEnabled();
    await expect(note).toBeFocused();
    await expect(note).toHaveValue('Polica 3');
    await note.press('Enter');

    await expect
        .poll(() => stock(page))
        .toEqual([expect.objectContaining({ quantity: 3, notes: 'Polica 3' })]);
});

test('the stock card keeps typed text and follows every other change', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(quantity).toHaveValue('5');
    await quantity.fill('8');
    for (const notes of ['Kutija 9', 'Kutija 10']) {
        await setStock(page, [{ ...shelfItem, quantity: 6, notes }]);
        await refresh(page);
        await expect(note).toHaveValue(notes);
        await expect(quantity).toHaveValue('8');
    }

    // The server stores the note without the space.
    await note.fill('Polica 3 ');
    await save.click();
    await expect(note).toHaveValue('Polica 3');
    await expect(save).toBeEnabled();
    await setStock(page, [{ ...shelfItem, quantity: 8, notes: 'Kutija 11' }]);
    await refresh(page);
    await expect(note).toHaveValue('Kutija 11');
});

test('the stock card follows a quantity that changed while the page was open', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity, save } = stockCard(page);

    await expect(quantity).toHaveValue('5');
    await note.fill('Polica 3');
    await setStock(page, [{ ...shelfItem, quantity: 3 }]);
    await refresh(page);
    await expect(quantity).toHaveValue('3');
    await expect(note).toHaveValue('Polica 3');
    await save.click();

    await expect
        .poll(() => stock(page))
        .toEqual([{ ...shelfItem, quantity: 3, notes: 'Polica 3' }]);
});

test('a stock card that changes to another item shows only its values', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const { note, quantity } = stockCard(page);

    await expect(quantity).toHaveValue('5');
    await note.fill('Polica 3');
    await setStock(page, [{ ...newerItem, quantity: 5 }, shelfItem]);
    await refresh(page);

    await expect(note).toHaveValue('Kutija 5');
});
