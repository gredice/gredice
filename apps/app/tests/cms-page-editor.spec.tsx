import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { CmsPageEditorHarness } from '../playwright/CmsPageEditorHarness';
import {
    askedOnLeaving,
    asksOnClosing,
    expectOnTop,
    loadedVersion,
    type Save,
    savesOf,
    setServer,
    waitPastAutosave,
} from './recordEditor';

const conflictMessage =
    'Ova stranica je u međuvremenu promijenjena. Tvoja promjena nije spremljena. Kopiraj svoj tekst pa osvježi stranicu.';

const unansweredMessage =
    'Nema potvrde da je promjena spremljena. Provjeri internetsku vezu pa pokušaj ponovno.';

function sectionsIn(save: Save | undefined): Record<string, unknown>[] {
    return JSON.parse(String(save?.values.content ?? '[]'));
}

function headersIn(save: Save | undefined) {
    return sectionsIn(save).map(({ header }) => header);
}

/** Lets the server answer a save that a test made wait. */
function answerSave(page: Page) {
    return page.evaluate(() => {
        window.dispatchEvent(new Event('save-answered'));
    });
}

function sectionPanel(page: Page) {
    return page
        .locator('section')
        .filter({ has: page.getByRole('button', { name: 'Sekcija' }) });
}

test.beforeEach(async ({ page }) => {
    await page.route('**/admin/inventory', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Popis zaliha' }),
    );
});

test('an older tab does not save over somebody else and says why', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness state="published" />);
    const title = page.locator('input[name="title"]');

    // A colleague returned the page to draft in another tab.
    await setServer(page, {
        'record-status': 'draft',
        'record-version': '2026-12-26T09:30:00.000Z',
    });
    await title.fill('Jesenska sadnja luka');

    await expect(page.getByRole('alert')).toHaveText(conflictMessage);
    await expect(page.getByText('Spremanje je zaustavljeno.')).toBeVisible();
    await expect(title).toHaveValue('Jesenska sadnja luka');
    const [save] = await savesOf(page);
    expect(save).toMatchObject({ name: 'automatic', version: loadedVersion });
    expect(save?.values).not.toHaveProperty('state');
    expect(save?.values).not.toHaveProperty('publishState');

    await title.fill('Jesenska sadnja češnjaka');
    await waitPastAutosave(page);
    expect(await savesOf(page)).toHaveLength(1);
    await expect(
        page.getByRole('button', { name: 'Vrati u izradu' }),
    ).toBeDisabled();
    await expect(title).toHaveValue('Jesenska sadnja češnjaka');

    expect(await askedOnLeaving(page)).toHaveLength(1);
    await expect(title).toHaveValue('Jesenska sadnja češnjaka');
});

test('a change during a slow save follows it with its version', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const title = page.locator('input[name="title"]');
    await setServer(page, { 'save-waits': 'yes' });

    await title.fill('Prva izmjena');
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await title.fill('Druga izmjena');
    await waitPastAutosave(page);
    expect(await savesOf(page)).toHaveLength(1);

    await setServer(page, { 'save-waits': null });
    await answerSave(page);
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    expect(
        (await savesOf(page)).map(({ values, version }) => [
            values.title,
            version,
        ]),
    ).toEqual([
        ['Prva izmjena', loadedVersion],
        ['Druga izmjena', '2026-12-26T09:00:01.125Z'],
    ]);
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a lost answer ends as a failed save and leaving asks until it is saved', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const title = page.locator('input[name="title"]');
    await setServer(page, { 'save-breaks': 'yes' });

    await title.fill('Bez veze');
    await expect(page.getByText('Spremanje nije uspjelo.')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(
        'Nema potvrde da je promjena spremljena. Provjeri internetsku vezu. Spremanje se ponavlja uz sljedeću izmjenu.',
    );
    expect(await askedOnLeaving(page)).toHaveLength(1);
    await expect(title).toHaveValue('Bez veze');

    await setServer(page, { 'save-breaks': null });
    await title.fill('Opet na vezi');
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await askedOnLeaving(page)).toHaveLength(0);
    await expect(page.getByText('Popis zaliha')).toBeVisible();
});

