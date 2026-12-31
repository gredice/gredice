import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { DirectoryPagesHarness } from '../playwright/DirectoryPagesHarness';
import { ReferenceInputHarness } from '../playwright/ReferenceInputHarness';

const calls = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.directoryCalls ?? '[]'),
    );

/** From now on the server refuses every change. */
const refuseChanges = (page: Page) =>
    page.evaluate(() => {
        document.documentElement.dataset.directoryFails = 'true';
    });

const acceptChanges = (page: Page) =>
    page.evaluate(() => {
        delete document.documentElement.dataset.directoryFails;
    });

const answerAfter = (page: Page, milliseconds: number) =>
    page.evaluate((delay) => {
        document.documentElement.dataset.directoryDelay = delay;
    }, String(milliseconds));

const notSaved = 'Promjena nije spremljena. Pokušaj ponovno.';

const field = (page: Page, name: string) =>
    page.getByRole('textbox', { name, exact: true });

// The text field of a record has no name yet, and a busy button has another.
const recordName = (page: Page) => page.getByPlaceholder('Nema informacija...');
const recordMenu = (page: Page) => page.getByTitle('Više opcija');

async function importFile(page: Page, content: object) {
    const file = page.getByLabel('JSON datoteka');
    if (!(await file.isVisible())) {
        await recordMenu(page).click();
    }
    await file.setInputFiles({
        name: 'zapis.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(content)),
    });
    await page.getByRole('button', { name: 'Uvezi' }).dblclick();
}

test('the key of an attribute is text and its category comes from a list', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attribute" />);
    const category = page.getByRole('combobox', { name: 'Kategorija' });

    await expect(page.getByText('height', { exact: true })).toBeVisible();
    await expect(field(page, 'Oznaka')).toHaveCount(0);
    await expect(category).toHaveText('Informacije');
    await field(page, 'Naziv').focus();
    await field(page, 'Naziv').blur();
    await category.click();
    await expect(page.getByRole('option')).toHaveText([
        'Informacije',
        'Svojstva',
    ]);
    await page.getByRole('option', { name: 'Svojstva' }).click();

    await expect(category).toHaveText('Svojstva');
    await expect
        .poll(() => calls(page))
        .toEqual([['attribute', { id: 30, category: 'attributes' }]]);
});

test('a category that was not saved goes back and says so', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attribute" />);
    const category = page.getByRole('combobox', { name: 'Kategorija' });
    await refuseChanges(page);

    await category.click();
    await page.getByRole('option', { name: 'Svojstva' }).click();

    await expect(page.getByRole('alert')).toContainText(
        'Kategorija nije spremljena.',
    );
    await expect(category).toHaveText('Informacije');
});

test('a refused move goes back and says why', async ({ mount, page }) => {
    await mount(<DirectoryPagesHarness page="attribute" />);
    const category = page.getByRole('combobox', { name: 'Kategorija' });
    const reason = 'Kategorija „Svojstva” već ima atribut s oznakom „height”.';
    await page.evaluate((message) => {
        document.documentElement.dataset.directoryRefusal = message;
    }, reason);

    await category.click();
    await page.getByRole('option', { name: 'Svojstva' }).click();

    await expect(page.getByRole('alert')).toHaveText(reason);
    await expect(category).toHaveText('Informacije');
});

test('an attribute keeps a category that no longer exists', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attributeWithoutCategory" />);

    await expect(page.getByRole('combobox', { name: 'Kategorija' })).toHaveText(
        'nestala (ne postoji)',
    );
    expect(await calls(page)).toEqual([]);
});

test('the key of an attribute category is text and its name saves only a change', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attributeCategory" />);
    const name = field(page, 'Naziv');

    await expect(page.getByText('attributes', { exact: true })).toBeVisible();
    await expect(field(page, 'Oznaka')).toHaveCount(0);
    await name.focus();
    await name.blur();
    await name.fill('Osobine');
    await name.blur();
    await expect
        .poll(() => calls(page))
        .toEqual([['attributeCategory', { id: 2, label: 'Osobine' }]]);
});

