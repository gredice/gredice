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
