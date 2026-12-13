import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import test from 'node:test';
import type { KnowledgeInput } from '../src/knowledge';
import {
    changeKnowledgeMember,
    changeKnowledgeTrash,
    createKnowledgeSection,
    downloadKnowledgeFile,
    listKnowledge,
    listKnowledgeBacklinks,
    listKnowledgeFiles,
    listPlannerItems,
    readKnowledge,
    uploadKnowledgeFile,
    writeKnowledge,
} from '../src/repositories/knowledgeRepo';
import {
    defaultKnowledgeSection,
    knowledgeSaveSchema,
} from '../src/repositories/knowledgeValidation';
import { users } from '../src/schema';
import { storage } from '../src/storage';

async function user(admin = true) {
    const userId = randomUUID();
    await storage()
        .insert(users)
        .values({
            id: userId,
            userName: userId,
            role: admin ? 'admin' : 'user',
        });
    return { userId, admin };
}
function page(sectionId = defaultKnowledgeSection): KnowledgeInput {
    return {
        sectionId,
        kind: 'page',
        title: 'Đurđica',
        tags: ['sjeme'],
        body: 'Štićena bilješka',
        parentId: null,
        fields: {},
        position: 3,
    };
}

test('section permissions also protect direct links, search, history, file metadata, writes and trash', async () => {
    const owner = await user(),
        outsider = await user(),
        staff = await user(false);
    const { id } = await createKnowledgeSection(owner, 'Vodiči', true);
    const item = await writeKnowledge(owner, page(id));
    for (const actor of [outsider, staff]) {
        assert.equal(await readKnowledge(actor, item.id), null);
        assert.equal(
            (await listKnowledge(actor, { search: 'durdica sticena' })).items
                .length,
            0,
        );
        await assert.rejects(listKnowledgeFiles(actor, id));
        await assert.rejects(writeKnowledge(actor, page(id)));
        await assert.rejects(
            changeKnowledgeMember(actor, id, actor.userId, 'editor'),
        );
    }
    await changeKnowledgeMember(owner, id, staff.userId, 'reader');
    assert.equal(
        (await listKnowledge(staff, { search: 'durdica sticena' })).items[0].id,
        item.id,
    );
    assert.deepEqual((await readKnowledge(staff, item.id))?.history, []);
    await assert.rejects(writeKnowledge(staff, item));
    await changeKnowledgeMember(owner, id, staff.userId, 'editor');
    const changed = await writeKnowledge(staff, {
        ...item,
        body: 'Nova verzija',
    });
    await assert.rejects(writeKnowledge(owner, item), /osvježite/);
    const restored = await changeKnowledgeTrash(
        owner,
        item.id,
        changed.version,
        'restore',
        1,
    );
    assert.equal(restored.body, item.body);
    assert.equal((await readKnowledge(owner, item.id))?.history.length, 3);
    await changeKnowledgeMember(owner, id, staff.userId, 'reader');
    const trashed = await changeKnowledgeTrash(
        owner,
        item.id,
        restored.version,
        'trash',
    );
    assert.equal((await listKnowledge(staff, { trash: true })).items.length, 0);
    assert.equal(await readKnowledge(staff, item.id), null);
    await changeKnowledgeTrash(owner, item.id, trashed.version, 'restore');
    await changeKnowledgeMember(owner, id, staff.userId, 'remove');
    assert.equal(await readKnowledge(staff, item.id), null);
});

test('first content creates a page once and cannot overwrite a colliding page', async () => {
    const owner = await user();
    const editor = await user(false);
    const section = await createKnowledgeSection(owner, 'Planovi', true);
    const parent = await writeKnowledge(owner, page(section.id));
    const draft = {
        ...page(section.id),
        parentId: parent.id,
        createId: randomUUID(),
    };
    await assert.rejects(writeKnowledge(editor, draft));
    await changeKnowledgeMember(owner, section.id, editor.userId, 'editor');
    const created = await writeKnowledge(editor, draft);
    assert.equal(created.id, draft.createId);
    assert.equal(created.parentId, parent.id);
    assert.equal((await writeKnowledge(editor, draft)).version, 1);
    await assert.rejects(writeKnowledge(owner, draft));
    await assert.rejects(writeKnowledge(editor, { ...draft, title: 'Novo' }));
    await assert.rejects(writeKnowledge(editor, { ...draft, kind: 'archive' }));
    await assert.rejects(
        writeKnowledge(editor, { ...draft, id: created.id, version: 1 }),
    );
    assert.equal((await readKnowledge(owner, created.id))?.history.length, 1);
    await writeKnowledge(editor, { ...created, title: 'Promjena' });
    await assert.rejects(writeKnowledge(editor, draft));
    assert.equal(
        (await readKnowledge(owner, created.id))?.item.title,
        'Promjena',
    );
});