test('publishing takes its turn and the next automatic save keeps the status', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const title = page.locator('input[name="title"]');
    const noIndex = page.getByLabel('Isključi iz indeksiranja (noindex)');

    await noIndex.check();
    await title.fill('Spremno za objavu');
    await page.getByRole('button', { name: 'Objavi', exact: true }).click();
    await expect(
        page.getByRole('button', { name: 'Vrati u izradu' }),
    ).toBeEnabled();
    await expect(noIndex).toBeChecked();
    await waitPastAutosave(page);
    const [published, ...others] = await savesOf(page);
    expect(published).toMatchObject({
        name: 'publish',
        values: { noIndex: 'on', publishState: 'published' },
        version: loadedVersion,
    });
    expect(others).toEqual([]);

    await title.fill('Izmjena nakon objave');
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    const next = (await savesOf(page))[1];
    expect(next).toMatchObject({
        name: 'automatic',
        values: {
            expectedState: 'published',
            noIndex: 'on',
            title: 'Izmjena nakon objave',
        },
        version: '2026-12-26T09:00:01.125Z',
    });
    expect(next?.values).not.toHaveProperty('publishState');
    await expect(
        page.getByRole('button', { name: 'Vrati u izradu' }),
    ).toBeEnabled();
});

for (const state of ['draft', 'in-review', 'published']) {
    test(`Enter in a field leaves a page in status ${state} alone`, async ({
        mount,
        page,
    }) => {
        await mount(<CmsPageEditorHarness state={state} />);

        await page.locator('input[name="title"]').press('Enter');
        await page.locator('input[name="metaDescription"]').press('Enter');
        await waitPastAutosave(page);

        expect(await savesOf(page)).toEqual([]);
    });
}

test('the reset buttons of the address and the title are saved', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const slug = page.locator('input[name="slug"]');
    const metaTitle = page.locator('input[name="metaTitle"]');

    await slug.fill('moja-adresa');
    await metaTitle.fill('Moj naslov');
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);

    await page.getByRole('button', { name: 'Vrati automatski slug' }).click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    await page
        .getByRole('button', { name: 'Vrati automatski meta naslov' })
        .click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(3);

    expect(
        (await savesOf(page)).map(({ values }) => [
            values.slug,
            values.metaTitle,
        ]),
    ).toEqual([
        ['moja-adresa', 'Moj naslov'],
        ['jesenska-sadnja', 'Moj naslov'],
        ['jesenska-sadnja', 'Jesenska sadnja'],
    ]);
});

test('a refused publish shows why and keeps the text', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    await setServer(page, { 'save-refused': 'Stranica nije spremna.' });

    await page.getByRole('button', { name: 'Objavi', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Stranica nije spremna.');
    await expect(
        page.getByRole('button', { name: 'Objavi', exact: true }),
    ).toBeEnabled();
});

test('a refresh that brings the version of a colleague stops saving', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);

    await setServer(page, { 'record-version': '2026-12-26T09:30:00.000Z' });
    await page.evaluate(() =>
        window.dispatchEvent(new Event('record-refreshed')),
    );
    await expect(page.getByRole('alert')).toHaveText(
        'Ova stranica je u međuvremenu promijenjena. Osvježi stranicu pa pokušaj ponovno.',
    );
    expect(await askedOnLeaving(page)).toHaveLength(0);
    await expect(page.getByText('Popis zaliha')).toBeVisible();
});

test('a stored save whose answer got lost is no conflict for the next one', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const title = page.locator('input[name="title"]');
    await setServer(page, { 'save-answer-lost': 'yes' });

    await title.fill('Prva izmjena');
    await expect(page.getByText('Spremanje nije uspjelo.')).toBeVisible();

    await setServer(page, { 'save-answer-lost': null });
    await title.fill('Druga izmjena');
    await expect.poll(async () => (await savesOf(page)).length).toBe(4);
    expect(
        (await savesOf(page)).map(({ values, version }) => [
            values.title,
            version,
        ]),
    ).toEqual([
        ['Prva izmjena', loadedVersion],
        ['Druga izmjena', loadedVersion],
        ['Prva izmjena', loadedVersion],
        ['Druga izmjena', '2026-12-26T09:00:01.125Z'],
    ]);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await askedOnLeaving(page)).toHaveLength(0);
    await expect(page.getByText('Popis zaliha')).toBeVisible();
});

