import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { AutomationEditorHarness } from '../playwright/AutomationEditorHarness';
import {
    askedOnLeaving,
    asksOnClosing,
    expectOnTop,
    loadedVersion,
    savesOf,
    setServer,
    waitPastAutosave,
} from './recordEditor';

const conflictMessage =
    'Ova automatizacija je u međuvremenu promijenjena. Tvoja promjena nije spremljena. Zapiši svoje izmjene pa osvježi stranicu.';
const leaveQuestion =
    'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?';
const unanswered = {
    automatic:
        'Nema potvrde da je promjena spremljena. Provjeri internetsku vezu. Spremanje se ponavlja uz sljedeću izmjenu.',
    manual: 'Nema potvrde da je promjena spremljena. Provjeri internetsku vezu pa pokušaj ponovno.',
};

test.beforeEach(async ({ page }) => {
    await page.route('**/admin/inventory', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Popis zaliha' }),
    );
});

for (const [device, viewport] of [
    ['a computer', { width: 1280, height: 720 }],
    ['a phone', { width: 375, height: 667 }],
] as const) {
    test.describe(`on ${device}`, () => {
        test.use({ viewport });

        test('an older tab does not save over somebody else and says why', async ({
            mount,
            page,
        }) => {
            await mount(<AutomationEditorHarness />);
            const details = page.getByRole('button', { name: 'Detalji' });
            const description = page.getByLabel('Opis');

            // A colleague turned the automation off in another tab.
            await setServer(page, {
                'record-version': '2026-12-26T09:30:00.000Z',
            });
            await details.click();
            await description.fill('Moja izmjena');

            const conflict = page.getByRole('alert');
            await expect(conflict).toHaveText(conflictMessage);
            await expectOnTop(conflict);
            const [save] = await savesOf(page);
            expect(save).toMatchObject({
                name: 'automatic',
                version: loadedVersion,
            });
            expect(save?.values).not.toHaveProperty('status');

            await description.fill('Moja izmjena se nastavlja');
            await waitPastAutosave(page);
            expect(await savesOf(page)).toHaveLength(1);
            expect(await askedOnLeaving(page)).toHaveLength(1);

            await page
                .getByRole('complementary')
                .getByRole('button', { name: 'Zatvori panel' })
                .click();
            await expect(conflict).toHaveText(conflictMessage);
            await expectOnTop(conflict);
            await expect(
                page.getByText('Spremanje je zaustavljeno.'),
            ).toBeVisible();
            await expect(
                page.getByRole('button', { name: 'Više opcija' }),
            ).toBeDisabled();
            await details.click();
            await expect(description).toHaveValue('Moja izmjena se nastavlja');
        });
    });
}

test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 667 } });

    test('a refused status change shows on the executions tab too', async ({
        mount,
        page,
    }) => {
        await mount(<AutomationEditorHarness />);
        await setServer(page, { 'record-version': '2026-12-26T09:30:00.000Z' });

        await page.getByRole('tab', { name: 'Izvršavanja' }).click();
        await page.getByRole('button', { name: 'Više opcija' }).click();
        await page.getByRole('menuitem', { name: 'Isključi' }).click();
        const conflict = page.getByRole('alert');
        await expect(conflict).toHaveText(
            'Ova automatizacija je u međuvremenu promijenjena. Osvježi stranicu pa pokušaj ponovno.',
        );
        await expectOnTop(conflict);
        await expect(page.getByText('Uključena')).toBeVisible();
    });

    test('a refused new automation says why in the open panel', async ({
        mount,
        page,
    }) => {
        await mount(<AutomationEditorHarness isNew />);
        await setServer(page, { 'save-refused': 'Naziv već postoji.' });

        await page.getByRole('button', { name: 'Kreiraj' }).click();
        const error = page.getByRole('alert');
        await expect(error).toHaveText('Naziv već postoji.');
        await expectOnTop(error);
    });
});

