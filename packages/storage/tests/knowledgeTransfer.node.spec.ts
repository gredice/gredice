import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { count } from 'drizzle-orm';
import { writeExport } from '../scripts/knowledge/export';
import { planImport } from '../scripts/knowledge/notion';
import {
    changeKnowledgeMember,
    changeKnowledgeTrash,
    listPlannerItems,
    readKnowledge,
    writeKnowledge,
} from '../src/repositories/knowledgeRepo';
import {
    exportKnowledgeSection,
    importKnowledgeBatch,
} from '../src/repositories/knowledgeTransferRepo';
import { knowledgeFiles, socialPosts, users } from '../src/schema';
import { storage } from '../src/storage';

test('Notion transfer is isolated, idempotent and never enqueues publication, even for published rows', async (t) => {
    assert.equal(process.env.TEST_ENV, '1');
    const folder = await mkdtemp(join(tmpdir(), 'knowledge-transfer-test-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const section = {
        id: randomUUID(),
        name: 'Imported',
        ownerId: randomUUID(),
    };
    const actor = { admin: true, userId: section.ownerId };
    const db = storage();
    await db.insert(users).values({
        id: actor.userId,
        userName: `${actor.userId}@example.test`,
        role: 'admin',
    });
    const plannerId = randomUUID().replaceAll('-', '');
    const projectId = randomUUID().replaceAll('-', '');
    const mapping = {
        databases: {
            [plannerId]: { kind: 'social' },
            [projectId]: { kind: 'project' },
        },
    };
    const guide = join(folder, `Guide ${randomUUID()}.md`);
    await writeFile(guide, '# Guide\nFirst');
    await writeFile(
        join(folder, `Planner ${plannerId}.csv`),
        'Post name,Status,Platform,Post date\nLaunch,Published,Facebook,2026-03-08',
    );
    await writeFile(
        join(folder, `Projects ${projectId}.csv`),
        'Project name,Status,Parent task\nChild,In progress,Parent\nParent,Not started,',
    );
    const payload = async () => ({
        section,
        ...(await planImport(folder, section.id, mapping)),
    });
    const input = await payload();
    const before = await db.select({ posts: count() }).from(socialPosts);
    await assert.rejects(
        importKnowledgeBatch({
            ...input,
            section: { ...section, ownerId: randomUUID() },
        }),
        /administrator/,
    );
    assert.deepEqual(await importKnowledgeBatch(input), {
        created: 6,
        unchanged: 0,
    });
    assert.deepEqual(await importKnowledgeBatch(await payload()), {
        created: 0,
        unchanged: 6,
    });
    assert.deepEqual(
        await db.select({ posts: count() }).from(socialPosts),
        before,
    );
    const imported = (await listPlannerItems(actor, 'social')).items.find(
        (item) => item.sectionId === section.id,
    );
    assert.equal(imported?.fields.status, 'published');
    const child = input.items.find((item) => item.title === 'Child');
    const page = input.items.find((item) => item.kind === 'page');
    assert.ok(child && page);
    assert.equal(
        child.parentId,
        input.items.find((item) => item.title === 'Parent')?.id,
    );
    assert.equal(
        await readKnowledge({ admin: true, userId: randomUUID() }, page.id),
        null,
    );
    const snapshot = await exportKnowledgeSection(section.id);
    assert.equal(snapshot.items.length, 6);
    assert.equal(
        snapshot.items.find((item) => item.id === child.id)?.parentId,
        child.parentId,
    );
    const out = join(folder, 'export');
    await writeExport(out, snapshot);
    assert.equal(
        await readFile(join(out, 'pages', `${page.id}.md`), 'utf8'),
        '# Guide\n\nFirst\n',
    );
    await rm(out, { recursive: true });
    await writeFile(guide, '# Guide\nRemote change');
    await writeFile(join(folder, `New ${randomUUID()}.md`), '# Another');
    const changed = await payload();
    await assert.rejects(importKnowledgeBatch(changed), /Changed source/);
    assert.equal((await exportKnowledgeSection(section.id)).items.length, 6);
    await writeKnowledge(actor, { ...page, version: 1, body: 'Local edit' });
    await assert.rejects(importKnowledgeBatch(input), /local edits/);
    assert.equal(
        (await readKnowledge(actor, page.id))?.item.body,
        'Local edit',
    );
});

test('imported archive rows cannot be edited, trashed or restored over an original', async (t) => {
    assert.equal(process.env.TEST_ENV, '1');
    const folder = await mkdtemp(join(tmpdir(), 'knowledge-archive-test-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const section = { id: randomUUID(), name: 'Arhiva', ownerId: randomUUID() };
    const actor = { admin: true, userId: section.ownerId };
    await storage()
        .insert(users)
        .values({
            id: actor.userId,
            userName: `${actor.userId}@example.test`,
            role: 'admin',
        });
    await writeFile(
        join(folder, `Cijene ${randomUUID()}.csv`),
        'Name,Amount\nMaterijal,123',
    );
    const input = await planImport(folder, section.id, {});
    await importKnowledgeBatch({ section, ...input });
    const row = input.items.find((i) => i.title === 'Materijal');
    assert.ok(row);
    await assert.rejects(
        writeKnowledge(actor, { ...row, version: 1, title: 'Novo' }),
        /čitanje/,
    );
    await assert.rejects(
        changeKnowledgeTrash(actor, row.id, 1, 'trash'),
        /čitanje/,
    );
    await assert.rejects(
        changeKnowledgeTrash(actor, row.id, 1, 'restore', 1),
        /čitanje/,
    );
    assert.equal((await readKnowledge(actor, row.id))?.item.version, 1);
});

test('a shared import allows an unchanged replay but refuses new records and files before upload', async (t) => {
    assert.equal(process.env.TEST_ENV, '1');
    const folder = await mkdtemp(join(tmpdir(), 'knowledge-sharing-test-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const section = {
        id: randomUUID(),
        name: 'Imported',
        ownerId: randomUUID(),
    };
    const actor = { admin: true, userId: section.ownerId };
    const peer = randomUUID();
    const db = storage();
    await db.insert(users).values(
        [actor.userId, peer].map((id) => ({
            id,
            userName: `${id}@example.test`,
            role: 'admin',
        })),
    );
    await writeFile(join(folder, `Guide ${randomUUID()}.md`), '# Guide');
    const input = { section, ...(await planImport(folder, section.id)) };
    await importKnowledgeBatch(input);
    // Seed existing file metadata. An unchanged replay must not contact storage.
    const existing = {
        id: randomUUID(),
        sectionId: section.id,
        name: 'original.pdf',
        hash: 'a'.repeat(64),
        size: 1,
        mime: 'application/pdf',
    };
    await db.insert(knowledgeFiles).values(existing);
    await changeKnowledgeMember(actor, section.id, peer, 'reader');
    let reads = 0;
    const read = async () => {
        reads++;
        throw new Error('Object read unexpectedly');
    };
    const replay = { ...input, files: [{ ...existing, read }] };
    assert.deepEqual(await importKnowledgeBatch(replay), {
        created: 0,
        unchanged: 1,
    });

    await writeFile(join(folder, `Private ${randomUUID()}.md`), '# Private');
    await assert.rejects(
        importKnowledgeBatch({
            section,
            ...(await planImport(folder, section.id)),
        }),
        /Section is shared/,
    );
    const addition = {
        ...input,
        files: [{ ...existing, id: randomUUID(), name: 'another.pdf', read }],
    };
    await assert.rejects(importKnowledgeBatch(addition), /Section is shared/);
    await assert.rejects(
        importKnowledgeBatch({
            ...addition,
            section: { ...section, ownerId: peer },
        }),
        /Section mismatch/,
    );
    assert.equal(reads, 0);
    const saved = await exportKnowledgeSection(section.id);
    assert.equal(saved.items.length, 1);
    assert.deepEqual(
        saved.files.map((file) => file.id),
        [existing.id],
    );
});