test('a page published without an answer shows as published after the next save', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const publish = page.getByRole('button', { name: 'Objavi', exact: true });
    await setServer(page, { 'save-answer-lost': 'yes', 'save-waits': 'yes' });

    await publish.click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await answerSave(page);
    await expect(page.getByRole('alert')).toHaveText(unansweredMessage);
    await expect(publish).toBeEnabled();

    // The editor sends the text again by itself and learns the truth.
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    await page.locator('input[name="title"]').fill('Naslov nakon objave');
    await setServer(page, { 'save-answer-lost': null, 'save-waits': null });
    await answerSave(page);
    await expect(
        page.getByRole('button', { name: 'Vrati u izradu' }),
    ).toBeEnabled();
    await expect(publish).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    await expect.poll(async () => (await savesOf(page)).length).toBe(4);
    expect(
        (await savesOf(page)).map(({ name, values, version }) => [
            name,
            values.title,
            version,
        ]),
    ).toEqual([
        ['publish', 'Jesenska sadnja', loadedVersion],
        ['automatic', 'Jesenska sadnja', loadedVersion],
        ['publish', 'Jesenska sadnja', loadedVersion],
        ['automatic', 'Naslov nakon objave', '2026-12-26T09:00:01.125Z'],
    ]);
});

test('a colleague who changed the page after a lost answer is a conflict', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const title = page.locator('input[name="title"]');
    await setServer(page, { 'save-answer-lost': 'yes' });

    await title.fill('Prva izmjena');
    await expect(page.getByText('Spremanje nije uspjelo.')).toBeVisible();

    await setServer(page, {
        'record-version': '2026-12-26T09:30:00.000Z',
        'save-answer-lost': null,
    });
    await title.fill('Druga izmjena');
    await expect(
        page.getByRole('alert').filter({ hasText: conflictMessage }),
    ).toBeVisible();
    await expect(title).toHaveValue('Druga izmjena');
    expect(await savesOf(page)).toHaveLength(3);
});

test('a colleague after a lost publish leaves only the conflict on screen', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const publish = page.getByRole('button', { name: 'Objavi', exact: true });
    await setServer(page, { 'save-answer-lost': 'yes', 'save-waits': 'yes' });

    await publish.click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await answerSave(page);
    await expect(page.getByRole('alert')).toHaveText(unansweredMessage);

    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    await setServer(page, {
        'record-version': '2026-12-26T09:30:00.000Z',
        'save-answer-lost': null,
        'save-waits': null,
    });
    await answerSave(page);
    await expect(page.getByRole('alert')).toHaveText(conflictMessage);
    await expect(publish).toBeDisabled();
});

test('a click on a check, a dropped tag and a cancelled picture save nothing', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const tag = page.getByLabel('Tagovi', { exact: true });

    await page.getByRole('button', { name: 'Prikaži provjere' }).click();
    await page.getByText('Meta naslov je upisan.').click();
    await tag.pressSequentially('v');
    await tag.press('Backspace');
    await page.getByRole('button', { name: 'Dodaj sliku' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Naslovna slika' });
    await dialog
        .locator('input[type=file]')
        .first()
        .setInputFiles({
            name: 'vrt.png',
            mimeType: 'image/png',
            buffer: Buffer.from('slika'),
        });
    await expect(dialog.getByText('Odabrana je jedna slika.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await waitPastAutosave(page);
    expect(await savesOf(page)).toEqual([]);

    await tag.pressSequentially('Vrt');
    await tag.press('Enter');
    await expect
        .poll(async () =>
            (await savesOf(page)).map(({ values }) => values.tags),
        )
        .toEqual(['Vrt']);
});

test('the kind of content is saved only when it changes', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const kind = page.getByRole('combobox', { name: 'Vrsta sadržaja' });

    await kind.click();
    await page.getByRole('option', { name: 'Stranica' }).click();
    await waitPastAutosave(page);
    expect(await savesOf(page)).toEqual([]);

    await kind.click();
    await page.getByRole('option', { name: 'Changelog zapis' }).click();
    await expect
        .poll(async () =>
            (await savesOf(page)).map(({ values }) => values.contentKind),
        )
        .toEqual(['changelog']);
});

test('text that is not made of sections survives a look at the visual editor', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness content="<p>Stari tekst</p>" />);
    const content = page.locator('input[name="content"]');
    const visualEditor = page.getByRole('button', { name: 'Vizualni editor' });
    const rawEditor = page.getByRole('button', { name: 'JSON fallback' });

    await visualEditor.click();
    await rawEditor.click();
    await waitPastAutosave(page);
    await expect(content).toHaveValue('<p>Stari tekst</p>');
    expect(await savesOf(page)).toEqual([]);

    await page.locator('textarea').first().fill('<p>Novi tekst</p>');
    await visualEditor.click();
    await expect(content).toHaveValue('<p>Novi tekst</p>');
    await expect
        .poll(async () =>
            (await savesOf(page)).map(({ values }) => values.content),
        )
        .toEqual(['<p>Novi tekst</p>']);
});