test('a status change between two automatic saves does not conflict', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness />);
    const description = page.getByLabel('Opis');
    const close = page
        .getByRole('complementary')
        .getByRole('button', { name: 'Zatvori panel' });

    await page.getByRole('button', { name: 'Detalji' }).click();
    await description.fill('Prije isključivanja');
    await expect(page.getByText('Spremljeno', { exact: true })).toBeVisible();
    await close.click();
    await page.getByRole('button', { name: 'Više opcija' }).click();
    await page.getByRole('menuitem', { name: 'Isključi' }).click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    await page.getByRole('button', { name: 'Detalji' }).click();
    await description.fill('Nakon isključivanja');
    await expect.poll(async () => (await savesOf(page)).length).toBe(3);

    expect(
        (await savesOf(page)).map(({ name, version }) => [name, version]),
    ).toEqual([
        ['automatic', loadedVersion],
        ['status', '2026-12-26T09:00:01.125Z'],
        ['automatic', '2026-12-26T09:00:02.125Z'],
    ]);
    await expect(page.getByText('Spremljeno', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const next of ['leaving', 'staying']) {
    test(`text taken back while a status change runs is not stored after ${next}`, async ({
        mount,
        page,
    }) => {
        const component = await mount(<AutomationEditorHarness />);
        const description = page.getByLabel('Opis');

        await setServer(page, { 'save-waits': 'yes' });
        await page.getByRole('button', { name: 'Više opcija' }).click();
        await page.getByRole('menuitem', { name: 'Isključi' }).click();
        await expect.poll(async () => (await savesOf(page)).length).toBe(1);
        await page.getByRole('button', { name: 'Detalji' }).click();
        const loaded = await description.inputValue();
        await description.fill('Krive riječi');
        await waitPastAutosave(page);
        await description.fill(loaded);

        if (next === 'leaving') await component.unmount();
        await setServer(page, { 'save-waits': null });
        await page.evaluate(() =>
            window.dispatchEvent(new Event('save-answered')),
        );
        await waitPastAutosave(page);
        expect((await savesOf(page)).map(({ name }) => name)).toEqual([
            'status',
        ]);
    });
}

test('a status change without an answer goes back and says so', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness />);
    await setServer(page, { 'save-breaks': 'yes' });

    await page.getByRole('button', { name: 'Više opcija' }).click();
    await page.getByRole('menuitem', { name: 'Isključi' }).click();
    await expect(page.getByRole('alert')).toHaveText(unanswered.manual);
    await expect(page.getByText('Uključena')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Više opcija' }),
    ).toBeEnabled();

    // It never reached the server, and nothing repeats it.
    await setServer(page, { 'save-breaks': null });
    await page.getByRole('button', { name: 'Detalji' }).click();
    await page.getByLabel('Opis').fill('Veza se vratila');
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    await expect(page.getByText('Spremljeno', { exact: true })).toBeVisible();
    expect((await savesOf(page)).map(({ name }) => name)).toEqual([
        'status',
        'automatic',
    ]);
    await expect(page.getByText('Uključena')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a status change stored without an answer shows after the next save', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness />);
    const details = page.getByRole('button', { name: 'Detalji' });
    const description = page.getByLabel('Opis');

    await details.click();
    await description.fill('Prije prekida');
    await expect(page.getByText('Spremljeno', { exact: true })).toBeVisible();
    await page
        .getByRole('complementary')
        .getByRole('button', { name: 'Zatvori panel' })
        .click();
    await setServer(page, { 'save-answer-lost': 'yes' });
    await page.getByRole('button', { name: 'Više opcija' }).click();
    await page.getByRole('menuitem', { name: 'Isključi' }).click();
    await expect(page.getByRole('alert')).toHaveText(unanswered.manual);
    await expect(page.getByText('Uključena')).toBeVisible();

    await setServer(page, { 'save-answer-lost': null });
    await details.click();
    await description.fill('Veza se vratila');
    await expect(page.getByText('Isključena')).toBeVisible();
    await expect(page.getByText('Spremljeno', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    // The fourth one asks about the status, with the content as it was stored.
    expect(
        (await savesOf(page)).map(({ name, values, version }) => [
            name,
            values.description,
            version,
        ]),
    ).toEqual([
        ['automatic', 'Prije prekida', loadedVersion],
        ['status', undefined, '2026-12-26T09:00:01.125Z'],
        ['automatic', 'Veza se vratila', '2026-12-26T09:00:01.125Z'],
        ['automatic', 'Prije prekida', '2026-12-26T09:00:01.125Z'],
        ['automatic', 'Veza se vratila', '2026-12-26T09:00:02.125Z'],
    ]);
});

test('an automatic save stored without an answer does not stop the next one', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness />);
    const description = page.getByLabel('Opis');
    const options = page.getByRole('button', { name: 'Više opcija' });

    // The server recognizes a save only next to the status the editor shows.
    await options.click();
    await page.getByRole('menuitem', { name: 'Isključi' }).click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await expect(options).toBeEnabled();

    await setServer(page, { 'save-answer-lost': 'yes' });
    await page.getByRole('button', { name: 'Detalji' }).click();
    await description.fill('Bez odgovora');
    await expect(page.getByRole('alert')).toHaveText(unanswered.automatic);

    await setServer(page, { 'save-answer-lost': null });
    await description.fill('S odgovorom');
    await expect(page.getByText('Spremljeno', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    const [, ...contentSaves] = await savesOf(page);
    expect(
        contentSaves.map(({ values, version }) => [
            values.description,
            version,
        ]),
    ).toEqual([
        ['Bez odgovora', '2026-12-26T09:00:01.125Z'],
        ['S odgovorom', '2026-12-26T09:00:01.125Z'],
        ['Bez odgovora', '2026-12-26T09:00:01.125Z'],
        ['S odgovorom', '2026-12-26T09:00:02.125Z'],
    ]);
    await expect(page.getByText('Isključena')).toBeVisible();
});

test('a failed automatic save asks before leaving', async ({ mount, page }) => {
    await mount(<AutomationEditorHarness />);
    const name = page.getByLabel('Naziv');
    await setServer(page, { 'save-refused': 'Naziv već postoji.' });

    await page.getByRole('button', { name: 'Detalji' }).click();
    await name.fill('Tjedna bilješka');
    await expect(page.getByRole('alert')).toHaveText('Naziv već postoji.');
    await waitPastAutosave(page);
    expect(await savesOf(page)).toHaveLength(1);
    expect(await askedOnLeaving(page)).toHaveLength(1);

    // A letter typed and deleted again is a reason to try once more.
    await setServer(page, { 'save-refused': null });
    await name.fill('Tjedna bilješka 2');
    await name.fill('Tjedna bilješka');
    await expect(page.getByText('Spremljeno', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await askedOnLeaving(page)).toHaveLength(0);
    await expect(page.getByText('Popis zaliha')).toBeVisible();
});

test('the breadcrumb arrow opens the menu and keeps the page', async ({
    mount,
    page,
}) => {
    await page.route('**/admin/automations', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Popis' }),
    );
    await mount(<AutomationEditorHarness />);
    const details = page.getByRole('button', { name: 'Detalji' });

    await details.click();
    await page.getByLabel('Opis').fill('Tek upisano');
    await page
        .getByRole('complementary')
        .getByRole('button', { name: 'Zatvori panel' })
        .click();
    await page
        .getByRole('button', {
            name: 'Prikaži podizbornik za Automatizacije',
        })
        .click();
    await expect(
        page.getByRole('menuitem', { name: 'Stranice' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await details.click();
    await expect(page.getByLabel('Opis')).toHaveValue('Tek upisano');
    await expect(
        page.getByRole('link', { name: 'Automatizacije', exact: true }),
    ).toHaveAttribute('href', '/admin/automations');
});

test('leaving a new automation asks, staying keeps the text', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness isNew />);
    const name = page.getByLabel('Naziv');

    await name.fill('Tjedna bilješka');
    expect(await askedOnLeaving(page)).toEqual([leaveQuestion]);
    await expect(name).toHaveValue('Tjedna bilješka');

    await setServer(page, { 'save-refused': 'Naziv već postoji.' });
    await page.getByRole('button', { name: 'Kreiraj' }).click();
    await expect(page.getByRole('alert')).toHaveText('Naziv već postoji.');
    expect(await askedOnLeaving(page)).toHaveLength(1);

    await setServer(page, { 'save-refused': null });
    await page.getByRole('button', { name: 'Kreiraj' }).click();
    await expect
        .poll(() =>
            page.evaluate(() => document.documentElement.dataset.openedPage),
        )
        .toBe('/admin/automations/8');
    expect(await askedOnLeaving(page)).toHaveLength(0);
    await expect(page.getByText('Popis zaliha')).toBeVisible();
});

test('leaving an untouched new automation does not ask', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness isNew />);
    await expect(page.locator('.react-flow__node')).toHaveCount(2);

    expect(await askedOnLeaving(page)).toHaveLength(0);
    await expect(page.getByText('Popis zaliha')).toBeVisible();
});

test('text of a new automation that is not valid JSON yet counts too', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness isNew />);

    await page
        .getByRole('complementary')
        .getByRole('button', { name: 'Zatvori panel' })
        .click();
    await page.locator('.react-flow__node').nth(1).click();
    await page.getByLabel('Podaci').fill('{ "gredica": ');
    expect(await askedOnLeaving(page)).toHaveLength(1);
});

