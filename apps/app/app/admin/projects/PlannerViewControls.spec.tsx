import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import type { changePersonalView } from '../knowledge/personalViewActions';
import { SocialPlannerWorkspace } from '../social-planner/SocialPlannerWorkspace';
import { ProjectWorkspace } from './ProjectWorkspace';

function fixture(planner: 'project' | 'social', views: KnowledgeView[]) {
    const parent: KnowledgeItem = {
        kind: 'archive',
        id: 'planner',
        sectionId: 'space',
        title: 'Sezona',
        version: 8,
        parentId: null,
        position: 0,
        body: 'Opis planera',
        fields: { planner, plannerViews: views, icon: '🌿' },
        tags: [],
        trashedAt: null,
        updatedAt: new Date(),
        updatedBy: 'Ana',
    };
    const published: KnowledgeSave[] = [];
    const privateCalls: Parameters<typeof changePersonalView>[] = [];
    const personalViewAction: typeof changePersonalView = async (...args) => {
        privateCalls.push(args);
        return { ok: true, item: 'save' in args[2] ? [args[2].save] : [] };
    };
    async function save(input: KnowledgeSave) {
        published.push(input);
        return {
            ok: true as const,
            item: {
                ...parent,
                ...input,
                version: (input.version ?? 0) + 1,
                id: parent.id,
            },
        };
    }
    const items: KnowledgeItem[] = [
        {
            ...parent,
            kind: planner,
            id: 'one',
            title: 'Mrkva',
            fields:
                planner === 'project'
                    ? { status: 'todo', category: 'Dostava', priority: 'high' }
                    : {
                          status: 'review',
                          channels: ['Instagram'],
                          plannedDate: '2026-03-15',
                      },
        },
        {
            ...parent,
            kind: planner,
            id: 'two',
            title: 'Salata',
            fields:
                planner === 'project'
                    ? { status: 'done', category: 'Nabava', priority: 'low' }
                    : { status: 'idea', channels: ['Facebook'] },
        },
    ];
    return {
        published,
        privateCalls,
        props: {
            items,
            sections: [
                {
                    id: 'space',
                    name: 'Odjel',
                    canEdit: true,
                    canManage: false,
                    restricted: false,
                },
            ],
            today: '2026-03-01',
            scoped: true,
            plannerViews: { parent, personal: [], scope: 'ana', canEdit: true },
            personalViewAction,
            save,
            saveKnowledge: save,
            async trash() {
                return { ok: true as const, item: parent };
            },
            async trashKnowledge() {
                return { ok: true as const, item: parent };
            },
            refresh() {},
            openComposer() {},
            files: [],
        },
    };
}