test('searching and looking at sections saves nothing', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);

    await page.getByRole('button', { name: 'Dodaj sekciju' }).click();
    await page.getByPlaceholder('Pretraži sekcije').fill('faq');
    await expect(
        page.getByRole('button', { name: /^Dodaj sekciju: FAQ lista/ }),
    ).not.toHaveCount(0);
    await expect(
        page.getByRole('button', { name: /^Dodaj sekciju: Koraci/ }),
    ).toHaveCount(0);
    await waitPastAutosave(page);
    await page.getByRole('button', { name: '3. Zaglavlje stranice' }).click();
    await page.getByRole('button', { name: 'JSON fallback' }).click();
    await page.getByRole('button', { name: 'Vizualni editor' }).click();
    await page.getByRole('button', { name: '2. Napomena' }).click();
    await waitPastAutosave(page);
    expect(await savesOf(page)).toEqual([]);

    await sectionPanel(page).getByLabel(/^Opis/).fill('Drugi, dopunjen');
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    expect(sectionsIn((await savesOf(page))[0])).toEqual([
        { component: 'TextBlock', header: 'Uvod', description: 'Prvi tekst' },
        {
            component: 'CalloutBlock',
            header: 'Savjet',
            description: 'Drugi, dopunjen',
        },
        { component: 'PageHeader', header: 'Kraj', description: 'Treći' },
    ]);
});

for (const { kind, markdown, saved } of [
    {
        // The editor writes lists and emphasis with stars.
        kind: 'in another spelling',
        markdown: '- mrkva\n\nRajčica voli _sunce_ i vodu',
        saved: '* mrkva\n\nRajčica voli *sunce* i vodu!',
    },
    {
        // Here the editor adds an empty line by itself.
        kind: 'with a rule at the end',
        markdown: 'Rajčica\n\n---',
        saved: 'Rajčica\n\n***\n\n!',
    },
    { kind: 'in plain words', markdown: 'Rajčica', saved: 'Rajčica!' },
    { kind: 'without a word', markdown: '', saved: '!' },
]) {
    test(`Markdown ${kind} is saved after the first letter, not before`, async ({
        mount,
        page,
    }) => {
        const other = { component: 'TextBlock', header: 'Kraj' };
        await mount(
            <CmsPageEditorHarness
                sections={[{ component: 'MarkdownBlock', markdown }, other]}
            />,
        );
        const editor = page.getByRole('textbox', { name: 'editable markdown' });

        await expect(editor).toBeVisible();
        await waitPastAutosave(page);
        await page.getByRole('button', { name: '2. Tekstualni blok' }).click();
        await expect(editor).toHaveCount(0);
        await page.getByRole('button', { name: '1. Markdown' }).click();
        // Below the text, so the caret comes to its end.
        await editor.click();
        await waitPastAutosave(page);
        expect(await savesOf(page)).toEqual([]);

        await page.keyboard.type('!');
        await expect.poll(async () => (await savesOf(page)).length).toBe(1);
        expect(sectionsIn((await savesOf(page))[0])).toEqual([
            { component: 'MarkdownBlock', markdown: saved },
            other,
        ]);
    });
}