test('a new automation is not created without text that is not valid JSON yet', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness isNew />);
    const close = page
        .getByRole('complementary')
        .getByRole('button', { name: 'Zatvori panel' });
    const jsonField = page.getByLabel('Podaci');
    const alert = page.getByText('Automatizacija nije kreirana', {
        exact: false,
    });

    await close.click();
    await page.locator('.react-flow__node').nth(1).click();
    await jsonField.fill('{ "gredica": ');
    await close.click();
    await page.locator('.react-flow__node').nth(0).click();
    await close.click();
    await page.getByRole('button', { name: 'Detalji' }).click();
    await page.getByLabel('Naziv').fill('Tjedna bilješka');
    await page.getByRole('button', { name: 'Kreiraj' }).click();
    await expect(alert).toBeVisible();
    await expect(jsonField).toHaveValue('{ "gredica": ');
    expect(await savesOf(page)).toEqual([]);

    await jsonField.fill('{ "gredica": 4 }');
    await page.getByRole('button', { name: 'Primijeni' }).click();
    await expect(alert).toHaveCount(0);
    await close.click();
    await page.getByRole('button', { name: 'Detalji' }).click();
    await page.getByRole('button', { name: 'Kreiraj' }).click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    expect(JSON.stringify((await savesOf(page))[0])).toContain(
        '"podaci":{"gredica":4}',
    );
});

