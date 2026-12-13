import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import type { KnowledgeView } from '../src/knowledge';
import {
    changeKnowledgePersonalView,
    readKnowledgePersonalViews,
} from '../src/repositories/knowledgePersonalViewsRepo';
import {
    changeKnowledgeMember,
    changeKnowledgeTrash,
    createKnowledgeSection,
    readKnowledge,
    writeKnowledge,
} from '../src/repositories/knowledgeRepo';
import { users } from '../src/schema';
import { storage } from '../src/storage';

async function setup() {
    assert.equal(process.env.TEST_ENV, '1');
    const owner = { userId: randomUUID(), admin: true };
    const reader = { userId: randomUUID(), admin: false };
    await storage()
        .insert(users)
        .values(
            [owner, reader].map(({ userId, admin }) => ({
                id: userId,
                userName: `${userId}@example.invalid`,
                role: admin ? 'admin' : 'user',
            })),
        );
    const { id: sectionId } = await createKnowledgeSection(
        owner,
        'Sezona',
        true,
    );
    await changeKnowledgeMember(owner, sectionId, reader.userId, 'reader');
    const input = {
        sectionId,
        position: 0,
        parentId: null,
        body: '',
        tags: [],
    };
    const database = await writeKnowledge(owner, {
        ...input,
        title: 'Poslovi',
        kind: 'archive',
        fields: {
            database: {
                columns: [{ key: 'status', name: 'Status', type: 'text' }],
                views: [{ id: 'table', type: 'table', name: 'Sve' }],
            },
        },
    });
    const page = await writeKnowledge(owner, {
        ...input,
        title: 'Pregled',
        kind: 'page',
        fields: {},
    });
    const scope = {
        sectionId,
        databaseId: database.id,
        hostId: database.id,
        slot: -1,
    };
    const view: KnowledgeView = {
        id: 'table',
        name: 'Moji poslovi',
        type: 'table',
        filters: [
            { id: 'f', key: 'status', operator: 'equals', value: 'Gotovo' },
        ],
        sorts: [{ key: '', descending: true }, { key: 'status' }],
        hidden: ['status'],
        titleWidth: 250,
    };
    return { reader, owner, scope, view, page, database };
}

test('personal overrides survive new reads without affecting other users, repeated embeds or document versions', async () => {
    const { owner, reader, scope, view, page, database } = await setup();
    await changeKnowledgePersonalView(reader, scope, { save: view });
    assert.deepEqual(await readKnowledgePersonalViews(reader, scope), [view]);
    assert.deepEqual(await readKnowledgePersonalViews(owner, scope), []);
    const block = { ...scope, hostId: page.id, slot: 0 };
    assert.deepEqual(await readKnowledgePersonalViews(reader, block), []);
    await changeKnowledgePersonalView(reader, block, { save: view });
    assert.deepEqual(
        await readKnowledgePersonalViews(reader, { ...block, slot: 1 }),
        [],
    );
    assert.deepEqual(await readKnowledgePersonalViews(reader, block), [view]);
    const document = await readKnowledge(owner, database.id);
    assert.deepEqual(document?.item.fields, database.fields);
    assert.equal(document?.item.version, database.version);
    assert.deepEqual(
        await changeKnowledgePersonalView(reader, scope, { remove: view.id }),
        [],
    );
    assert.deepEqual(await readKnowledgePersonalViews(reader, scope), []);
    assert.deepEqual(await readKnowledgePersonalViews(reader, block), [view]);
});

test('writes merge separate tabs across browsers and reject duplicate filter ids, oversized data, or stale access', async () => {
    const { reader, owner, scope, view, page, database } = await setup();
    const second = { ...view, id: 'new', name: 'Novo' };
    await Promise.all(
        [view, second].map((save) =>
            changeKnowledgePersonalView(reader, scope, { save }),
        ),
    );
    assert.deepEqual(
        new Set(await readKnowledgePersonalViews(reader, scope)),
        new Set([view, second]),
    );
    const edited = { ...view, type: 'list' as const };
    assert.deepEqual(
        await changeKnowledgePersonalView(reader, scope, { save: edited }),
        [second, edited],
    );
    await assert.rejects(
        changeKnowledgePersonalView(reader, scope, {
            save: { ...view, groups: [{ id: 'f' }] },
        }),
    );
    await assert.rejects(
        changeKnowledgePersonalView(reader, scope, {
            save: { ...view, name: 'x'.repeat(513) },
        }),
    );
    await assert.rejects(
        changeKnowledgePersonalView(
            reader,
            { ...scope, databaseId: page.id },
            { save: view },
        ),
    );
    await assert.rejects(
        changeKnowledgePersonalView(
            reader,
            { ...scope, hostId: randomUUID() },
            { save: view },
        ),
    );
    assert.deepEqual(await readKnowledgePersonalViews(reader, scope), [
        second,
        edited,
    ]);
    await changeKnowledgeMember(
        owner,
        scope.sectionId,
        reader.userId,
        'remove',
    );
    await assert.rejects(readKnowledgePersonalViews(reader, scope));
    await assert.rejects(
        changeKnowledgePersonalView(reader, scope, { remove: second.id }),
    );
    await changeKnowledgeTrash(owner, database.id, database.version, 'trash');
    await assert.rejects(readKnowledgePersonalViews(owner, scope));
    await assert.rejects(
        changeKnowledgePersonalView(owner, scope, { save: view }),
    );
});
