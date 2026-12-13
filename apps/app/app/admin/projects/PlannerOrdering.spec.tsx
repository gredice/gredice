import type { KnowledgeItem, KnowledgeSave } from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { SocialPlannerWorkspace } from '../social-planner/SocialPlannerWorkspace';
import { ProjectWorkspace } from './ProjectWorkspace';

function setup(kind: 'social' | 'project') {
    const saved: KnowledgeSave[] = [];
    const parent: KnowledgeItem = {
        id: 'planner',
        kind: 'archive',
        title: 'Sezona',
        version: 2,
        sectionId: 'demo',
        fields: {
            planner: kind,
            plannerViews: [
                {
                    id: 'ordered',
                    name: 'Plan',
                    type: 'board',
                    sorts: [
                        kind === 'project'
                            ? { key: 'priority', descending: true }
                            : { key: 'plannedDate' },
                    ],
                },
            ],
        },
        body: '',
        tags: [],
        position: 0,
        parentId: null,
        updatedAt: new Date(),
        updatedBy: 'test',
        trashedAt: null,
    };
    const items: KnowledgeItem[] = [
        {
            ...parent,
            kind,
            id: 'one',
            title: 'Sjetva',
            fields: {
                status: 'idea',
                priority: 'low',
                boardOrder: '1',
                plannedDate: '2026-03-26',
            },
        },
        {
            ...parent,
            kind,
            id: 'two',
            title: 'Berba',
            fields: {
                status: 'idea',
                priority: 'high',
                boardOrder: '2',
                plannedDate: '2026-03-24',
            },
        },
        {
            ...parent,
            kind,
            id: 'three',
            title: 'Oprema',
            fields: {
                status: kind === 'project' ? 'todo' : 'draft',
                plannedDate: '2026-03-25',
            },
        },
    ];
    return {
        saved,
        props: {
            items,
            sections: [
                {
                    id: 'demo',
                    name: 'Sezona',
                    canEdit: true,
                    canManage: false,
                    restricted: false,
                },
            ],
            today: '2026-04-01',
            plannerViews: { parent, personal: [], scope: 'ana', canEdit: true },
            refresh() {},
        },
        async save(input: KnowledgeSave) {
            saved.push(input);
            return { ok: true as const, item: { ...items[1], ...input } };
        },
        async trash() {
            throw new Error('Unexpected delete');
        },
    };
}

test('project priority sort allows changing lanes but reserves manual placement for unsorted boards', async ({
    mount,
}) => {
    const { saved, props, save, trash } = setup('project');
    const view = await mount(
        <ProjectWorkspace {...props} save={save} trash={trash} />,
    );
    const lane = view.getByRole('region', { name: 'Ideja' });
    const cards = lane.getByRole('listitem');
    await expect(cards.first()).toHaveAttribute('aria-label', 'Berba');
    await expect(lane.getByTitle('Pomakni gore')).toHaveCount(0);
    await cards.first().dragTo(cards.last());
    await cards.first().dragTo(view.getByRole('listitem', { name: 'Oprema' }));
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]).toMatchObject({
        id: 'two',
        fields: { ...props.items[1].fields, status: 'todo' },
    });
    await view.getByLabel('Poredaj prikaz prema').selectOption('');
    await expect(cards.first()).toHaveAttribute('aria-label', 'Sjetva');
    await expect(lane.getByTitle('Pomakni gore')).toHaveCount(2);
});

test('the social board keeps a date sort across status changes and the list layout', async ({
    mount,
}) => {
    const { saved, props, save, trash } = setup('social');
    const view = await mount(
        <SocialPlannerWorkspace
            {...props}
            files={[]}
            saveKnowledge={save}
            trashKnowledge={trash}
            openComposer={() => {}}
        />,
    );
    const lane = view.getByRole('region', { name: 'Ideja' });
    await expect(lane.getByRole('listitem').first()).toHaveAttribute(
        'aria-label',
        'Berba',
    );
    await expect(lane.getByTitle('Pomakni dolje')).toHaveCount(0);
    await lane
        .getByRole('button', { name: /Berba/ })
        .first()
        .dragTo(view.getByRole('listitem', { name: 'Oprema' }));
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]).toMatchObject({
        id: 'two',
        fields: { ...props.items[1].fields, status: 'draft' },
    });
    await view.getByRole('tab', { name: 'Popis' }).click();
    const rows = view.getByRole('listitem');
    await expect(rows.first()).toHaveAttribute('aria-label', 'Berba');
    await expect(rows.last()).toHaveAttribute('aria-label', 'Sjetva');
});