for (const [way, takeAway] of [
    [
        'taken back',
        (page: Page) =>
            page.getByRole('button', { name: 'Vrati spremljeno' }).click(),
    ],
    [
        'deleted with its module',
        async (page: Page) => {
            await page
                .getByRole('complementary')
                .getByRole('button', { name: 'Zatvori panel' })
                .click();
            await page.keyboard.press('Backspace');
            await expect(page.locator('.react-flow__node')).toHaveCount(1);
        },
    ],
] as const) {
    test(`the message about JSON goes away when the JSON is ${way}`, async ({
        mount,
        page,
    }) => {
        await mount(<AutomationEditorHarness isNew />);
        const close = page
            .getByRole('complementary')
            .getByRole('button', { name: 'Zatvori panel' });
        const alert = page.getByText('Automatizacija nije kreirana', {
            exact: false,
        });

        await close.click();
        await page.locator('.react-flow__node').nth(1).click();
        await page.getByLabel('Podaci').fill('{ "gredica": ');
        await close.click();
        await page.getByRole('button', { name: 'Detalji' }).click();
        await page.getByRole('button', { name: 'Kreiraj' }).click();
        await expect(alert).toBeVisible();

        await takeAway(page);
        await expect(alert).toHaveCount(0);
    });
}

test('an open automation asks once about text that is not valid JSON yet', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness />);
    const jsonField = page.getByLabel('Podaci');

    await page.locator('.react-flow__node').nth(1).click();
    await jsonField.fill('{ "gredica": ');
    await waitPastAutosave(page);
    expect(await savesOf(page)).toHaveLength(0);
    expect(await asksOnClosing(page)).toBe(true);

    // Now another change is on its way as well.
    await setServer(page, { 'save-waits': 'yes' });
    await page
        .getByRole('complementary')
        .getByRole('button', { name: 'Zatvori panel' })
        .click();
    await page.getByRole('button', { name: 'Detalji' }).click();
    await page.getByLabel('Opis').fill('Nova bilješka');
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    const questions: string[] = [];
    page.on('dialog', (dialog) => {
        questions.push(dialog.message() || dialog.type());
        return dialog.accept();
    });
    await page
        .getByRole('link', { name: 'Zalihe', exact: true })
        .dispatchEvent('click');
    await expect(page.getByText('Popis zaliha')).toBeVisible();
    expect(questions).toEqual([leaveQuestion]);
});