test('rejects invalid planning fields, cross-section moves, cycles and orphaned children', async () => {
    const actor = await user();
    const parent = await writeKnowledge(actor, page());
    const child = await writeKnowledge(actor, {
        ...page(),
        parentId: parent.id,
    });
    await assert.rejects(
        writeKnowledge(actor, { ...parent, parentId: child.id }),
        /kružna/,
    );
    await assert.rejects(
        changeKnowledgeTrash(actor, parent.id, 1, 'trash'),
        /podređene/,
    );
    const other = await createKnowledgeSection(actor, 'Test', true);
    await assert.rejects(
        writeKnowledge(actor, { ...page(other.id), parentId: parent.id }),
    );
    await assert.rejects(
        writeKnowledge(actor, { ...parent, sectionId: other.id }),
    );
    for (const fields of [
        { status: 'invalid' },
        { status: 'idea', issueUrl: 'javascript:alert(1)' },
        { status: 'done', startDate: '2026-03-31', dueDate: '2026-02-01' },
    ]) {
        await assert.rejects(
            writeKnowledge(actor, { ...page(), kind: 'project', fields }),
        );
    }
    await assert.rejects(writeKnowledge(actor, { ...page(), kind: 'archive' }));
    await assert.rejects(
        writeKnowledge(actor, {
            ...page(),
            kind: 'social',
            fields: { status: 'draft', media: [randomUUID()] },
        }),
    );
    const plan = await writeKnowledge(actor, {
        ...page(),
        kind: 'social',
        fields: { status: 'published', channels: ['Instagram'] },
    });
    assert.ok(
        (await listPlannerItems(actor, 'social')).items.some(
            (p) => p.id === plan.id,
        ),
    );
});

test('social plans keep the publishing format separate from imported content types', async () => {
    const actor = await user();
    const fields = {
        status: 'review',
        channels: ['Instagram', 'Facebook'],
        contentType: 'Fotografija',
    };
    const input: KnowledgeInput = { ...page(), kind: 'social', fields };
    assert.equal(
        knowledgeSaveSchema.safeParse({
            ...input,
            fields: { ...fields, publishingFormat: 'video' },
        }).success,
        false,
    );
    await assert.rejects(
        writeKnowledge(actor, {
            ...page(),
            fields: { publishingFormat: 'story' },
        }),
    );
    const plan = await writeKnowledge(actor, {
        ...input,
        fields: { ...fields, publishingFormat: 'both' },
    });
    const saved = (await listPlannerItems(actor, 'social')).items.find(
        (item) => item.id === plan.id,
    );
    assert.deepEqual(saved?.fields, { ...fields, publishingFormat: 'both' });
});

test('private storage checks membership and verifies downloaded bytes', async (t) => {
    const actor = await user(),
        other = await user();
    const section = await createKnowledgeSection(actor, 'Privatno', true);
    let bytes = Buffer.alloc(0);
    const server = createServer(async (req, res) => {
        if (req.method === 'PUT') {
            const chunks = [];
            for await (const part of req) chunks.push(part);
            bytes = Buffer.concat(chunks);
            res.end();
        } else res.end(bytes);
    });
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );
    t.after(() => server.close());
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const config = {
        KNOWLEDGE_S3_ENDPOINT: `http://127.0.0.1:${address.port}`,
        KNOWLEDGE_S3_BUCKET: 'local-test',
        KNOWLEDGE_S3_ACCESS_KEY_ID: 'fixture',
        KNOWLEDGE_S3_SECRET_ACCESS_KEY: 'fixture',
    };
    for (const [key, value] of Object.entries(config)) {
        const old = process.env[key];
        process.env[key] = value;
        t.after(() => {
            if (old === undefined) delete process.env[key];
            else process.env[key] = old;
        });
    }
    const file = await uploadKnowledgeFile(
        actor,
        section.id,
        'bilješka.txt',
        'text/plain',
        Buffer.from('test'),
    );
    await assert.rejects(downloadKnowledgeFile(other, file.id));
    assert.equal(
        (await downloadKnowledgeFile(actor, file.id)).bytes.toString(),
        'test',
    );
    bytes = Buffer.from('oops');
    await assert.rejects(downloadKnowledgeFile(actor, file.id), /Provjera/);
});

test('related guides match the exact target and follow section and trash visibility', async () => {
    const owner = await user(),
        outsider = await user();
    const { id } = await createKnowledgeSection(owner, 'Poveznice', true);
    const path = '/admin/raised-beds/456';
    const guide = await writeKnowledge(owner, {
        ...page(id),
        body: `[Veza](${path})`,
    });
    assert.deepEqual(await listKnowledgeBacklinks(owner, path), [
        { id: guide.id, title: guide.title },
    ]);
    assert.deepEqual(
        await listKnowledgeBacklinks(owner, path.slice(0, -1)),
        [],
    );
    assert.deepEqual(await listKnowledgeBacklinks(outsider, path), []);
    await changeKnowledgeTrash(owner, guide.id, guide.version, 'trash');
    assert.deepEqual(await listKnowledgeBacklinks(owner, path), []);
});
