import type { KnowledgeItem, KnowledgeSave } from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { ProjectWorkspace } from './ProjectWorkspace';

const sample: KnowledgeItem = {
    id: 'one',
    version: 7,
    sectionId: 'alpha',
    parentId: null,
    position: 1,
    kind: 'project',
    title: 'Vrećice',
    body: 'Provjeriti',
    tags: [],
    fields: {
        status: 'in-progress',
        priority: 'medium',
        category: 'Dostava',
        dueDate: '2026-03-26',
        owner: 'Luka',
        properties: { Budget: '10' },
    },
    trashedAt: null,
    updatedAt: new Date(),
    updatedBy: 'Luka',
};

const props = {
    items: [
        sample,
        {
            ...sample,
            id: 'two',
            parentId: 'one',
            title: 'Ponuda',
            fields: { status: 'done' },
        },
    ],
    sections: [
        {
            id: 'alpha',
            name: 'Projekti',
            canEdit: true,
            canManage: false,
            restricted: false,
        },
    ],
    today: '2026-04-04',
    async save(input: KnowledgeSave) {
        return { ok: true as const, item: { ...sample, ...input } };
    },
    async trash() {
        return { ok: true as const, item: sample };
    },
    refresh() {},
};

test('switches board and list, filters by category, preserves a matching child and links its document', async ({
    mount,
    page,
}) => {
    await mount(<ProjectWorkspace {...props} />);
    const project = page.getByRole('region', { name: 'U tijeku' });
    await expect(project.getByText('1/1 podzadataka')).toBeVisible();
    await expect(project.getByText(/Kasni/)).toBeVisible();
    await page.getByRole('button', { name: 'Popis' }).click();
    await page.getByRole('button', { name: 'Filtri', exact: true }).click();
    await page.getByRole('combobox', { name: 'Kategorija' }).click();
    await page.getByRole('option', { name: 'Dostava' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'Očisti filtre' }).click();
    await page.getByRole('searchbox').fill('vrecice ponuda');
    const row = page.getByRole('listitem');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Vrećice');
    await expect(row.getByRole('link', { name: 'Ponuda' })).toHaveAttribute(
        'href',
        '/admin/knowledge/two',
    );
});

