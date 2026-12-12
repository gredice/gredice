import type { KnowledgeItem, KnowledgeSave } from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { DatabaseCell } from './DatabaseCell';
import { DatabaseWorkspace } from './DatabaseWorkspace';
import { KnowledgeRichEditor } from './KnowledgeRichEditor';
import { KnowledgeContext } from './knowledgeHooks';

const parent: KnowledgeItem = {
    id: 'db',
    kind: 'archive',
    title: 'Sezona',
    version: 4,
    sectionId: 'demo',
    fields: {},
    parentId: null,
    position: 0,
    body: '',
    tags: [],
    updatedAt: new Date(),
    updatedBy: 'test',
    trashedAt: null,
};
const row: KnowledgeItem = {
    ...parent,
    id: 'one',
    parentId: 'db',
    title: 'Sjetva',
    body: 'Bilješke',
    fields: {
        properties: {
            Naziv: 'Sjetva',
            Količina: '3',
            Status: 'Novo',
            Datum: 'April 2, 2026 9:05 PM',
        },
    },
};
const rows = [
    row,
    {
        ...row,
        id: 'two',
        title: 'Sadnja',
        fields: {
            properties: {
                Naziv: 'Sadnja',
                Količina: '10',
                Status: 'Gotovo',
                Datum: '',
            },
        },
    },
];
function store() {
    const saved: KnowledgeSave[] = [];
    const removed: string[] = [];
    return {
        saved,
        removed,
        props: {
            parent,
            initialRows: rows,
            base: '/knowledge' as const,
            canEdit: true,
            today: '2026-04-02',
            relations: [],
            async saveAction(input: KnowledgeSave) {
                saved.push(input);
                return {
                    ok: true as const,
                    item: {
                        ...parent,
                        ...input,
                        version: (input.version ?? 0) + 1,
                        id: input.id ?? 'new',
                    },
                };
            },
            async trashAction(id: string, version: number) {
                removed.push(id);
                return {
                    ok: true as const,
                    item: {
                        ...row,
                        id,
                        version: version + 1,
                        trashedAt: new Date(),
                    },
                };
            },
        },
    };
}

test('editing one property preserves imported values, cancels cleanly and advances the record version', async ({
    mount,
}) => {
    const { saved, props } = store();
    const view = await mount(<DatabaseWorkspace {...props} />);
    const cell = view.getByLabel('Količina · Sjetva', { exact: true });
    await cell.click();
    await cell.fill('8');
    await cell.press('Escape');
    await expect(cell).toHaveText('3');
    expect(saved).toHaveLength(0);
    await cell.click();
    await cell.fill('7');
    await cell.press('Enter');
    await expect(cell).toHaveText('7');
    expect(saved[0]).toMatchObject({
        id: 'one',
        body: 'Bilješke',
        version: 4,
        fields: { properties: { ...row.fields.properties, Količina: '7' } },
    });
    const date = view.getByLabel('Datum · Sjetva', { exact: true });
    await date.click();
    await date.fill('2026-05-03');
    await date.press('Enter');
    await expect.poll(() => saved.length).toBe(2);
    expect(saved[1]).toMatchObject({
        version: 5,
        fields: { properties: { Količina: '7', Datum: '2026-05-03T21:05' } },
    });
    await expect(
        view.getByRole('link', { name: 'Otvori zapis · Sjetva' }),
    ).toHaveAttribute('href', '/knowledge/one');
});

