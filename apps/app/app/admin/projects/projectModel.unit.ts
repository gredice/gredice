import assert from 'node:assert/strict';
import test from 'node:test';
import type { KnowledgeItem } from '@gredice/storage/knowledge';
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