for (const { page: name, call, field: values } of [
    {
        page: 'attribute',
        call: 'attribute',
        field: { id: 30, label: ['Visina', 'Visina biljke'] },
    },
    {
        page: 'attributeCategory',
        call: 'attributeCategory',
        field: { id: 2, label: ['Svojstva', 'Osobine'] },
    },
] as const) {
    test(`the old name on the page ${name} can be put back while the new one is saved`, async ({
        mount,
        page,
    }) => {
        await mount(<DirectoryPagesHarness page={name} />);
        const { id, label } = values;
        const [oldLabel, newLabel] = label;

        await expect(field(page, 'Naziv')).toHaveValue(oldLabel);
        for (const text of [newLabel, oldLabel]) {
            await field(page, 'Naziv').fill(text);
            await field(page, 'Naziv').blur();
        }

        await expect
            .poll(() => calls(page))
            .toEqual([
                [call, { id, label: newLabel }],
                [call, { id, label: oldLabel }],
            ]);
    });

    test(`a name on the page ${name} that was not saved says so`, async ({
        mount,
        page,
    }) => {
        await mount(<DirectoryPagesHarness page={name} />);
        const { id, label } = values;
        const [oldLabel, newLabel] = label;
        const alert = page.getByRole('alert');

        await refuseChanges(page);
        await field(page, 'Naziv').fill(newLabel);
        await field(page, 'Naziv').blur();
        await expect(alert).toHaveText(notSaved);

        // It can be stored all the same, when only the answer was lost.
        await acceptChanges(page);
        await field(page, 'Naziv').fill(oldLabel);
        await field(page, 'Naziv').blur();
        await expect(alert).toHaveCount(0);
        expect(await calls(page)).toEqual([
            [call, { id, label: newLabel }],
            [call, { id, label: oldLabel }],
        ]);
    });
}

test('a data type and a choice that were not saved say so', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attribute" />);
    const alert = page.getByRole('alert');
    const required = page.getByRole('checkbox', { name: 'Obavezno' });

    await refuseChanges(page);
    await page.getByRole('combobox', { name: 'Tip podatka' }).click();
    await page.getByRole('option', { name: 'Raspon' }).click();
    await expect(alert).toHaveText(notSaved);
    await required.click();
    await expect(alert).toHaveText([notSaved, notSaved]);

    await acceptChanges(page);
    await required.click();
    await expect(alert).toHaveCount(1);
    expect(await calls(page)).toEqual([
        ['attribute', { id: 30, dataType: 'range|0|100' }],
        ['attribute', { id: 30, required: true }],
        ['attribute', { id: 30, required: false }],
    ]);
});

test('the old limit of a range can be put back while the new one is saved', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attribute" />);
    const maximum = page.getByLabel('Maksimalna vrijednost');

    await page.getByRole('combobox', { name: 'Tip podatka' }).click();
    await page.getByRole('option', { name: 'Raspon' }).click();
    await maximum.focus();
    await maximum.blur();
    for (const limit of ['50', '100']) {
        await maximum.fill(limit);
        await maximum.blur();
    }

    await expect
        .poll(() => calls(page))
        .toEqual([
            ['attribute', { id: 30, dataType: 'range|0|100' }],
            ['attribute', { id: 30, dataType: 'range|0|50' }],
            ['attribute', { id: 30, dataType: 'range|0|100' }],
        ]);
});

test('the key of a record type is text, its category can be removed', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="editType" />);

    await expect(page.getByText('plant', { exact: true })).toBeVisible();
    await expect(field(page, 'Naziv')).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Kategorija' }).click();
    await page.getByRole('option', { name: 'Bez kategorije' }).click();
    await page.getByRole('button', { name: 'Spremi promjene' }).click();

    await expect
        .poll(() => calls(page))
        .toEqual([
            [
                'updateType',
                expect.objectContaining({ name: 'plant', categoryId: 'none' }),
            ],
        ]);
});