test('a JSON draft of a deleted module does not ask', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness />);
    const nodes = page.locator('.react-flow__node');

    await nodes.nth(1).click();
    await page.getByLabel('Podaci').fill('{ "gredica": ');
    await page
        .getByRole('complementary')
        .getByRole('button', { name: 'Zatvori panel' })
        .click();
    await page.keyboard.press('Backspace');
    await expect(nodes).toHaveCount(1);
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await expect(page.getByText('Spremljeno', { exact: true })).toBeVisible();
    expect(await asksOnClosing(page)).toBe(false);
});

test('a new automation takes no more text while it is being created', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness isNew />);
    const name = page.getByLabel('Naziv');
    const nodes = page.locator('.react-flow__node');
    const answer = () =>
        page.evaluate(() => window.dispatchEvent(new Event('save-answered')));
    /** Clicks at the field like a person, whatever is in its place. */
    const typeAtTheEnd = async (text: string) => {
        await name.click({ force: true });
        await page.keyboard.press('End');
        await page.keyboard.type(text);
    };

    await name.fill('Tjedna bilješka');
    await setServer(page, {
        'save-refused': 'Naziv već postoji.',
        'save-waits': 'yes',
    });
    await page.getByRole('button', { name: 'Kreiraj' }).click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await typeAtTheEnd(' 2');
    await page.keyboard.press('Backspace');
    await answer();

    // Refused, so the form is open again as it was sent.
    await expect(page.getByRole('alert')).toHaveText('Naziv već postoji.');
    await expect(name).toHaveValue('Tjedna bilješka');
    await expect(nodes).toHaveCount(2);
    await typeAtTheEnd(' 3');
    await expect(name).toHaveValue('Tjedna bilješka 3');

    await setServer(page, { 'save-refused': null });
    await page.getByRole('button', { name: 'Kreiraj' }).click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    await typeAtTheEnd(' 4');
    await answer();
    await expect
        .poll(() =>
            page.evaluate(() => document.documentElement.dataset.openedPage),
        )
        .toBe('/admin/automations/8');

    // The page of the new automation is still loading.
    await typeAtTheEnd(' 5');
    await page.keyboard.press('Backspace');
    await waitPastAutosave(page);
    await expect(name).toHaveValue('Tjedna bilješka 3');
    await expect(nodes).toHaveCount(2);
    expect((await savesOf(page)).map(({ name }) => name)).toEqual([
        'create',
        'create',
    ]);
    await page
        .getByRole('complementary')
        .getByRole('button', { name: 'Zatvori panel' })
        .click();
    await nodes.nth(1).click({ force: true });
    await expect(page.getByLabel('Podaci')).toHaveCount(0);
});

test('a new automation without an answer keeps the text and can be sent again', async ({
    mount,
    page,
}) => {
    await mount(<AutomationEditorHarness isNew />);
    const name = page.getByLabel('Naziv');
    const create = page.getByRole('button', { name: 'Kreiraj' });

    await name.fill('Tjedna bilješka');
    await setServer(page, { 'save-breaks': 'yes' });
    await create.click();
    await expect(page.getByRole('alert')).toHaveText(unanswered.manual);
    await expect(name).toHaveValue('Tjedna bilješka');
    expect(await askedOnLeaving(page)).toHaveLength(1);

    await setServer(page, { 'save-breaks': null });
    await create.click();
    await expect
        .poll(() =>
            page.evaluate(() => document.documentElement.dataset.openedPage),
        )
        .toBe('/admin/automations/8');
});