test('list items without an id are saved with one after a change, not before', async ({
    mount,
    page,
}) => {
    await mount(
        <CmsPageEditorHarness
            sections={[
                {
                    component: 'Faq1',
                    header: 'Pitanja',
                    features: [
                        { header: 'Kada?', description: 'U jesen' },
                        { header: 'Kako?', description: 'Plitko' },
                    ],
                },
                {
                    component: 'Footer1',
                    features: [{ header: 'Vrt', ctas: [{ label: 'Biljke' }] }],
                },
            ]}
        />,
    );
    const answer = sectionPanel(page).getByLabel('Odgovor').first();

    await expect(answer).toHaveValue('U jesen');
    await page.getByRole('button', { name: '2. Footer linkovi' }).click();
    await waitPastAutosave(page);
    await page.getByRole('button', { name: '1. FAQ lista' }).click();
    await waitPastAutosave(page);
    expect(await savesOf(page)).toEqual([]);

    await answer.pressSequentially('Najbolje ');
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    expect(sectionsIn((await savesOf(page))[0])).toMatchObject([
        {
            component: 'Faq1',
            header: 'Pitanja',
            features: [
                {
                    id: 'features-1',
                    header: 'Kada?',
                    description: 'Najbolje U jesen',
                },
                { id: 'features-2', header: 'Kako?', description: 'Plitko' },
            ],
        },
        {
            component: 'Footer1',
            features: [
                {
                    id: 'features-1',
                    header: 'Vrt',
                    ctas: [{ id: 'ctas-1', label: 'Biljke' }],
                },
            ],
        },
    ]);
});

test('a removed section comes back to its place after the save', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const panel = sectionPanel(page);
    const undo = page.getByRole('button', { name: 'Poništi' });

    await page.getByRole('button', { name: '2. Napomena' }).click();
    await panel.getByRole('button', { name: 'Ukloni sekciju' }).click();
    await expect(
        page.getByRole('status').filter({ hasText: 'Sekcija je uklonjena.' }),
    ).toBeVisible();
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    expect(headersIn((await savesOf(page))[0])).toEqual(['Uvod', 'Kraj']);

    await undo.click();
    await expect(undo).toHaveCount(0);
    await expect(panel.getByLabel('Naslov')).toHaveValue('Savjet');
    await expect(panel.getByLabel(/^Opis/)).toHaveValue('Drugi');
    await expect.poll(async () => (await savesOf(page)).length).toBe(2);
    expect(headersIn((await savesOf(page))[1])).toEqual([
        'Uvod',
        'Savjet',
        'Kraj',
    ]);
});

test('a section taken back while its removal is saved is stored again', async ({
    mount,
    page,
}) => {
    const component = await mount(<CmsPageEditorHarness state="published" />);

    await setServer(page, { 'save-waits': 'yes' });
    await page.getByRole('button', { name: '2. Napomena' }).click();
    await sectionPanel(page)
        .getByRole('button', { name: 'Ukloni sekciju' })
        .click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await page.getByRole('button', { name: 'Poništi' }).click();
    // What is on screen is stored, but the removal is still on its way.
    expect(await asksOnClosing(page)).toBe(true);

    await component.unmount();
    await setServer(page, { 'save-waits': null });
    await answerSave(page);
    await expect
        .poll(async () => (await savesOf(page)).map(headersIn))
        .toEqual([
            ['Uvod', 'Kraj'],
            ['Uvod', 'Savjet', 'Kraj'],
        ]);
});

test('a section taken back while its removal waits for the publish stays', async ({
    mount,
    page,
}) => {
    const component = await mount(<CmsPageEditorHarness />);

    await setServer(page, { 'save-waits': 'yes' });
    await page.getByRole('button', { name: 'Objavi', exact: true }).click();
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await page.getByRole('button', { name: '2. Napomena' }).click();
    await sectionPanel(page)
        .getByRole('button', { name: 'Ukloni sekciju' })
        .click();
    await waitPastAutosave(page);
    await page.getByRole('button', { name: 'Poništi' }).click();

    await component.unmount();
    await setServer(page, { 'save-waits': null });
    await answerSave(page);
    await waitPastAutosave(page);
    for (const save of await savesOf(page)) {
        expect(headersIn(save)).toEqual(['Uvod', 'Savjet', 'Kraj']);
    }
});

test('undo works after the last section and after others moved', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const panel = sectionPanel(page);
    const remove = panel.getByRole('button', { name: 'Ukloni sekciju' });
    const undo = page.getByRole('button', { name: 'Poništi' });

    await page.getByRole('button', { name: '3. Zaglavlje stranice' }).click();
    await remove.click();
    await page.getByRole('button', { name: '2. Napomena' }).click();
    await panel.getByRole('button', { name: 'Pomakni sekciju gore' }).click();
    await undo.click();
    await expect
        .poll(async () => headersIn((await savesOf(page)).at(-1)))
        .toEqual(['Savjet', 'Uvod', 'Kraj']);

    // Only the last removed section can come back, also to an empty page.
    await page.getByRole('button', { name: '1. Napomena' }).click();
    await remove.click();
    await remove.click();
    await remove.click();
    await expect(page.getByText('Stranica još nema sekcija.')).toBeVisible();
    await undo.click();
    await expect
        .poll(async () => headersIn((await savesOf(page)).at(-1)))
        .toEqual(['Kraj']);
});