for (const form of [
    {
        page: 'createType',
        button: 'Stvori tip zapisa',
        progress: 'Stvaranje…',
        isNew: true,
    },
    {
        page: 'createTypeCategory',
        button: 'Stvori kategoriju',
        progress: 'Stvaranje…',
        isNew: true,
    },
    {
        page: 'createAttribute',
        open: 'Dodaj atribut',
        button: 'Kreiraj',
        progress: 'Kreiranje…',
        isNew: true,
    },
    {
        page: 'createAttribute',
        open: 'Dodaj kategoriju',
        button: 'Kreiraj',
        progress: 'Kreiranje…',
        isNew: true,
    },
    {
        page: 'editType',
        button: 'Spremi promjene',
        progress: 'Spremanje…',
    },
    {
        page: 'editTypeCategory',
        button: 'Spremi promjene',
        progress: 'Spremanje…',
    },
    {
        page: 'record',
        button: 'Ažuriraj zalihu',
        progress: 'Spremanje…',
    },
] as const) {
    const opened = 'open' in form ? ` in „${form.open}”` : '';
    test(`a double click on „${form.button}”${opened} on the page ${form.page} saves once`, async ({
        mount,
        page,
    }) => {
        await mount(<DirectoryPagesHarness page={form.page} />);
        if ('open' in form) {
            await page.getByRole('button', { name: form.open }).click();
        }
        if ('isNew' in form) {
            await field(page, 'Naziv').fill('alat');
            await field(page, 'Labela').fill('Alat');
        }

        await page.getByRole('button', { name: form.button }).dblclick();

        await expect(
            page.getByRole('button', { name: form.progress }),
        ).toBeDisabled();
        await expect(
            page.getByRole('button', { name: form.progress }),
        ).toHaveCount(0);
        expect(await calls(page)).toHaveLength(1);
    });
}

test('a new category joins the list and leaves its dragged order', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attributeList" />);
    const labels = page
        .getByRole('link')
        .filter({ hasText: /^(Informacije|Svojstva|Stara|Sadnja)$/ });
    const handles = page.getByRole('button', {
        name: 'Promijeni poredak kategorije',
    });

    await expect(labels).toHaveText(['Informacije', 'Svojstva', 'Stara']);
    // One jump can be over before a slow page has noticed the start of the drag.
    await handles.nth(1).dragTo(handles.nth(0), { steps: 10 });
    await expect(labels).toHaveText(['Svojstva', 'Informacije', 'Stara']);

    // Right after a drag the first click counts as its end.
    await expect(async () => {
        await page.getByRole('button', { name: 'Dodaj kategoriju' }).click();
        await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1000 });
    }).toPass();
    await field(page, 'Naziv').fill('planting');
    await field(page, 'Labela').fill('Sadnja');
    await page.getByRole('button', { name: 'Kreiraj' }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(labels).toHaveText([
        'Svojstva',
        'Informacije',
        'Stara',
        'Sadnja',
    ]);
    expect(await calls(page)).toEqual([
        ['moveAttributeCategory', 2],
        [
            'createAttributeCategory',
            'plant',
            { name: 'planting', label: 'Sadnja' },
        ],
    ]);
});

test('a category that cannot be created says why and keeps the text', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attributeList" />);
    const create = page.getByRole('button', { name: 'Kreiraj' });
    const alert = page.getByRole('alert');

    await page.getByRole('button', { name: 'Dodaj kategoriju' }).click();
    await create.click();
    await expect(field(page, 'Naziv')).toBeFocused();
    await field(page, 'Naziv').fill('attributes');
    await create.click();
    await expect(field(page, 'Labela')).toBeFocused();
    expect(await calls(page)).toEqual([]);

    await field(page, 'Labela').fill('Osobine');
    await create.click();
    await expect(alert).toHaveText(
        'Naziv „attributes” već ima kategorija „Svojstva”.',
    );
    await refuseChanges(page);
    await field(page, 'Naziv').fill('traits');
    await create.click();
    await expect(alert).toHaveText(
        'Kategorija nije spremljena. Osvježi stranicu i pokušaj ponovno.',
    );
    await expect(field(page, 'Naziv')).toHaveValue('traits');
    await expect(field(page, 'Labela')).toHaveValue('Osobine');
});