test('schema edits, saved boards, filters and card moves address the correct entity', async ({
    mount,
    page,
}) => {
    const { props, saved } = store();
    const view = await mount(<DatabaseWorkspace {...props} />);
    await view.getByRole('button', { name: '+ Svojstvo' }).click();
    await page.getByLabel('Naziv svojstva').fill('Napomena');
    await page.getByRole('button', { name: 'Spremi svojstvo' }).click();
    await expect(
        view.getByRole('columnheader', { name: /Napomena/ }),
    ).toBeVisible();
    expect(saved[0]).toMatchObject({
        id: 'db',
        version: 4,
        fields: { database: { titleKey: 'Naziv' } },
    });
    await view.getByLabel('Novi prikaz').selectOption('board');
    await view.getByLabel('Naziv prikaza').fill('Napredak');
    await view.getByRole('button', { name: '+ Filtar' }).click();
    await view.getByLabel('Vrijednost', { exact: true }).fill('sjet');
    await view.getByRole('button', { name: 'Spremi za sve' }).click();
    await expect(view.getByRole('button', { name: 'Napredak' })).toBeVisible();
    expect(saved[1].version).toBe(5);
    expect(saved[1].fields.database?.views[1]).toMatchObject({
        group: 'Status',
        filters: [{ key: '', value: 'sjet' }],
    });
    await expect(view.getByRole('link', { name: 'Sadnja' })).toHaveCount(0);
    await view.getByLabel('Status · Sjetva').selectOption('Gotovo');
    await expect(
        view
            .getByRole('region', { name: 'Gotovo' })
            .getByRole('link', { name: 'Sjetva' }),
    ).toBeVisible();
    expect(saved[2]).toMatchObject({
        id: 'one',
        version: 4,
        fields: { properties: { Status: 'Gotovo' } },
    });
    await view.getByRole('button', { name: 'Tablica' }).click();
    await expect(
        view.getByRole('link', { name: 'Otvori zapis · Sadnja' }),
    ).toBeVisible();
});

test('create with properties, trash after confirmation, and duplicate an imported row', async ({
    mount,
    page,
}) => {
    const { props, saved, removed } = store();
    const view = await mount(<DatabaseWorkspace {...props} />);
    await view.getByRole('button', { name: '+ Novi zapis' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Naslov zapisa').fill('Berba');
    await dialog.getByLabel('Status', { exact: true }).selectOption('Gotovo');
    await dialog.getByRole('button', { name: 'Dodaj zapis' }).click();
    await expect(
        view.getByRole('link', { name: 'Otvori zapis · Berba' }),
    ).toBeVisible();
    expect(saved[0]).toMatchObject({
        parentId: 'db',
        fields: { properties: { Naziv: 'Berba', Status: 'Gotovo' } },
    });
    await view.getByLabel('Ukloni · Berba').click();
    expect(removed).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Potvrdi uklanjanje' }).click();
    await expect(
        view.getByRole('link', { name: 'Otvori zapis · Berba' }),
    ).toHaveCount(0);
    expect(removed).toEqual(['new']);
    await view.getByLabel('Dupliciraj · Sjetva').click();
    await expect(
        view.getByRole('link', { name: 'Otvori zapis · Sjetva (kopija)' }),
    ).toBeVisible();
    expect(saved[1]).toMatchObject({
        body: 'Bilješke',
        fields: {
            properties: { Naziv: 'Sjetva (kopija)', Datum: '2026-04-02T21:05' },
        },
    });
});

test('readers can explore local views but cannot modify the database', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 770 });
    const { props, saved } = store();
    const view = await mount(<DatabaseWorkspace {...props} canEdit={false} />);
    await view.getByLabel('Pretraži zapise').fill('sjetva');
    await expect(view.getByRole('link', { name: /Sjetva/ })).toBeVisible();
    await expect(view.getByRole('link', { name: /Sadnja/ })).toHaveCount(0);
    await view.getByLabel('Novi prikaz').selectOption('list');
    await page.getByRole('button', { name: 'Spremi za mene' }).click();
    await expect(view.getByRole('link', { name: /Sjetva/ })).toBeVisible();
    await expect(
        view.getByRole('button', {
            name: /Novi zapis|Spremi za sve|Dodaj zapis|Svojstvo/,
        }),
    ).toHaveCount(0);
    await expect(view.getByRole('link', { name: /Sadnja/ })).toHaveCount(0);
    expect(saved).toHaveLength(0);
});

test('stale rows retain the typed draft and schema updates wait for unsaved page changes', async ({
    mount,
}) => {
    const { saved, props } = store();
    const view = await mount(
        <div>
            <div data-knowledge-draft="db" />
            <DatabaseWorkspace
                {...props}
                saveAction={async () => ({ ok: false, error: 'Druga verzija' })}
            />
        </div>,
    );
    const cell = view.getByLabel('Količina · Sjetva', { exact: true });
    await cell.click();
    await cell.fill('18');
    await cell.press('Enter');
    await expect(view.getByRole('alert')).toHaveText('Druga verzija');
    await expect(cell).toHaveValue('18');
    await cell.press('Escape');
    await view.getByLabel('Novi prikaz').selectOption('list');
    await view.getByRole('button', { name: 'Spremi za sve' }).click();
    await expect(view.getByRole('alert')).toContainText('Najprije spremite');
    expect(saved).toHaveLength(0);
});