test('the undo shows even when the section panel is folded', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness />);
    const panel = sectionPanel(page);

    await panel.getByRole('button', { name: 'Sekcija', exact: true }).click();
    await panel.getByRole('button', { name: 'Ukloni sekciju' }).click();
    await expect(page.getByRole('button', { name: 'Poništi' })).toBeVisible();
});

test('a wrong address in a folded section panel comes into view', async ({
    mount,
    page,
}) => {
    await mount(
        <CmsPageEditorHarness
            sections={[
                {
                    component: 'PageHeader',
                    header: 'Uvod',
                    description: 'Prvi tekst',
                    assetUrl: 'slika',
                },
            ]}
        />,
    );
    const address = page.getByLabel('URL slike');

    await sectionPanel(page)
        .getByRole('button', { name: 'Sekcija', exact: true })
        .click();
    await expect(address).toBeHidden();
    await page.getByRole('button', { name: 'Objavi' }).click();
    await expect(address).toBeFocused();
    expect(await savesOf(page)).toEqual([]);
});

test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 667 } });

    test('a conflict is in view wherever the form is scrolled', async ({
        mount,
        page,
    }) => {
        await mount(<CmsPageEditorHarness />);
        await setServer(page, {
            'record-version': '2026-12-26T09:30:00.000Z',
        });

        await page.getByLabel('Meta opis').fill('Novi opis');
        const conflict = page.getByRole('alert');
        await expect(conflict).toHaveText(conflictMessage);
        await expectOnTop(conflict);
        await page.getByRole('button', { name: 'Objavi' }).focus();
        await expectOnTop(conflict);
        await page.locator('input[name="title"]').scrollIntoViewIfNeeded();
        await expectOnTop(conflict);
    });

    test('the undo appears next to the pressed button', async ({
        mount,
        page,
    }) => {
        await mount(<CmsPageEditorHarness />);
        const remove = page.getByRole('button', { name: 'Ukloni sekciju' });

        // The button is at the very top of the screen when it is pressed.
        await remove.evaluate((button) =>
            button.scrollIntoView({ block: 'start' }),
        );
        await remove.click();
        await expectOnTop(page.getByRole('button', { name: 'Poništi' }));
    });
});