test('deleting an attribute asks first and says what is lost', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="attribute" />);
    const trigger = page.getByRole('button', { name: 'Obriši atribut' });
    const dialog = page.getByRole('alertdialog', {
        name: 'Obrisati atribut „Visina”?',
    });

    await trigger.click();
    await expect(dialog).toContainText(
        'Atribut i njegove vrijednosti nestat će iz zapisa tipa „Biljke” u administraciji. Popunjen je u 12 zapisa, a javne stranice i dalje ga mogu prikazivati. To se ne može poništiti.',
    );
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await calls(page)).toEqual([]);

    await refuseChanges(page);
    await trigger.click();
    await dialog.getByRole('button', { name: 'Obriši atribut' }).click();
    await expect(page.getByRole('alert')).toHaveText(
        'Atribut nije obrisan. Pokušaj ponovno.',
    );
    expect(await calls(page)).toEqual([['deleteAttribute', 'plant', 30]]);
});

test('deleting a record asks first and says what is lost', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const menu = recordMenu(page);
    const dialog = page.getByRole('alertdialog', {
        name: 'Obrisati zapis „Paradajz”?',
    });

    await menu.click();
    await page.getByRole('menuitem', { name: 'Obriši' }).click();
    await expect(dialog).toContainText(
        'Na njega upućuju 3 zapisa, koji će izgubiti tu vezu. To se ne može poništiti.',
    );
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await calls(page)).toEqual([]);

    await refuseChanges(page);
    await menu.click();
    await page.getByRole('menuitem', { name: 'Obriši' }).click();
    await dialog.getByRole('button', { name: 'Obriši zapis' }).click();
    await expect(menu).toBeDisabled();
    await expect(page.getByRole('alert')).toHaveText(
        'Zapis nije obrisan. Osvježi stranicu i pokušaj ponovno.',
    );
    await expect(menu).toBeEnabled();
    expect(await calls(page)).toEqual([['deleteRecord', 'plant', 7]]);
});

test('the stock card can be emptied, but not without a quantity', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const quantity = page.getByLabel('Količina');
    const save = page.getByRole('button', { name: 'Ažuriraj zalihu' });

    await field(page, 'Bilješka').fill('');
    await quantity.fill('');
    await save.click();
    await expect(quantity).toBeFocused();
    expect(await calls(page)).toEqual([]);

    await quantity.fill('0');
    await save.click();
    await expect
        .poll(() => calls(page))
        .toEqual([['stock', 'plant', 7, { quantity: '0', notes: '' }]]);
});

test('a loaded value can be put back before the page refreshes', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);

    await expect(recordName(page)).toHaveValue('Paradajz');
    for (const name of ['Rajčica', 'Paradajz']) {
        await recordName(page).fill(name);
        await recordName(page).blur();
    }

    await expect
        .poll(() => calls(page))
        .toEqual([
            ['value', 'name', 'Rajčica'],
            ['value', 'name', 'Paradajz'],
        ]);
});

test('a loaded value can be put back after a save without an answer', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const alert = page.getByRole('alert');

    await expect(recordName(page)).toHaveValue('Paradajz');
    await refuseChanges(page);
    await recordName(page).fill('Rajčica');
    await recordName(page).blur();
    await expect(alert).toBeVisible();

    await acceptChanges(page);
    await recordName(page).fill('Paradajz');
    await recordName(page).blur();
    await expect(alert).toHaveCount(0);
    expect(await calls(page)).toEqual([
        ['value', 'name', 'Rajčica'],
        ['value', 'name', 'Paradajz'],
    ]);
});

test('a link is compared with the last one sent or loaded', async ({
    mount,
    page,
}) => {
    const component = await mount(<ReferenceInputHarness value="1" />);
    await answerAfter(page, 0);
    const link = page.getByRole('combobox');
    const choose = async (name: string) => {
        await link.click();
        await page.getByRole('option', { name }).click();
    };

    await expect(link).toHaveText('Rajčica');
    await choose('Bosiljak');
    // The page has not refreshed yet, so it still shows the old link.
    await expect(link).toHaveText('Rajčica');
    await choose('Rajčica');
    // Somebody else chose sage meanwhile.
    await component.update(<ReferenceInputHarness value="3" />);
    await expect(link).toHaveText('Kadulja');
    await choose('Kadulja');
    await choose('Rajčica');

    await expect
        .poll(() => calls(page))
        .toEqual([
            ['value', 'companion', '2'],
            ['value', 'companion', '1'],
            ['value', 'companion', '1'],
        ]);
});