test('leaving a non-date cell untouched after retyping the column never clears its value', async ({
    mount,
    page,
}) => {
    const changes: string[] = [];
    const view = await mount(
        <DatabaseCell
            label="Dan"
            column={{ name: 'Dan', key: 'day', type: 'date' }}
            value="nepoznato"
            editable
            onCommit={async (value) => {
                changes.push(value);
                return true;
            }}
        />,
    );
    await view.getByRole('button').click();
    await page.getByLabel('Dan').blur();
    await expect(page.getByRole('button')).toHaveText('nepoznato');
    expect(changes).toHaveLength(0);
});

test('manual database board order survives reload and never writes derived cells', async ({
    mount,
}) => {
    const { saved, props } = store();
    const data = [
        { ...row, position: 1 },
        {
            ...rows[1],
            position: 2,
            fields: {
                properties: { ...rows[1].fields.properties, Status: 'Novo' },
            },
        },
    ];
    const view = await mount(
        <DatabaseWorkspace {...props} initialRows={data} />,
    );
    await view.getByLabel('Novi prikaz').selectOption('board');
    const lane = view.getByRole('region', { name: 'Novo', exact: true });
    await expect(lane.getByRole('link')).toHaveText(['Sjetva', 'Sadnja']);
    await lane.getByTitle('Pomakni gore · Sadnja').click();
    await expect(lane.getByRole('link')).toHaveText(['Sadnja', 'Sjetva']);
    expect(saved[0].fields.boardOrder).toBeTruthy();
    expect(saved[0].fields.properties).toEqual(data[1].fields.properties);
    const latest = { ...data[1], fields: saved[0].fields, version: 5 };
    await view.update(
        <DatabaseWorkspace {...props} initialRows={[data[0], latest]} />,
    );
    await expect(lane.getByRole('link')).toHaveText(['Sadnja', 'Sjetva']);
    await lane
        .getByRole('listitem')
        .last()
        .dragTo(lane.getByRole('listitem').first(), {
            targetPosition: { x: 10, y: 5 },
        });
    await expect(lane.getByRole('link')).toHaveText(['Sjetva', 'Sadnja']);
    expect(saved[1].fields.properties).toEqual(row.fields.properties);
    expect(saved[1].fields.boardOrder).toBeTruthy();
});

test('wide editable tables scroll inside their own container on a phone', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 770 });
    const { props } = store();
    const view = await mount(<DatabaseWorkspace {...props} />);
    await view.getByRole('button', { name: 'Široka tablica' }).click();
    const widths = await view.getByRole('table').evaluate((table) => ({
        page: document.documentElement.scrollWidth,
        container: table.parentElement?.clientWidth ?? 0,
        content: table.parentElement?.scrollWidth ?? 0,
    }));
    expect(widths.page).toBeLessThanOrEqual(390);
    expect(widths.content).toBeGreaterThan(widths.container);
});

test('inline add keeps focus and table cells retain manual order after keyboard moves', async ({
    mount,
}) => {
    const { saved, props } = store();
    const view = await mount(
        <DatabaseWorkspace
            {...props}
            initialRows={rows.map((entry, i) => ({
                ...entry,
                position: i + 1,
            }))}
        />,
    );
    const input = view.getByLabel('Novi redak');
    await input.fill('Sadnice');
    await input.press('Enter');
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    expect(saved[0]).toMatchObject({
        title: 'Sadnice',
        parentId: 'db',
        kind: 'archive',
        fields: { properties: { Naziv: 'Sadnice' } },
    });
    await view.getByTitle('Premjesti redak · Sadnice').press('ArrowUp');
    await expect(view.getByRole('link').nth(1)).toHaveAttribute(
        'href',
        '/knowledge/new',
    );
    expect(saved[1].fields.boardOrder).toBeTruthy();
    expect(saved[1].fields.properties).toEqual({ Naziv: 'Sadnice' });
});

