import assert from 'node:assert/strict';
import test from 'node:test';
import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { compareCards, moveCard, scopePlanner } from './boardModel';
import {
    filterProjects,
    newProject,
    projectDraft,
    projectIssueUrl,
    projectOptions,
    projectParents,
    projectRows,
} from './projectModel';

const project: KnowledgeItem = {
    ...newProject('alpha'),
    id: 'one',
    title: 'Biorazgradive vrećice',
    body: 'Provjeriti s proizvođačem',
    version: 3,
    updatedAt: new Date(),
    updatedBy: 'alice',
    trashedAt: null,
    tags: ['Priručnik'],
    fields: {
        status: 'in-progress',
        owner: 'Luka',
        priority: 'high',
        category: 'Dostava',
        dueDate: '2026-03-30',
        properties: { Budget: '10' },
    },
};
const subtask: KnowledgeItem = {
    ...project,
    id: 'two',
    title: 'Ponuda',
    parentId: 'one',
    fields: { status: 'done', dueDate: '2026-01-03', owner: 'Luka' },
};
const nested: KnowledgeItem = {
    ...project,
    id: 'three',
    title: 'Preuzimanje',
    parentId: 'two',
    fields: { status: 'todo', dueDate: '2026-03-31' },
};
const other: KnowledgeItem = {
    ...project,
    id: 'other',
    sectionId: 'beta',
    title: 'Oprema',
    body: '',
    fields: { owner: 'Ana' },
};
const items = [subtask, other, nested, project];

test('shows parent before descendants and computes completion from direct subtasks across all statuses', () => {
    const rows = projectRows(items);
    assert.deepEqual(
        rows.map((row) => [row.item.id, row.depth, row.done, row.total]),
        [
            ['other', 0, 0, 0],
            ['one', 0, 1, 1],
            ['two', 1, 0, 1],
            ['three', 2, 0, 0],
        ],
    );
    assert.equal(rows[0].status.value, 'todo');
    assert.equal(projectRows([subtask])[0].parent, undefined);
    assert.deepEqual(projectOptions(items, 'owner'), ['Ana', 'Luka']);
});

test('limits parent picker to the same section and excludes descendants, preserving revision and import metadata on edit', () => {
    const draft = projectDraft(project);
    assert.deepEqual(projectParents(items, draft), []);
    assert.deepEqual(projectParents(items, projectDraft(subtask)), [project]);
    assert.deepEqual(projectParents(items, newProject('beta')), [other]);
    assert.equal(draft.version, 3);
    assert.deepEqual(draft.fields.properties, { Budget: '10' });
    assert.equal('updatedAt' in draft, false);
    const child = newProject('beta', project);
    assert.equal(child.sectionId, project.sectionId);
    assert.equal(child.parentId, project.id);
    assert.equal(child.fields.category, 'Dostava');
    assert.equal(child.fields.status, 'todo');
});

test('combines Croatian search with status, section, category, priority, owner and overdue dates, preserving the parent label for matching children', () => {
    const filter = (filters: Record<string, string>, query = '') =>
        filterProjects(projectRows(items), filters, query, '2026-03-31');
    const ids = (filters: Record<string, string>, query = '') =>
        filter(filters, query).map(({ item }) => item.id);
    assert.deepEqual(
        ids(
            {
                category: 'Dostava',
                owner: 'Luka',
                priority: 'high',
                status: 'in-progress',
                section: 'alpha',
            },
            'vrecice proizvodacem prirucnik',
        ),
        ['one'],
    );
    assert.deepEqual(ids({ scope: 'overdue' }), ['one']);
    assert.deepEqual(ids({ scope: 'unassigned' }), ['three']);
    assert.deepEqual(ids({ scope: 'roots' }), ['other', 'one']);
    assert.deepEqual(ids({ scope: 'open', section: 'alpha' }), [
        'one',
        'three',
    ]);
    assert.deepEqual(ids({ scope: 'open', status: 'done' }), []);
    assert.equal(filter({ status: 'done' }, 'vrecice')[0].parent?.id, 'one');
});

test('renders only web URLs for imported issue links', () => {
    assert.equal(projectIssueUrl('javascript:alert(1)'), undefined);
    assert.equal(projectIssueUrl('//example.com'), undefined);
    assert.equal(projectIssueUrl('data:text/html,hi'), undefined);
    const url = 'https://github.com/gredice/gredice/issues/14';
    assert.equal(projectIssueUrl(url), url);
});

