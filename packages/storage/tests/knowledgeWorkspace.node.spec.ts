import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    changeKnowledgeDiscussion,
    listKnowledgePeople,
    readKnowledgeDiscussion,
} from '../src/repositories/knowledgeDiscussionRepo';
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
test('discussions stay scoped and survive restores, while readers and revoked members cannot write', async () => {
    const { owner, editor, reader, other, page, section } = await setup();
    const a = await page('Vrt'),
        b = await page('Upute');
    const read = (actor: typeof owner) =>
        readKnowledgeDiscussion(actor, section, a.id);
    const post = {
        type: 'post' as const,
        body: 'Pregledajte prije sutra',
        requestId: randomUUID(),
        parentId: null,
        mentions: [reader.userId],
    };
    assert.deepEqual(
        (await listKnowledgePeople(editor, section)).map((r) => r.name),
        ['Ana', 'Iva', 'Luka'],
    );
    assert.deepEqual(await listKnowledgePeople(reader, section), []);
    await assert.rejects(listKnowledgePeople(other, section));
    await assert.rejects(
        changeKnowledgeDiscussion(reader, section, a.id, post),
    );
    await assert.rejects(changeKnowledgeDiscussion(other, section, a.id, post));
    await assert.rejects(
        changeKnowledgeDiscussion(editor, section, a.id, {
            ...post,
            mentions: [other.userId],
        }),
    );
    await assert.rejects(
        changeKnowledgeDiscussion(editor, section, a.id, {
            ...post,
            body: '   ',
        }),
    );
    await changeKnowledgeDiscussion(editor, section, a.id, post);
    await changeKnowledgeDiscussion(editor, section, a.id, post);
    const list = (await read(reader)).messages;
    assert.equal(list.length, 1);
    assert.equal(list[0].mentioned, true);
    assert.deepEqual(list[0].mentions, ['Iva']);
    assert.equal(list[0].canRemove, false);
    assert.equal(list[0].author, 'Luka');
    await assert.rejects(read(other));
    const reply = {
        ...post,
        body: 'Pregledano',
        requestId: randomUUID(),
        parentId: post.requestId,
    };
    await assert.rejects(
        changeKnowledgeDiscussion(owner, section, b.id, reply),
    );
    await changeKnowledgeDiscussion(owner, section, a.id, reply);
    await assert.rejects(
        changeKnowledgeDiscussion(editor, section, a.id, {
            type: 'remove',
            id: reply.requestId,
        }),
    );
    await assert.rejects(
        changeKnowledgeDiscussion(editor, section, a.id, {
            ...reply,
            requestId: randomUUID(),
            parentId: reply.requestId,
        }),
    );
    const resolve = {
        type: 'resolve' as const,
        id: post.requestId,
        resolved: true,
    };
    await changeKnowledgeDiscussion(owner, section, a.id, resolve);
    await assert.rejects(
        changeKnowledgeDiscussion(editor, section, a.id, {
            ...reply,
            requestId: randomUUID(),
        }),
    );
    const edited = await writeKnowledge(owner, { ...a, body: 'Promjena' });
    const restored = await changeKnowledgeTrash(
        owner,
        a.id,
        edited.version,
        'restore',
        1,
    );
    assert.equal(restored.version, 3);
    assert.ok(
        (await read(reader)).messages.find((m) => m.id === post.requestId)
            ?.resolvedAt,
    );
    await changeKnowledgeDiscussion(editor, section, a.id, {
        ...resolve,
        resolved: false,
    });
    await changeKnowledgeDiscussion(editor, section, a.id, {
        type: 'remove',
        id: post.requestId,
    });
    const comments = (await read(reader)).messages;
    assert.equal(comments.find((c) => c.id === post.requestId)?.body, '');
    assert.equal(
        comments.find((c) => c.id === reply.requestId)?.body,
        'Pregledano',
    );
    await changeKnowledgeMember(owner, section, editor.userId, 'remove');
    await assert.rejects(read(editor));
    await assert.rejects(
        changeKnowledgeDiscussion(editor, section, a.id, resolve),
    );
    await changeKnowledgeTrash(owner, a.id, restored.version, 'trash');
    await assert.rejects(read(reader));
    await assert.rejects(
        changeKnowledgeDiscussion(owner, section, a.id, resolve),
    );
});