test('column width, context actions, multi-sort chips and nested conditions survive saving a view', async ({
    mount,
    page,
}) => {
    const { saved, props } = store();
    const view = await mount(<DatabaseWorkspace {...props} />);
    await view.getByLabel('Širina stupca · Količina').press('ArrowRight');
    await expect(view.getByLabel('Širina stupca · Količina')).toHaveAttribute(
        'title',
        'Širina · 212 px',
    );
    await view.getByLabel('Izbornik stupca · Količina').click();
    await page.getByRole('menuitem', { name: 'Pomakni udesno' }).click();
    await expect(view.getByRole('columnheader').nth(2)).toContainText(
        'Količina',
    );
    expect(saved).toHaveLength(0);
    await view.getByRole('button', { name: 'Status', exact: true }).click();
    await view
        .getByRole('button', { name: 'Količina', exact: true })
        .click({ modifiers: ['Shift'] });
    const chips = view.getByRole('list', {
        name: 'Primijenjeni filtri i redoslijed',
    });
    await expect(chips).toContainText('1. Status');
    await expect(chips).toContainText('2. Količina');
    await view.getByRole('button', { name: 'Prikaz i filtri' }).click();
    await view
        .getByRole('button', { name: '+ Grupa filtara', exact: true })
        .click();
    const group = view.getByRole('group', { name: 'Grupa', exact: true });
    await group.getByLabel('Vrijednost', { exact: true }).fill('sjet');
    await expect(
        view.getByRole('link', { name: 'Otvori zapis · Sadnja' }),
    ).toHaveCount(0);
    await view.getByRole('button', { name: 'Spremi za sve' }).click();
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0].fields.database?.views[0].layout?.[1]).toEqual({
        key: 'Količina',
        width: 212,
    });
    expect(saved[0].fields.database?.views[0]).toMatchObject({
        sorts: [{ key: 'Status' }, { key: 'Količina' }],
        groups: [{ combine: 'or', filters: [{ value: 'sjet' }] }],
    });
    await chips.getByTitle('Ukloni · (Naslov sadrži sjet)').click();
    await expect(
        view.getByRole('link', { name: 'Otvori zapis · Sadnja' }),
    ).toBeVisible();
});

test('gallery and timeline remain navigable on a compact screen and can be saved as views', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { saved, props } = store();
    const view = await mount(<DatabaseWorkspace {...props} />);
    await view.getByLabel('Novi prikaz').selectOption('gallery');
    await page.getByRole('button', { name: 'Spremi za sve' }).click();
    const gallery = view.getByRole('list', { name: 'Galerija' });
    await expect(gallery.getByRole('link', { name: 'Sjetva' })).toHaveAttribute(
        'href',
        '/knowledge/one',
    );
    await expect(gallery).toContainText('Bilješke');
    await view.getByLabel('Novi prikaz').selectOption('timeline');
    await page.getByRole('button', { name: 'Spremi za sve' }).click();
    const timeline = view.getByRole('region', { name: 'Vremenska crta' });
    await expect(
        timeline.getByRole('link', { name: 'Sjetva', exact: true }),
    ).toHaveAttribute('href', '/knowledge/one');
    await expect(timeline).toContainText('Bez datuma');
    await timeline.getByLabel('Raspon').selectOption('7');
    await expect(timeline.getByTitle(/Novi zapis ·/)).toHaveCount(7);
    await expect.poll(() => saved.length).toBe(2);
    expect(saved[1].fields.database?.views.map((v) => v.type)).toEqual([
        'table',
        'gallery',
        'timeline',
    ]);
    expect(saved[1].fields.database?.views[2].date).toBe('Datum');
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
});

const linked: KnowledgeItem = {
    ...parent,
    fields: {
        database: {
            titleKey: 'Naziv',
            columns: [
                {
                    name: 'Status',
                    key: 'Status',
                    type: 'select',
                    options: ['Novo', 'Gotovo'],
                },
                { name: 'Datum', key: 'Datum', type: 'date' },
            ],
            views: [
                { id: 'table', type: 'table', name: 'Tablica' },
                {
                    id: 'board',
                    type: 'board',
                    name: 'Napredak',
                    group: 'Status',
                },
            ],
        },
    },
};

