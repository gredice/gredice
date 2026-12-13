import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { DatabaseWorkspace } from './DatabaseWorkspace';

test('month grouping preserves sorted, filtered and undated records across desktop, mobile, personal and shared views', async ({
    mount,
    page,
}) => {
    const parent: KnowledgeItem = {
        id: 'database',
        kind: 'archive',
        title: 'Rokovi',
        version: 1,
        sectionId: 'demo',
        fields: {
            database: {
                columns: [{ key: 'due', name: 'Rok', type: 'date' }],
                views: [
                    {
                        id: 'plan',
                        name: 'Plan',
                        type: 'table',
                        sorts: [{ key: 'due', descending: true }],
                        hidden: ['due'],
                    },
                ],
            },
        },
        parentId: null,
        position: 0,
        body: '',
        tags: [],
        updatedAt: new Date(),
        updatedBy: 'test',
        trashedAt: null,
    };
    const records = [
        ['Sadnja', 'April 2, 2026 9:05 PM'],
        ['Nacrt', ''],
        ['Berba', '30. 4. 2026.'],
        ['Sjetva', '2025-04-01T01:15'],
        ['Novi plan', 'nepoznato'],
    ].map(([title, due], i) => ({
        ...parent,
        id: String(i),
        parentId: parent.id,
        title,
        fields: { properties: { due } },
    }));
    const saved: KnowledgeSave[] = [];
    let personal: KnowledgeView[] = [];
    const view = await mount(
        <DatabaseWorkspace
            parent={parent}
            initialRows={records}
            base="/knowledge"
            canEdit
            today="2026-04-02"
            preferenceScope="my-space"
            relations={[]}
            personalViewAction={async (_scope, _location, change) => {
                personal = 'save' in change ? [change.save] : [];
                return { ok: true, item: personal };
            }}
            saveAction={async (input) => {
                saved.push(input);
                return {
                    ok: true,
                    item: { ...parent, fields: input.fields, version: 2 },
                };
            }}
            trashAction={async () => ({ ok: false, error: 'unexpected' })}
        />,
    );
    const options = view.getByRole('button', { name: 'Prikaz i filtri' });
    await options.click();
    const groupBy = page.getByLabel('Grupiraj po mjesecu');
    await groupBy.click();
    await page
        .getByRole('listbox')
        .getByRole('option', { name: 'Rok' })
        .click();
    const groups = view.locator('th[scope="rowgroup"]');
    const labels = [
        /travanj 2026.*· 2/i,
        /travanj 2025.*· 1/i,
        /Bez datuma · 2/,
    ];
    await expect(groups).toHaveText(labels);
    const order = await view
        .locator('tbody a')
        .evaluateAll((links) =>
            links.map((link) => link.getAttribute('href')?.split('/').pop()),
        );
    expect(order.slice(0, 3)).toEqual(['2', '0', '3']);
    await expect(page.locator('[data-record-order]')).toHaveAttribute(
        'data-record-order',
        JSON.stringify(order),
    );
    await view.getByRole('button', { name: 'Spremi za mene' }).click();
    await expect.poll(() => personal[0]?.monthGroup).toBe('due');
    expect(saved).toHaveLength(0);
    await view.getByRole('button', { name: 'Spremi za sve' }).click();
    await expect
        .poll(() => saved[0]?.fields.database?.views[0])
        .toMatchObject({
            monthGroup: 'due',
            sorts: [{ key: 'due', descending: true }],
            hidden: ['due'],
        });
    await expect.poll(() => personal).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    const headings = view.getByRole('heading', { level: 3 });
    await expect(headings).toHaveText(labels);
    await view.getByLabel('Pretraži zapise').fill('Sadnja');
    await expect(headings).toHaveText([/travanj 2026.*· 1/i]);
    await view.getByRole('button', { name: 'Široka tablica' }).click();
    await expect(groups).toHaveText([/travanj 2026.*· 1/i]);
    await options.click();
    await groupBy.click();
    await page
        .getByRole('listbox')
        .getByRole('option', { name: 'Bez grupiranja' })
        .click();
    await expect(groups).toHaveCount(0);
});