test.describe('the publication date in Zagreb', () => {
    test.use({ timezoneId: 'Europe/Zagreb' });

    test('shows and sends the exact moment', async ({ mount, page }) => {
        await mount(
            <CmsPageEditorHarness
                publishedAt="2026-12-28T07:00:12.345Z"
                state="published"
            />,
        );
        const field = page.getByLabel('Datum objave');
        await expect(field).toHaveValue('2026-12-28T08:00');

        await page.locator('input[name="title"]').fill('Samo naslov');
        await expect.poll(async () => (await savesOf(page)).length).toBe(1);
        expect((await savesOf(page))[0]?.values.publishedAt).toBe(
            '2026-12-28T07:00:12.345Z',
        );

        await field.fill('2027-07-01T08:00');
        await expect.poll(async () => (await savesOf(page)).length).toBe(2);
        expect((await savesOf(page))[1]?.values.publishedAt).toBe(
            '2027-07-01T06:00:00.000Z',
        );
        await expect(field).toHaveValue('2027-07-01T08:00');
    });

    test('says that a published page keeps its date', async ({
        mount,
        page,
    }) => {
        await mount(
            <CmsPageEditorHarness
                publishedAt="2026-12-28T07:00:12.345Z"
                state="published"
            />,
        );
        const hint = page.getByText(
            'Objavljena stranica uvijek ima datum. Prazno polje ostavlja spremljeni.',
        );

        await expect(hint).toBeVisible();
        await page.getByRole('button', { name: 'Vrati u izradu' }).click();
        await expect(
            page.getByRole('button', { name: 'Objavi', exact: true }),
        ).toBeVisible();
        await expect(hint).toHaveCount(0);
    });

    test('publishing waits until the date is finished', async ({
        mount,
        page,
    }) => {
        await mount(
            <CmsPageEditorHarness publishedAt="2026-12-28T07:00:12.345Z" />,
        );
        const field = page.getByLabel('Datum objave');

        // Takes away one part of the date.
        await field.press('Backspace');
        for (const name of ['Označi za pregled', 'Objavi']) {
            await page.getByRole('button', { name, exact: true }).click();
            await expect(field).toBeFocused();
        }
        await waitPastAutosave(page);
        expect((await savesOf(page)).map(({ name }) => name)).not.toContain(
            'publish',
        );

        await field.fill('2027-01-10T08:00');
        await page.getByRole('button', { name: 'Objavi', exact: true }).click();
        await expect(
            page.getByRole('button', { name: 'Vrati u izradu' }),
        ).toBeEnabled();
        expect(
            (await savesOf(page)).find(({ name }) => name === 'publish')
                ?.values,
        ).toMatchObject({
            publishState: 'published',
            publishedAt: '2027-01-10T07:00:00.000Z',
        });
    });

    test('a date emptied part by part is saved as empty', async ({
        mount,
        page,
    }) => {
        await mount(
            <CmsPageEditorHarness publishedAt="2026-12-28T07:00:12.345Z" />,
        );
        const field = page.getByLabel('Datum objave');
        const savedDate = async () =>
            (await savesOf(page)).at(-1)?.values.publishedAt;

        await field.press('Backspace');
        await waitPastAutosave(page);
        expect(await savesOf(page)).toEqual([]);
        // The browser reports no change for the other parts.
        for (let part = 0; part < 5; part += 1) {
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Backspace');
        }
        await page.keyboard.press('Tab');
        await expect.poll(savedDate).toBe('');
    });

    test('a new page waits until the date is finished too', async ({
        mount,
        page,
    }) => {
        await mount(<CmsPageEditorHarness isNew />);
        const field = page.getByLabel('Datum objave');
        const create = page.getByRole('button', {
            name: 'Kreiraj',
            exact: true,
        });

        await page.locator('input[name="title"]').fill('Zimska sadnja');
        // Only the first part of the date.
        await field.press('1');
        await create.click();
        await expect(field).toBeFocused();

        // Folded away, the field could not say why nothing happens.
        await page.getByRole('button', { name: 'Sakrij panele' }).click();
        await page.getByRole('button', { name: 'Prikaži panele' }).focus();
        await create.click();
        await expect(
            page.getByRole('button', { name: 'Sakrij panele' }),
        ).toBeVisible();
        await expect(field).toBeFocused();

        await page
            .getByRole('button', { name: 'Stranica', exact: true })
            .click();
        await expect(field).toBeHidden();
        await create.click();
        await expect(field).toBeFocused();
        expect(await savesOf(page)).toEqual([]);
    });

    test('a new page keeps the date and noindex after a look at its JSON', async ({
        mount,
        page,
    }) => {
        await mount(<CmsPageEditorHarness isNew />);
        const field = page.getByLabel('Datum objave');
        const noIndex = page.getByLabel('Isključi iz indeksiranja');

        await page.locator('input[name="title"]').fill('Zimska sadnja');
        await field.fill('2027-01-10T08:00');
        await noIndex.check();
        await page.getByRole('button', { name: 'JSON fallback' }).click();
        await expect(field).toHaveValue('2027-01-10T08:00');
        await expect(noIndex).toBeChecked();
        await page.getByRole('button', { name: 'Vizualni editor' }).click();
        await expect(field).toHaveValue('2027-01-10T08:00');
        await expect(noIndex).toBeChecked();

        await setServer(page, { 'save-waits': 'yes' });
        await page
            .getByRole('button', { name: 'Kreiraj', exact: true })
            .click();
        await expect.poll(async () => (await savesOf(page)).length).toBe(1);
        expect((await savesOf(page))[0]?.values).toMatchObject({
            noIndex: 'on',
            publishedAt: '2027-01-10T07:00:00.000Z',
            title: 'Zimska sadnja',
        });
    });

    for (const { kind, message, server } of [
        {
            kind: 'the server refused',
            message: 'Adresa je zauzeta.',
            server: { 'save-refused': 'Adresa je zauzeta.' },
        },
        {
            kind: 'got no answer',
            message: unansweredMessage,
            server: { 'save-answer-lost': 'yes' },
        },
    ]) {
        test(`a new page that ${kind} keeps everything typed`, async ({
            mount,
            page,
        }) => {
            await mount(<CmsPageEditorHarness isNew />);
            const title = page.locator('input[name="title"]');
            const field = page.getByLabel('Datum objave');
            const create = page.getByRole('button', {
                name: 'Kreiraj',
                exact: true,
            });

            await title.fill('Zimska sadnja');
            await field.fill('2027-01-10T08:00');
            await page.getByLabel('Isključi iz indeksiranja').check();
            await setServer(page, server);
            await create.click();
            await expect(page.getByRole('alert')).toHaveText(message);
            await expect(title).toHaveValue('Zimska sadnja');
            await expect(field).toHaveValue('2027-01-10T08:00');
            // A click only gets through when the form is open again.
            await title.click();
            await title.fill('Zimska sadnja luka');

            await setServer(page, {
                'save-answer-lost': null,
                'save-refused': null,
                'save-waits': 'yes',
            });
            await create.click();
            await expect.poll(async () => (await savesOf(page)).length).toBe(2);
            expect((await savesOf(page))[1]?.values).toMatchObject({
                noIndex: 'on',
                publishedAt: '2027-01-10T07:00:00.000Z',
                title: 'Zimska sadnja luka',
            });
        });
    }
});