test('typed filters keep private changes through view switches and restore only for the same actor', async ({
    mount,
    page,
}) => {
    const { props, saved } = store();
    const view = await mount(
        <DatabaseWorkspace {...props} parent={linked} preferenceScope="ana" />,
    );
    const first = view.getByRole('link', { name: /Otvori zapis · Sjetva/ });
    const second = view.getByRole('link', { name: /Otvori zapis · Sadnja/ });
    const add = view.getByRole('button', { name: '+ Filtar', exact: true });
    await view.getByRole('button', { name: 'Prikaz i filtri' }).click();
    await add.click();
    const key = view.getByLabel('Svojstvo filtra 1');
    const value = view.getByLabel('Vrijednost', { exact: true });
    await key.selectOption('Datum');
    await expect(value).toHaveAttribute('type', 'date');
    await value.fill('2026-04-02');
    await expect(first).toHaveCount(1);
    await expect(second).toHaveCount(0);
    await view.getByLabel('Uvjet', { exact: true }).selectOption('today');
    await expect(value).toHaveCount(0);
    await expect(first).toHaveCount(1);
    await key.selectOption('Status');
    await value.selectOption('Gotovo');
    await expect(first).toHaveCount(0);
    await expect(second).toHaveCount(1);
    await view.getByRole('button', { name: 'Napredak' }).click();
    expect(new URL(page.url()).searchParams.get('dbView')).toBe('board');
    await view.getByRole('button', { name: 'Tablica' }).click();
    await expect(first).toHaveCount(0);
    await view.getByRole('button', { name: 'Spremi za mene' }).click();
    expect(page.url()).not.toContain('Gotovo');
    expect(
        await page.evaluate(() => JSON.stringify(localStorage)),
    ).not.toContain('Gotovo');
    await view.update(
        <DatabaseWorkspace {...props} parent={linked} preferenceScope="luka" />,
    );
    await expect(first).toHaveCount(1);
    await view.update(
        <DatabaseWorkspace {...props} parent={linked} preferenceScope="ana" />,
    );
    await expect(first).toHaveCount(0);
    await expect(second).toHaveCount(1);
    expect(saved).toHaveLength(0);
    await page.evaluate(() => {
        history.pushState(null, '', '?dbView=table');
        window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(first).toHaveCount(1);
    await expect(second).toHaveCount(1);
    await expect(
        view.getByRole('button', { name: 'Vrati zajednički prikaz' }),
    ).toHaveCount(0);
    await view.getByRole('button', { name: 'Napredak' }).click();
    await view.getByRole('button', { name: 'Tablica' }).click();
    await expect(first).toHaveCount(0);
    expect(new URL(page.url()).searchParams.has('dbView')).toBe(false);
    await view.getByRole('button', { name: 'Vrati zajednički prikaz' }).click();
    await expect(first).toHaveCount(1);
});

test('two blocks of one database can pin different views without changing the source', async ({
    mount,
    page,
}) => {
    const { props, saved } = store();
    const pins: (string | undefined)[] = [];
    const { href } = new URL(page.url());
    const wrapper = await mount(
        <div>
            <DatabaseWorkspace
                {...props}
                embedded
                parent={linked}
                preferenceScope="ana"
                slot={0}
                pin="table"
                pinView={(id) => {
                    pins.push(id);
                }}
            />
            <DatabaseWorkspace
                {...props}
                embedded
                parent={linked}
                preferenceScope="ana"
                slot={1}
                pin="board"
            />
        </div>,
    );
    const blocks = wrapper.getByRole('region', { name: 'Baza · Sezona' });
    await expect(
        blocks.nth(1).getByRole('region', { name: 'Ploča · Status' }),
    ).toBeVisible();
    await expect(blocks.first().getByRole('table')).toBeVisible();
    await blocks.first().getByRole('button', { name: 'Prikaži sve' }).click();
    await expect(
        blocks.first().getByRole('button', { name: 'Sažmi bazu' }),
    ).toBeVisible();
    await blocks.first().getByRole('button', { name: 'Napredak' }).click();
    await blocks.first().getByLabel('Izbornik prikaza').click();
    await page
        .getByRole('menuitem', { name: 'Prikvači prikaz u ovom bloku' })
        .click();
    await expect.poll(() => pins).toEqual(['board']);
    await blocks.nth(1).getByRole('button', { name: 'Tablica' }).click();
    await expect(
        blocks.first().getByRole('region', { name: 'Ploča · Status' }),
    ).toBeVisible();
    await expect(blocks.nth(1).getByRole('table')).toBeVisible();
    expect(saved).toEqual([]);
    expect(page.url()).toEqual(href);
});

test('mobile filters use a bottom sheet, preserve filtered ordering, and keep the compact list editable via record links', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { props } = store();
    const view = await mount(<DatabaseWorkspace {...props} parent={linked} />);
    await view.getByRole('button', { name: 'Prikaz i filtri' }).click();
    const panel = page.getByRole('dialog', { name: 'Prikaz i filtri' });
    await panel.getByRole('button', { name: '+ Filtar', exact: true }).click();
    await panel.getByLabel('Svojstvo filtra 1').selectOption('Status');
    await panel
        .getByLabel('Vrijednost', { exact: true })
        .selectOption('Gotovo');
    await panel.getByRole('button', { name: 'Prikaži zapise · 1' }).click();
    await expect(view.getByRole('link', { name: /Sadnja/ })).toHaveAttribute(
        'href',
        '/knowledge/two',
    );
    await expect(view.getByRole('link', { name: /Sjetva/ })).toHaveCount(0);
    await expect(page.locator('[data-record-order]')).toHaveAttribute(
        'data-record-order',
        JSON.stringify(['two']),
    );
});

test('pinning an inline database serializes only the selected block', async ({
    mount,
    page,
}) => {
    const { props, saved } = store();
    const id = '2335db47-817b-4ab9-941d-4c28bf7f4914';
    const edits: string[] = [];
    const source = { ...linked, id };
    const link = `[Baza podataka](/knowledge/${id}#database)`;
    const pinned = `[Baza podataka](/knowledge/${id}#database?view=board)`;
    const refs = [{ ...source, isDatabase: true }];
    const editor = await mount(
        <KnowledgeContext.Provider
            value={{
                sectionId: linked.sectionId,
                base: props.base,
                canEdit: true,
                files: [],
                rows: refs,
                today: props.today,
                people: [],
                currentId: 'page',
                activeRecordId: 'one',
                preferenceScope: 'test',
                loadDatabaseAction: async () => ({ parent: source, rows }),
                saveAction: props.saveAction,
                trashAction: props.trashAction,
            }}
        >
            <KnowledgeRichEditor
                rows={refs}
                value={`${link}\n\n${link}`}
                focusOnMount={false}
                upload={async () => ''}
                onParseError={() => {}}
                onChange={(v) => {
                    edits.push(v);
                }}
            />
        </KnowledgeContext.Provider>,
    );
    const blocks = editor.getByRole('region', { name: 'Baza · Sezona' });
    await expect(blocks).toHaveCount(2);
    await blocks.nth(1).getByRole('button', { name: 'Napredak' }).click();
    await blocks.nth(1).getByLabel('Izbornik prikaza').click();
    await page
        .getByRole('menuitem', { name: 'Prikvači prikaz u ovom bloku' })
        .click();
    await expect.poll(() => edits.at(-1)).toContain(`${link}\n\n${pinned}`);
    await expect(blocks.first().getByRole('table')).toBeVisible();
    await expect(
        blocks.nth(1).getByRole('region', { name: 'Ploča · Status' }),
    ).toBeVisible();
    await expect(
        editor.locator('a[href="/knowledge/one"][aria-current="true"]'),
    ).toHaveCount(2);
    await expect(
        editor.locator('a[href="/knowledge/two"][aria-current]'),
    ).toHaveCount(0);
    await expect(
        blocks.first().getByRole('button', { name: 'Ukloni · Sjetva' }),
    ).toBeDisabled();
    await expect(
        blocks.first().getByRole('button', { name: 'Ukloni · Sadnja' }),
    ).toBeEnabled();
    expect(saved).toEqual([]);
});