test('saves edits and nested tasks with the expected version and existing properties', async ({
    mount,
    page,
}) => {
    const saves: KnowledgeSave[] = [];
    await mount(
        <ProjectWorkspace
            {...props}
            save={async (input) => {
                saves.push(input);
                return props.save(input);
            }}
        />,
    );
    await page.getByRole('button', { name: 'Uredi · Vrećice' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('button', { name: 'U koš' })).toHaveCount(0);
    await modal.getByLabel('Zadužena osoba').fill('Eva');
    await modal.getByLabel('Opis (Markdown)').fill('**Upute**');
    await modal.getByRole('button', { name: 'Spremi' }).click();
    await expect(modal).toHaveCount(0);
    expect(saves[0]).toMatchObject({
        id: 'one',
        version: 7,
        body: '**Upute**',
        fields: { ...sample.fields, owner: 'Eva' },
    });
    await page
        .getByRole('button', { name: 'Dodaj podzadatak · Ponuda' })
        .click();
    await modal.getByLabel('Naziv').fill('Potvrda');
    await modal.getByRole('button', { name: 'Spremi' }).click();
    await expect(modal).toHaveCount(0);
    expect(saves[1]).toMatchObject({
        title: 'Potvrda',
        parentId: 'two',
        fields: { status: 'todo' },
    });
});

test('handles drag and accessible status controls and keeps rejected edits on screen', async ({
    mount,
    page,
}) => {
    const saves: KnowledgeSave[] = [];
    await mount(
        <ProjectWorkspace
            {...props}
            save={async (input) => {
                saves.push(input);
                return { ok: false, error: 'Neuspjela izmjena.' };
            }}
        />,
    );
    const task = page
        .getByRole('region', { name: 'U tijeku' })
        .getByRole('listitem');
    await task.dragTo(page.getByRole('region', { name: 'Ideja' }));
    await expect(page.getByRole('alert')).toHaveText('Neuspjela izmjena.');
    expect(saves[0]).toMatchObject({
        id: 'one',
        version: 7,
        fields: { status: 'idea' },
    });
    await task.getByRole('combobox').selectOption('done');
    await expect.poll(() => saves.length).toBe(2);
    expect(saves[1].fields.status).toBe('done');
    await task.getByRole('button', { name: 'Uredi · Vrećice' }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Naziv').fill('Dopuna');
    await modal.getByRole('button', { name: 'Spremi' }).click();
    await expect(modal.getByRole('alert')).toHaveText('Neuspjela izmjena.');
    await expect(modal.getByLabel('Naziv')).toHaveValue('Dopuna');
});

for (const [screen, width, height] of [
    ['a computer', 1280, 720],
    ['a phone', 360, 740],
] as const) {
    test(`closing a changed task on ${screen} asks first, and staying keeps the text`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height });
        const saves: KnowledgeSave[] = [];
        await mount(
            <ProjectWorkspace
                {...props}
                save={async (input) => {
                    saves.push(input);
                    return props.save(input);
                }}
            />,
        );
        await page.getByRole('button', { name: 'Uredi · Vrećice' }).click();
        const modal = page.getByRole('dialog', { name: 'Uredi zadatak' });
        const question = page.getByRole('alertdialog', {
            name: 'Odbaciti nespremljene promjene?',
        });
        const name = modal.getByLabel('Naziv');
        await name.fill('Vrećice za dostavu');

        const waysToClose = [
            () => page.mouse.click(width / 2, 5),
            () => page.keyboard.press('Escape'),
            () => modal.getByRole('button', { name: 'Odustani' }).click(),
        ];
        for (const close of waysToClose) {
            await close();
            await question.getByRole('button', { name: 'Odustani' }).click();
            await expect(question).toHaveCount(0);
            await expect(name).toHaveValue('Vrećice za dostavu');
        }

        await page.keyboard.press('Escape');
        await question
            .getByRole('button', { name: 'Odbaci', exact: true })
            .click();
        await expect(modal).toHaveCount(0);
        expect(saves).toEqual([]);

        await page.getByRole('button', { name: 'Uredi · Vrećice' }).click();
        await expect(name).toHaveValue('Vrećice');
    });

    test(`an untouched task on ${screen} closes at once`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height });
        await mount(<ProjectWorkspace {...props} />);
        const modal = page.getByRole('dialog', { name: 'Uredi zadatak' });
        const waysToClose = [
            () => page.mouse.click(width / 2, 5),
            () => page.keyboard.press('Escape'),
            () => modal.getByRole('button', { name: 'Odustani' }).click(),
        ];
        for (const close of waysToClose) {
            await page.getByRole('button', { name: 'Uredi · Vrećice' }).click();
            await modal.getByLabel('Naziv').click();
            await close();
            await expect(modal).toHaveCount(0);
            await expect(page.getByRole('alertdialog')).toHaveCount(0);
        }
    });
}

test('a picked value counts as a change, searching for one does not', async ({
    mount,
    page,
}) => {
    const others = Array.from({ length: 6 }, (_, index) => ({
        ...sample,
        id: `other-${index}`,
        title: `Zadatak ${index}`,
    }));
    await mount(
        <ProjectWorkspace {...props} items={[...props.items, ...others]} />,
    );
    const modal = page.getByRole('dialog', { name: 'Uredi zadatak' });
    const question = page.getByRole('alertdialog', {
        name: 'Odbaciti nespremljene promjene?',
    });
    const parent = modal.getByRole('combobox', { name: 'Nadređeni zadatak' });

    await page.getByRole('button', { name: 'Uredi · Ponuda' }).click();
    await parent.click();
    await page.getByPlaceholder('Pretraži opcije...').fill('3');
    await expect(page.getByRole('option')).toHaveCount(1);
    // The first Escape empties the search, the second closes the list.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('option')).toHaveCount(0);
    await modal.getByRole('button', { name: 'Zatvori' }).click();
    await expect(modal).toHaveCount(0);

    for (const [label, option] of [
        ['Nadređeni zadatak', 'Zadatak 3'],
        ['Status', 'Ideja'],
        ['Prioritet', 'Visok'],
    ]) {
        await page.getByRole('button', { name: 'Uredi · Ponuda' }).click();
        await modal.getByRole('combobox', { name: label }).click();
        await page.getByRole('option', { name: option }).click();
        await modal.getByRole('button', { name: 'Zatvori' }).click();
        await question
            .getByRole('button', { name: 'Odbaci', exact: true })
            .click();
        await expect(modal).toHaveCount(0);
    }
});