test('a new page takes no more text while it is being created', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness isNew />);
    const title = page.locator('input[name="title"]');
    await setServer(page, { 'save-waits': 'yes' });

    await title.fill('Zimska sadnja');
    await title.press('Enter');
    await expect.poll(async () => (await savesOf(page)).length).toBe(1);
    await expect(page.getByRole('button', { name: /Kreiraj$/ })).toBeDisabled();
    await page.keyboard.type(' luka');
    const box = await title.boundingBox();
    await page.mouse.click((box?.x ?? 0) + 20, (box?.y ?? 0) + 10);
    await page.keyboard.type(' luka');
    await expect(title).toHaveValue('Zimska sadnja');
});

test('Enter in the section search does not create a new page', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness isNew />);
    const search = page.getByPlaceholder('Pretraži sekcije');

    await page.locator('input[name="title"]').fill('Zimska sadnja');
    await page.getByRole('button', { name: 'Dodaj sekciju' }).click();
    await search.fill('faq');
    await search.press('Enter');
    await waitPastAutosave(page);
    expect(await savesOf(page)).toEqual([]);
    await expect(search).toHaveValue('faq');
});

test('leaving a new page asks, staying keeps the text', async ({
    mount,
    page,
}) => {
    await mount(<CmsPageEditorHarness isNew />);
    const title = page.locator('input[name="title"]');

    await title.fill('Zimska sadnja');
    expect(await askedOnLeaving(page)).toEqual([
        'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?',
    ]);
    await expect(title).toHaveValue('Zimska sadnja');

    await setServer(page, { 'save-refused': 'Adresa je zauzeta.' });
    await page.getByRole('button', { name: 'Kreiraj', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Adresa je zauzeta.');
    expect(await askedOnLeaving(page)).toHaveLength(1);
    expect(await askedOnLeaving(page, 'leave')).toHaveLength(1);
    await expect(page.getByText('Popis zaliha')).toBeVisible();
});

test('leaving an untouched new page does not ask', async ({ mount, page }) => {
    await mount(<CmsPageEditorHarness isNew />);

    expect(await askedOnLeaving(page)).toHaveLength(0);
    await expect(page.getByText('Popis zaliha')).toBeVisible();
});

test('creating a page opens it without a question', async ({ mount, page }) => {
    await page.route('**/admin/cms/pages/12/edit', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Otvorena stranica' }),
    );
    const prompts: string[] = [];
    page.on('dialog', async (dialog) => {
        prompts.push(dialog.message());
        await dialog.accept();
    });
    await mount(<CmsPageEditorHarness isNew />);

    await page.locator('input[name="title"]').fill('Zimska sadnja');
    await page.getByRole('button', { name: 'Kreiraj', exact: true }).click();
    await expect(page.getByText('Otvorena stranica')).toBeVisible();
    expect(prompts).toEqual([]);
});
