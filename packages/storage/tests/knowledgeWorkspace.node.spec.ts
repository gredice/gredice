import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    listKnowledgeInbox,
    listKnowledgePeople,
} from '../src/repositories/knowledgeInboxRepo';
import {
    changeKnowledgeMember,
    changeKnowledgeTrash,
    createKnowledgeSection,
    listKnowledge,
    readKnowledge,
    reorderKnowledgePage,
    writeKnowledge,
} from '../src/repositories/knowledgeRepo';
import { users } from '../src/schema';
import { storage } from '../src/storage';

async function user(name: string, admin = false) {
    const userId = randomUUID();
    await storage()
        .insert(users)
        .values({
            id: userId,
            displayName: name,
            userName: `${userId}@example.invalid`,
            role: admin ? 'admin' : 'user',
        });
    return { userId, admin };
}
async function setup() {
    assert.equal(process.env.TEST_ENV, '1');
    const owner = await user('Ana', true),
        editor = await user('Luka'),
        reader = await user('Iva'),
        other = await user('Ivan', true);
    const { id: section } = await createKnowledgeSection(
        owner,
        'Projekti',
        true,
    );
    await changeKnowledgeMember(owner, section, editor.userId, 'editor');
    await changeKnowledgeMember(owner, section, reader.userId, 'reader');
    const page = (title: string, parentId: string | null = null) =>
        writeKnowledge(owner, {
            title,
            kind: 'page',
            sectionId: section,
            position: 0,
            tags: [],
            fields: {},
            parentId,
            body: '',
        });
    return { owner, editor, reader, other, section, page };
}
test('page order is versioned, stable between siblings and independent of child items and board order', async () => {
    const { owner, editor, reader, other, page, section } = await setup();
    const a = await page('A'),
        b = await page('B'),
        c = await page('C'),
        d = await page('D', b.id);
    const list = async () =>
        (await listKnowledge(owner)).items
            .filter((i) => i.sectionId === section && !i.parentId)
            .map((i) => i.title);
    assert.deepEqual(await list(), ['A', 'B', 'C']);
    const moved = await reorderKnowledgePage(
        editor,
        c.id,
        c.version,
        null,
        b.id,
        false,
    );
    assert.deepEqual(await list(), ['A', 'C', 'B']);
    assert.equal(moved.version, 2);
    assert.equal(moved.fields.boardOrder, undefined);
    assert.equal((await readKnowledge(reader, b.id))?.item.version, 1);
    await assert.rejects(
        reorderKnowledgePage(editor, c.id, c.version, null, b.id, true),
    );
    await assert.rejects(
        reorderKnowledgePage(reader, c.id, 2, null, b.id, true),
    );
    await assert.rejects(
        reorderKnowledgePage(other, c.id, 2, null, b.id, true),
    );
    await assert.rejects(
        reorderKnowledgePage(owner, b.id, 1, b.id, d.id, true),
    );
    await assert.rejects(
        reorderKnowledgePage(owner, b.id, 1, null, d.id, true),
    );
    const outside = await createKnowledgeSection(owner, 'Drugo', true);
    const reference = await writeKnowledge(owner, {
        ...a,
        id: undefined,
        version: undefined,
        sectionId: outside.id,
    });
    await assert.rejects(
        reorderKnowledgePage(owner, b.id, 1, null, reference.id, true),
    );
    const lifted = await reorderKnowledgePage(owner, d.id, 1, null, c.id, true);
    assert.equal(lifted.parentId, null);
    assert.deepEqual(await list(), ['A', 'C', 'D', 'B']);
    await writeKnowledge(editor, {
        ...lifted,
        fields: { icon: '🌱', cover: 'sage', fullWidth: true },
        title: 'Sjetva',
    });
    assert.deepEqual(await list(), ['A', 'C', 'Sjetva', 'B']);
    assert.equal(
        (await listKnowledge(editor)).items.find((i) => i.id === d.id)?.icon,
        '🌱',
    );
    await assert.rejects(
        writeKnowledge(owner, {
            ...a,
            fields: { cover: 'https://example.invalid/track' },
        }),
    );
    await assert.rejects(
        writeKnowledge(owner, { ...a, fields: { cover: randomUUID() } }),
    );
    await changeKnowledgeTrash(owner, c.id, 2, 'restore', 1);
    assert.deepEqual(await list(), ['A', 'Sjetva', 'B', 'C']);
});