test('a link inside a changed task asks before the page is left', async ({
    mount,
    page,
}) => {
    await mount(<ProjectWorkspace {...props} />);
    const location = page.url();
    const questions: string[] = [];
    page.on('dialog', async (dialog) => {
        questions.push(dialog.message());
        await dialog.dismiss();
    });
    await page.getByRole('button', { name: 'Uredi · Vrećice' }).click();
    const modal = page.getByRole('dialog', { name: 'Uredi zadatak' });
    await modal.getByLabel('Opis (Markdown)').fill('Provjeriti do petka');
    await modal.getByRole('link', { name: 'Dokumentacija i privitci' }).click();
    expect(questions).toHaveLength(1);
    expect(page.url()).toBe(location);
    await expect(modal.getByLabel('Opis (Markdown)')).toHaveValue(
        'Provjeriti do petka',
    );
});

test('read-only sections offer no mutations and keep their board usable on phones', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mount(
        <ProjectWorkspace
            {...props}
            sections={[{ ...props.sections[0], canEdit: false }]}
        />,
    );
    await expect(
        page.getByRole('button', { name: /Novi projekt|Uredi|Dodaj/ }),
    ).toHaveCount(0);
    await expect(page.getByRole('listitem').getByRole('combobox')).toHaveCount(
        0,
    );
    await expect(page.getByRole('link', { name: 'Vrećice' })).toBeVisible();
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
});

test('creates a project in the selected column, edits on mobile, then trashes only a leaf with its original version', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const saves: KnowledgeSave[] = [];
    const deleted: Array<[string, number]> = [];
    await mount(
        <ProjectWorkspace
            {...props}
            save={async (input) => {
                saves.push(input);
                return props.save(input);
            }}
            trash={async (id, version) => {
                deleted.push([id, version]);
                return props.trash();
            }}
        />,
    );
    await page.getByRole('button', { name: 'Dodaj zadatak – Ideja' }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Naziv').fill('Paprika');
    await modal.getByLabel('Rok').fill('2026-04-15');
    await modal.getByRole('combobox', { name: 'Prioritet' }).click();
    await page.getByRole('option', { name: 'Visok' }).click();
    await modal.getByRole('button', { name: 'Spremi' }).click();
    await expect(modal).toHaveCount(0);
    expect(saves[0]).toMatchObject({
        title: 'Paprika',
        parentId: null,
        fields: { status: 'idea', priority: 'high', dueDate: '2026-04-15' },
    });
    await page.getByRole('button', { name: 'Uredi · Ponuda' }).click();
    await modal.getByRole('button', { name: 'U koš' }).click();
    await page.getByRole('button', { name: 'Premjesti u koš' }).click();
    await expect(modal).toHaveCount(0);
    expect(deleted).toEqual([['two', 7]]);
    expect(saves.length).toBe(1);
});