test('project tabs retain imported filters and collapsed lanes, then publish only the chosen private sort', async ({
    mount,
    page,
}) => {
    const views: KnowledgeView[] = [
        { id: 'base', type: 'board', name: 'Svi zadaci', hidden: ['done'] },
        {
            id: 'delivery',
            type: 'board',
            name: 'Dostava',
            hidden: ['done'],
            filters: [
                {
                    id: 'category-id',
                    key: 'category',
                    operator: 'equals',
                    value: 'Dostava',
                },
            ],
        },
    ];
    const { props, privateCalls, published } = fixture('project', views);
    const workspace = await mount(
        <ProjectWorkspace {...props} category="Dostava" />,
    );
    const tabs = workspace.getByRole('navigation', { name: 'Prikazi baze' });
    await expect(tabs.getByRole('button', { name: 'Dostava' })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(workspace.getByTitle('Proširi · Završeno')).toBeVisible();
    await workspace.getByLabel('Poredaj prikaz prema').selectOption('priority');
    await workspace.getByRole('button', { name: 'Uzlazno ↑' }).click();
    await workspace.getByRole('button', { name: 'Spremi za mene' }).click();
    await expect(
        workspace.getByText('Samo za mene', { exact: true }),
    ).toBeVisible();
    const expected = {
        ...views[1],
        sorts: [{ key: 'priority', descending: true }],
    };
    expect(privateCalls[0]).toEqual([
        'ana',
        {
            sectionId: 'space',
            hostId: 'planner',
            databaseId: 'planner',
            slot: -1,
        },
        { save: expected },
    ]);
    expect(published).toHaveLength(0);
    expect(
        await page.evaluate(() =>
            JSON.stringify([localStorage, sessionStorage]),
        ),
    ).not.toContain('Dostava');
    await tabs.getByRole('button', { name: 'Svi zadaci' }).click();
    await expect(workspace.getByLabel('Poredaj prikaz prema')).toHaveValue('');
    await tabs.getByRole('button', { name: 'Dostava' }).click();
    await expect(workspace.getByLabel('Poredaj prikaz prema')).toHaveValue(
        'priority',
    );
    await workspace.getByRole('button', { name: 'Spremi za sve' }).click();
    await expect(
        workspace.getByText('Prikaz je spremljen za sve.'),
    ).toBeVisible();
    expect(published).toHaveLength(1);
    expect(published[0]).toMatchObject({
        id: 'planner',
        version: 8,
        body: 'Opis planera',
        fields: {
            planner: 'project',
            icon: '🌿',
            plannerViews: [views[0], expected],
        },
    });
    expect(privateCalls[1][2]).toEqual({ remove: 'delivery' });
});

test('social planner saves channel and layout privately, restores after a fresh load, and can revert to calendar', async ({
    mount,
    page,
}) => {
    const { props, published, privateCalls } = fixture('social', [
        { id: 'planning', type: 'calendar', name: 'Raspored objava' },
    ]);
    const workspace = await mount(<SocialPlannerWorkspace {...props} />);
    await workspace.getByRole('tab', { name: 'Popis' }).click();
    await workspace
        .getByRole('button', { name: 'Filtri', exact: true })
        .click();
    await workspace.getByRole('combobox', { name: 'Kanal' }).click();
    await page.getByRole('option', { name: 'Instagram' }).click();
    await expect(workspace.getByRole('listitem')).toHaveCount(1);
    await workspace
        .getByLabel('Poredaj prikaz prema')
        .selectOption('plannedDate');
    await workspace.getByRole('button', { name: 'Spremi za mene' }).click();
    await expect(
        workspace.getByText('Samo za mene', { exact: true }),
    ).toBeVisible();
    const change = privateCalls[0][2];
    if (!('save' in change)) throw new Error('Expected a private view');
    expect(change.save).toMatchObject({
        type: 'list',
        filters: [{ key: 'channel', operator: 'equals', value: 'Instagram' }],
        sorts: [{ key: 'plannedDate' }],
    });
    await workspace.update(
        <SocialPlannerWorkspace
            key="new"
            {...props}
            plannerViews={{
                ...props.plannerViews,
                personal: [change.save],
                canEdit: false,
            }}
        />,
    );
    await expect(workspace.getByRole('listitem')).toHaveCount(1);
    await expect(
        workspace.getByRole('button', { name: 'Spremi za sve' }),
    ).toHaveCount(0);
    await workspace
        .getByRole('button', { name: 'Vrati zajednički prikaz' })
        .click();
    await expect(workspace.getByText('U mjesecu 1')).toBeVisible();
    expect(privateCalls[1][2]).toEqual({ remove: 'planning' });
    expect(published).toEqual([]);
});

test('new named planner tabs preserve an unsaved draft on a rejected publication', async ({
    mount,
}) => {
    const { props, published } = fixture('project', []);
    let conflict = true;
    const workspace = await mount(
        <ProjectWorkspace
            {...props}
            save={async (input) => {
                if (!conflict) return props.save(input);
                conflict = false;
                return { ok: false, error: 'Osvježite prikaz.' };
            }}
        />,
    );
    await workspace.getByLabel('Novi prikaz').selectOption('list');
    await workspace.getByLabel('Naziv prikaza').fill('Rokovi');
    await workspace.getByLabel('Poredaj prikaz prema').selectOption('dueDate');
    const publish = workspace.getByRole('button', { name: 'Spremi za sve' });
    await publish.click();
    await expect(workspace.getByRole('alert')).toHaveText('Osvježite prikaz.');
    await expect(workspace.getByLabel('Naziv prikaza')).toHaveValue('Rokovi');
    await publish.click();
    await expect(publish).toHaveCount(0);
    expect(published[0].fields.plannerViews?.[1]).toMatchObject({
        name: 'Rokovi',
        type: 'list',
        sorts: [{ key: 'dueDate' }],
    });
});