test('scoped deep links include only accessible matching records and attachments', () => {
    const section = {
        id: 'alpha',
        name: 'Oprema',
        canEdit: false,
        canManage: false,
        restricted: true,
    };
    const file = {
        id: 'photo',
        sectionId: 'alpha',
        hash: 'hash',
        name: 'ponuda.pdf',
        mime: 'application/pdf',
        size: 4,
    };
    const data = {
        items,
        sections: [section, { ...section, id: 'beta' }],
        files: [file, { ...file, sectionId: 'beta', id: 'other-photo' }],
    };
    assert.deepEqual(scopePlanner(data, 'alpha'), {
        items: [subtask, nested, project],
        sections: [section],
        files: [file],
    });
    assert.equal(scopePlanner(data, 'hidden'), null);
    assert.equal(scopePlanner(data, ['alpha', 'beta']), null);
    assert.equal(scopePlanner(data, ''), null);
    assert.equal(scopePlanner(data, undefined), data);
});

test('one card revision orders peers with tied positions, preserving content and parent links', () => {
    const peers = ['a', 'b', 'c']
        .map((id) => ({ ...project, id }))
        .sort(compareCards);
    const last = peers[2];
    const draft = moveCard(last, 'in-progress', peers, peers[0]);
    assert.ok(draft);
    assert.equal(draft.position, last.position);
    assert.equal(draft.version, last.version);
    assert.equal(draft.fields.properties, last.fields.properties);
    const moved = { ...last, ...draft };
    assert.deepEqual([peers[0], peers[1], moved].sort(compareCards), [
        moved,
        peers[0],
        peers[1],
    ]);
    assert.equal(
        moveCard(last, 'in-progress', peers, peers[1], true),
        undefined,
    );
    assert.equal(moveCard(last, 'in-progress', peers, last), undefined);

    let upper = peers[1];
    for (let i = 0; i < 100; i++) {
        const card = { ...nested, id: `move-${i}` };
        const insert = moveCard(card, 'in-progress', [peers[0], upper], upper);
        assert.ok(insert);
        assert.equal(insert.parentId, nested.parentId);
        assert.equal(insert.fields.status, 'in-progress');
        const result = { ...card, ...insert };
        assert.ok(compareCards(peers[0], result) < 0);
        assert.ok(compareCards(result, upper) < 0);
        upper = result;
    }
});

test('saved sorts order project siblings while retaining nested context, stable ties and missing values last', () => {
    const low: KnowledgeItem = {
        ...project,
        id: 'low',
        fields: { priority: 'low', dueDate: '2026-03-01' },
    };
    const high: KnowledgeItem = {
        ...subtask,
        id: 'high',
        fields: { priority: 'high', dueDate: '2026-02-01' },
    };
    const middle: KnowledgeItem = {
        ...subtask,
        id: 'middle',
        fields: { priority: 'medium' },
    };
    const source = [other, subtask, low, middle, nested, project, high];
    const original = structuredClone(source);
    const rows = projectRows(source, { key: 'priority', descending: true });
    assert.deepEqual(
        rows.map(({ item, depth }) => [item.id, depth]),
        [
            ['one', 0],
            ['high', 1],
            ['middle', 1],
            ['two', 1],
            ['three', 2],
            ['low', 0],
            ['other', 0],
        ],
    );
    assert.deepEqual(rows[0].children, [high, middle, subtask]);
    assert.deepEqual(
        projectRows(source, { key: 'dueDate' }).map(({ item }) => item.id),
        ['low', 'one', 'two', 'three', 'high', 'middle', 'other'],
    );
    assert.deepEqual(
        projectRows(source, { key: 'priority' }).map(({ item }) => item.id),
        ['low', 'one', 'middle', 'high', 'two', 'three', 'other'],
    );
    assert.deepEqual(source, original);
});

test('sorted board drops update status alone and leave manual positions intact', () => {
    const card = { ...nested, fields: { ...nested.fields, boardOrder: 'abc' } };
    assert.equal(moveCard(card, 'todo'), undefined);
    assert.deepEqual(moveCard(card, 'done'), {
        ...projectDraft(card),
        fields: { ...card.fields, status: 'done' },
    });
});