test('add tasks, edit properties, and complete subtasks without opening a dialog', async ({
    mount,
    page,
}) => {
    const saves: KnowledgeSave[] = [];
    await mount(
        <ProjectWorkspace
            {...props}
            scoped
            save={async (input) => {
                saves.push(input);
                return props.save(input);
            }}
        />,
    );
    await expect(
        page.getByRole('link', { name: 'Svi odjeljci' }),
    ).toHaveAttribute('href', '/admin/projects');
    const capture = page.getByLabel('Brzo dodaj zadatak – Ideja');
    await capture.fill('Nova berba');
    await capture.press('Enter');
    await expect(capture).toHaveValue('');
    expect(saves[0]).toMatchObject({
        title: 'Nova berba',
        sectionId: 'alpha',
        fields: { status: 'idea' },
    });
    const task = page.getByRole('listitem', { name: 'Vrećice' });
    await task.getByRole('button', { name: 'Uredi svojstva' }).click();
    const form = task.getByRole('form');
    await form.getByLabel('Zadužena osoba').fill('Eva');
    await form.getByLabel('Rok').fill('2026-03-31');
    await form.getByRole('button', { name: 'Spremi svojstva' }).click();
    await expect(form).toHaveCount(0);
    expect(saves[1]).toMatchObject({
        id: sample.id,
        version: sample.version,
        fields: { ...sample.fields, owner: 'Eva', dueDate: '2026-03-31' },
    });
    await task.getByRole('button', { name: /podzadataka/ }).click();
    await task.getByRole('checkbox', { name: /Ponuda/ }).click();
    await expect.poll(() => saves.length).toBe(3);
    expect(saves[2]).toMatchObject({
        id: 'two',
        version: 7,
        parentId: 'one',
        fields: { status: 'todo' },
    });
    const subtask = task.getByLabel('Brzo dodaj podzadatak · Vrećice');
    await subtask.fill('Papir');
    await subtask.press('Enter');
    await expect(subtask).toHaveValue('');
    expect(saves[3]).toMatchObject({
        title: 'Papir',
        sectionId: 'alpha',
        parentId: 'one',
        fields: { status: 'todo', category: 'Dostava' },
    });
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('card placement is keyboard accessible and retained on refresh and after a drag', async ({
    mount,
    page,
}) => {
    const saves: KnowledgeSave[] = [];
    const other = { ...sample, id: 'other', title: 'Berba', position: 2 };
    const settings = {
        ...props,
        items: [sample, other],
        save: async (input: KnowledgeSave) => {
            saves.push(input);
            return props.save(input);
        },
    };
    const mounted = await mount(<ProjectWorkspace {...settings} />);
    const lane = page.getByRole('region', { name: 'U tijeku' });
    const rows = lane.getByRole('listitem');
    await rows.last().getByRole('button', { name: 'Pomakni gore' }).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0]).toMatchObject({
        id: 'other',
        position: 2,
        fields: { status: 'in-progress', boardOrder: expect.any(String) },
    });
    const updated = { ...other, ...saves[0], version: 8 };
    await mounted.update(
        <ProjectWorkspace {...settings} items={[sample, updated]} />,
    );
    await expect(rows.first()).toHaveAttribute('aria-label', 'Berba');
    await rows.last().dragTo(rows.first(), { targetPosition: { x: 10, y: 2 } });
    await expect.poll(() => saves.length).toBe(2);
    expect(saves[1]).toMatchObject({
        id: 'one',
        version: 7,
        fields: { ...sample.fields, boardOrder: expect.any(String) },
    });
    await mounted.update(
        <ProjectWorkspace
            {...settings}
            items={[{ ...sample, ...saves[1] }, updated]}
        />,
    );
    await expect(rows.first()).toHaveAttribute('aria-label', 'Vrećice');
});