test('an import names every field and shows the new values', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    await expect(recordName(page)).toHaveValue('Paradajz');

    await importFile(page, { name: 'Rajčica', taste: 'slatko' });
    await expect(page.getByRole('button', { name: 'Uvoz…' })).toBeDisabled();
    const result = page.getByRole('status').filter({ hasText: 'Uvoz' });
    await expect(result).toContainText('Spremljeno: name');
    await expect(result).toContainText(
        'Preskočeno jer ne postoji u ovom tipu zapisa: taste',
    );

    // A field still open with the old text would save it back when left.
    await page.keyboard.press('Escape');
    await expect(recordName(page)).toHaveValue('Rajčica');
    await recordName(page).focus();
    await recordName(page).blur();
    await recordName(page).fill('Rajčica cherry');
    await recordName(page).blur();
    await expect
        .poll(() => calls(page))
        .toEqual([
            ['import', 'plant', 7],
            ['value', 'name', 'Rajčica cherry'],
        ]);
});

test('what is typed while an import runs stays in its field', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const height = field(page, 'Visina');
    await answerAfter(page, 1500);

    await importFile(page, { name: 'Rajčica' });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await height.fill('120');
    await expect(recordName(page)).toHaveValue('Rajčica');
    await expect(height).toBeFocused();
    await expect(height).toHaveValue('120');

    await height.blur();
    await expect
        .poll(() => calls(page))
        .toEqual([
            ['import', 'plant', 7],
            ['value', 'height', '120'],
        ]);
});

test('an import that saved nothing says why', async ({ mount, page }) => {
    await mount(<DirectoryPagesHarness page="record" />);
    const alert = page.getByRole('alert');

    await importFile(page, { name: { hr: 'Rajčica' }, taste: 'slatko' });
    await expect(alert).toContainText('Ništa nije spremljeno.');
    await expect(alert).toContainText('name: mora biti tekst');
    await expect(alert).toContainText('taste');

    await refuseChanges(page);
    await importFile(page, { name: 'Rajčica' });
    await expect(alert).toHaveCount(0);
    await expect(alert).toHaveText(
        'Uvoz nije potvrđen. Osvježi stranicu i provjeri zapis prije novog pokušaja.',
    );
    await page.keyboard.press('Escape');
    await expect(recordName(page)).toHaveValue('Paradajz');
});

for (const { outcome, role, text } of [
    {
        outcome: 'done',
        role: 'status',
        text: 'Preskočeno jer ne postoji u ovom tipu zapisa: taste',
    },
    { outcome: 'refused', role: 'alert', text: 'Uvoz nije potvrđen.' },
] as const) {
    test(`an import that is ${outcome} says so when its menu was closed meanwhile`, async ({
        mount,
        page,
    }) => {
        await mount(<DirectoryPagesHarness page="record" />);
        if (outcome === 'refused') {
            await refuseChanges(page);
        }

        await importFile(page, { name: 'Rajčica', taste: 'slatko' });
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toHaveCount(0);

        const result = page.getByRole(role).filter({ hasText: text });
        await expect(result).toBeVisible();
        await recordMenu(page).click();
        await expect(page.getByLabel('JSON datoteka')).toBeVisible();
        await expect(result).toHaveCount(1);
    });
}

test('a menu opened again shows that the import is still running', async ({
    mount,
    page,
}) => {
    await mount(<DirectoryPagesHarness page="record" />);
    await answerAfter(page, 2000);

    await importFile(page, { name: 'Rajčica' });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await recordMenu(page).click();

    await expect(page.getByRole('button', { name: 'Uvoz…' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Uvezi' })).toBeEnabled();
    expect(await calls(page)).toEqual([['import', 'plant', 7]]);
});