test('mention suggestions respect editing rights and current section membership', async () => {
    const { owner, editor, reader, other, section } = await setup();
    assert.deepEqual(
        (await listKnowledgePeople(editor, section)).map((r) => r.name),
        ['Ana', 'Iva', 'Luka'],
    );
    assert.deepEqual(await listKnowledgePeople(reader, section), []);
    await assert.rejects(listKnowledgePeople(other, section));
    await changeKnowledgeMember(owner, section, editor.userId, 'remove');
    await assert.rejects(listKnowledgePeople(editor, section));
    assert.deepEqual(
        (await listKnowledgePeople(owner, section)).map((r) => r.name),
        ['Ana', 'Iva'],
    );
});

test('Za mene lists only accessible page mentions and active, unambiguous assignments', async () => {
    const { owner, editor, reader, other, page, section } = await setup();
    const parent = await page('Operacije');
    const item = await page('Zapisnik', parent.id);
    const person = (await listKnowledgePeople(owner, section)).find(
        (p) => p.id === editor.userId,
    );
    assert.ok(person?.mentionKey);
    await writeKnowledge(owner, {
        ...item,
        body: `[@Luka](#member-${person.mentionKey})`,
    });
    const found = await listKnowledge(editor, { search: 'Zapisnik' });
    assert.equal(
        found.items.find((row) => row.id === item.id)?.parentTitle,
        'Operacije',
    );
    const assignment = await writeKnowledge(owner, {
        sectionId: section,
        kind: 'project',
        title: 'Urediti',
        parentId: null,
        position: 0,
        fields: { status: 'todo', owner: 'Luka' },
        tags: [],
        body: '',
    });
    const inbox = async (actor: typeof owner) =>
        (await listKnowledgeInbox(actor))
            .filter((n) => n.itemId === item.id || n.itemId === assignment.id)
            .map(({ title, mentioned, assigned }) => ({
                title,
                mentioned,
                assigned,
            }))
            .sort((a, b) => a.title.localeCompare(b.title));
    const pageMention = { title: item.title, mentioned: true, assigned: false };
    const task = { title: assignment.title, mentioned: false, assigned: true };
    assert.deepEqual(await inbox(editor), [task, pageMention]);
    assert.deepEqual(await inbox(owner), []);
    assert.deepEqual(await inbox(reader), []);
    assert.deepEqual(await inbox(other), []);

    const duplicate = await user('Luka');
    await changeKnowledgeMember(owner, section, duplicate.userId, 'editor');
    assert.deepEqual(await inbox(editor), [pageMention]);
    assert.deepEqual(await inbox(duplicate), []);
    await changeKnowledgeMember(owner, section, duplicate.userId, 'remove');

    const update = await writeKnowledge(owner, {
        ...assignment,
        body: `[@Luka](#member-${person.mentionKey})`,
    });
    assert.deepEqual(await inbox(editor), [
        { ...task, mentioned: true },
        pageMention,
    ]);
    await writeKnowledge(owner, {
        ...update,
        fields: { ...update.fields, status: 'done' },
    });
    assert.deepEqual(await inbox(editor), [
        { ...task, mentioned: true, assigned: false },
        pageMention,
    ]);
    await changeKnowledgeTrash(owner, assignment.id, 3, 'trash');
    assert.deepEqual(await inbox(editor), [pageMention]);
    await changeKnowledgeMember(owner, section, editor.userId, 'remove');
    assert.deepEqual(await inbox(editor), []);
});