test('all four lanes share the first row and long columns scroll without moving their headers', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 960, height: 760 });
    const statuses = ['idea', 'todo', 'in-progress', 'done'];
    const items = Array.from({ length: 89 }, (_, index) => ({
        ...sample,
        id: `job-${index}`,
        title: `Pripremiti gredicu ${index}`,
        fields: { ...sample.fields, status: statuses[index % 4] },
    }));
    const workspace = await mount(
        <ProjectWorkspace
            {...props}
            items={items}
            preferenceScope="project-team"
        />,
    );
    const lanes = page.locator('[data-board-lanes] section');
    await expect(lanes).toHaveCount(4);
    const card = page.locator('[data-board-scroll] li').first();
    const tools = card
        .getByRole('button', { name: 'Uredi svojstva' })
        .locator('..');
    await card.hover();
    await expect(tools).toHaveCSS('opacity', '1');
    const positions = await lanes.evaluateAll((cols) =>
        cols.map((el) => el.getBoundingClientRect().top),
    );
    expect(new Set(positions).size).toBe(1);
    const done = page.getByRole('region', { name: 'Završeno' });
    await expect(done).toBeInViewport({ ratio: 0.5 });
    const scroll = done.locator('[data-board-scroll]');
    expect(
        await scroll.evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(true);
    await scroll.evaluate((el) => {
        el.scrollTop = 300;
    });
    expect(await scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(done.getByRole('heading')).toBeInViewport();
    await done.getByRole('button', { name: 'Sažmi · Završeno' }).click();
    await expect(done.getByRole('listitem')).toHaveCount(0);
    await workspace.update(
        <ProjectWorkspace
            {...props}
            items={items}
            preferenceScope="another-user"
        />,
    );
    await expect(done.getByRole('listitem')).toHaveCount(22);
    await workspace.update(
        <ProjectWorkspace
            {...props}
            items={items}
            preferenceScope="project-team"
        />,
    );
    await expect(done.getByRole('listitem')).toHaveCount(0);
    await done.getByRole('button', { name: 'Proširi · Završeno' }).click();
    await expect(done.getByRole('listitem')).toHaveCount(22);
});

test.describe('phone board', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
    test('jump directly to a status, expose touch actions and filter from the bottom sheet', async ({
        mount,
        page,
    }) => {
        await mount(<ProjectWorkspace {...props} preferenceScope="phone" />);
        await page.getByLabel('Stupac ploče').selectOption('in-progress');
        const task = page.getByRole('listitem', { name: 'Vrećice' });
        await expect(task).toBeInViewport({ ratio: 0.8 });
        await task.getByRole('button', { name: 'Radnje · Vrećice' }).tap();
        await task.getByRole('button', { name: 'Uredi svojstva' }).tap();
        await expect(task.getByLabel('Zadužena osoba')).toBeVisible();
        await task.getByRole('button', { name: 'Odustani' }).tap();
        await page.getByRole('button', { name: 'Filtri', exact: true }).tap();
        const sheet = page.getByRole('dialog', { name: 'Filtri' });
        await sheet.getByRole('combobox', { name: 'Zadužena osoba' }).tap();
        await page.getByRole('option', { name: 'Luka' }).tap();
        await sheet.getByRole('button', { name: /Prikaži · 1/ }).tap();
        await expect(sheet).toHaveCount(0);
        await expect(
            page.getByRole('button', {
                name: 'Ukloni filtar · Zadužena osoba',
            }),
        ).toBeVisible();
        expect(
            await page.evaluate(() =>
                localStorage.getItem('gredice:project:phone'),
            ),
        ).not.toContain('Luka');
        await page.getByRole('button', { name: 'Očisti filtre' }).tap();
        await expect(page.getByRole('listitem')).toHaveCount(2);
    });
});

test('a project status link takes precedence over saved filters and a collapsed destination', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() =>
        localStorage.setItem(
            'gredice:project:editor',
            JSON.stringify({
                collapsed: ['done'],
                filters: { status: 'idea' },
            }),
        ),
    );
    await mount(
        <ProjectWorkspace {...props} status="done" preferenceScope="editor" />,
    );
    await expect(page.getByRole('link', { name: 'Ponuda' })).toBeInViewport();
    await expect(page.getByRole('region', { name: 'Ideja' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Očisti filtre' }).click();
    await expect(
        page.getByRole('button', { name: 'Proširi · Završeno' }),
    ).toBeVisible();
});
