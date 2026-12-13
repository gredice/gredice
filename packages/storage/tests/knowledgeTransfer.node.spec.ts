import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { count } from 'drizzle-orm';
import { writeExport } from '../scripts/knowledge/export';
import { planImport } from '../scripts/knowledge/notion';
import type {
    KnowledgeDatabase,
    KnowledgeInput,
    KnowledgeView,
} from '../src/knowledge';
import {
    changeKnowledgePersonalView,
    readKnowledgePersonalViews,
} from '../src/repositories/knowledgePersonalViewsRepo';
import {
    changeKnowledgeMember,
    changeKnowledgeTrash,
    createKnowledgeSection,
    listKnowledgeTable,
    listPlannerItems,
    readKnowledge,
    readPlannerLanding,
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
    const planner = input.items.find((item) => item.sourceId === plannerId);
    assert.ok(planner);
    const edited = await writeKnowledge(actor, {
        ...planner,
        version: 1,
        body: 'Upute za pripremu objave',
    });
    assert.equal(edited.fields.planner, 'social');
    assert.equal(
        (await readPlannerLanding(actor, section.id, 'social'))?.id,
        edited.id,
    );
    const location = {
        sectionId: section.id,
        databaseId: edited.id,
        hostId: edited.id,
        slot: -1,
    };
    const view: KnowledgeView = {
        id: 'agenda',
        type: 'list',
        name: 'Objave',
        sorts: [{ key: 'plannedDate', descending: true }],
        filters: [
            { key: 'channel', operator: 'equals', value: 'Blog', id: 'filter' },
            { key: 'format', operator: 'equals', value: 'story', id: 'format' },
        ],
    };
    await changeKnowledgePersonalView(actor, location, { save: view });
    assert.deepEqual(await readKnowledgePersonalViews(actor, location), [view]);
    assert.equal(
        (await readPlannerLanding(actor, section.id, 'social'))?.fields
            .plannerViews,
        undefined,
    );
    await assert.rejects(
        changeKnowledgePersonalView(actor, location, {
            save: { ...view, type: 'chart' },
        }),
        /planera/,
    );
    await assert.rejects(
        changeKnowledgePersonalView(
            actor,
            { ...location, slot: 1 },
            { save: view },
        ),
        /Nemate pristup/,
    );
    await assert.rejects(
        writeKnowledge(actor, {
            ...edited,
            fields: {
                ...edited.fields,
                plannerViews: [{ ...view, sorts: [{ key: 'priority' }] }],
            },
        }),
        /planera/,
    );
    await writeKnowledge(actor, {
        ...edited,
        fields: { ...edited.fields, plannerViews: [view] },
    });
    assert.deepEqual(
        (await readPlannerLanding(actor, section.id, 'social'))?.fields
            .plannerViews,
        [view],
    );
});

test('imported rows respect access and preserve the original revision through edits, trash and restores', async (t) => {
    assert.equal(process.env.TEST_ENV, '1');
    const folder = await mkdtemp(join(tmpdir(), 'knowledge-archive-test-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const section = { id: randomUUID(), name: 'Arhiva', ownerId: randomUUID() };
    const owner = { admin: true, userId: section.ownerId };
    const reader = { admin: false, userId: randomUUID() };
    const editor = { admin: false, userId: randomUUID() };
    await storage()
        .insert(users)
        .values(
            [owner, editor, reader].map(({ userId, admin }) => ({
                id: userId,
                userName: `${userId}@example.test`,
                role: admin ? 'admin' : 'user',
            })),
        );
    const csv = join(folder, `Cijene ${randomUUID()}.csv`);
    await writeFile(csv, 'Name,Amount\nMaterijal,123');
    const input = { section, ...(await planImport(folder, section.id)) };
    await importKnowledgeBatch(input);
    const row = input.items.find((i) => i.title === 'Materijal');
    assert.ok(row?.parentId);
    await writeFile(csv, 'Name,Amount\nMaterijal,999');
    await assert.rejects(
        importKnowledgeBatch({
            section,
            ...(await planImport(folder, section.id)),
        }),
        /Changed source/,
    );
    assert.deepEqual(await listKnowledgeTable(editor, row.parentId), []);
    await changeKnowledgeMember(owner, section.id, editor.userId, 'editor');
    await changeKnowledgeMember(owner, section.id, reader.userId, 'reader');
    const original = { Name: 'Materijal', Amount: '123' };
    const draft = {
        ...row,
        version: 1,
        title: 'Novo',
        body: 'Ponuda',
        fields: { properties: { ...original, Amount: '145' } },
    };
    assert.deepEqual(
        (await listKnowledgeTable(reader, row.parentId))[0].fields.properties,
        original,
    );
    assert.deepEqual((await readKnowledge(reader, row.id))?.history, []);
    await assert.rejects(writeKnowledge(reader, draft), /pristup/);
    await assert.rejects(
        changeKnowledgeTrash(reader, row.id, 1, 'trash'),
        /pristup/,
    );
    await assert.rejects(
        changeKnowledgeTrash(reader, row.id, 1, 'restore', 1),
        /pristup/,
    );
    const edited = await writeKnowledge(editor, draft);
    assert.equal(edited.version, 2);
    assert.equal(edited.updatedBy, editor.userId);
    assert.deepEqual(edited.fields.properties, { Name: 'Novo', Amount: '145' });
    await assert.rejects(writeKnowledge(owner, draft), /osvježite/);
    await assert.rejects(importKnowledgeBatch(input), /local edits/);
    await assert.rejects(
        changeKnowledgeTrash(owner, row.parentId, 1, 'trash'),
        /podređene/,
    );
    const trashed = await changeKnowledgeTrash(
        editor,
        row.id,
        edited.version,
        'trash',
    );
    assert.deepEqual(await listKnowledgeTable(reader, row.parentId), []);
    assert.equal(await readKnowledge(reader, row.id), null);
    const restored = await changeKnowledgeTrash(
        editor,
        row.id,
        trashed.version,
        'restore',
    );
    assert.deepEqual(restored.fields.properties, edited.fields.properties);
    const reset = await changeKnowledgeTrash(
        editor,
        row.id,
        restored.version,
        'restore',
        1,
    );
    assert.equal(reset.title, row.title);
    assert.equal(reset.body, row.body);
    assert.deepEqual(reset.fields.properties, original);
    assert.deepEqual(
        (await readKnowledge(editor, row.id))?.history.map(
            ({ version, action }) => [version, action],
        ),
        [
            [5, 'restore'],
            [4, 'restore'],
            [3, 'trash'],
            [2, 'save'],
            [1, 'import'],
        ],
    );
    await assert.rejects(importKnowledgeBatch(input), /local edits/);
    await changeKnowledgeMember(owner, section.id, editor.userId, 'remove');
    assert.equal(await readKnowledge(editor, row.id), null);
    await assert.rejects(writeKnowledge(editor, reset), /pristup/);
});

test('a legacy table keeps its type, raw title and imported dates until explicitly edited', async (t) => {
    assert.equal(process.env.TEST_ENV, '1');
    const folder = await mkdtemp(join(tmpdir(), 'knowledge-legacy-test-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const section = { id: randomUUID(), name: 'Rokovi', ownerId: randomUUID() };
    const owner = { admin: true, userId: section.ownerId };
    await storage()
        .insert(users)
        .values({
            id: owner.userId,
            userName: `${owner.userId}@example.test`,
            role: 'admin',
        });
    const dates = {
        English: 'April 2, 2026',
        Croatian: '4. 4. 2026.',
        US: '10/04/2025',
        ISO: '2026-03-08',
        LocalTime: '2028-02-29T15:40',
        NotionTime: '10/26/2025 4:12 PM',
    };
    await writeFile(
        join(folder, `Rokovi ${randomUUID()}.csv`),
        `Name,${Object.keys(dates).join(',')}\n,"${Object.values(dates).join('","')}"`,
    );
    const input = { section, ...(await planImport(folder, section.id)) };
    await importKnowledgeBatch(input);
    const row = input.items.find((item) => item.fields.properties);
    assert.ok(row?.parentId);
    const table = input.items.find((item) => item.id === row.parentId);
    assert.ok(table);
    const marker = '[Projekti](/admin/projects)';
    await assert.rejects(
        writeKnowledge(owner, { ...table, version: 1, body: marker }),
        /spremite prikaz/,
    );
    const database: KnowledgeDatabase = {
        titleKey: 'Name',
        columns: Object.keys(dates).map((key) => ({
            key,
            name: key,
            type: 'date',
        })),
        views: [{ id: 'list', name: 'Popis', type: 'list' }],
    };
    const saved = await writeKnowledge(owner, {
        ...table,
        version: 1,
        body: marker,
        fields: { database },
    });
    assert.equal(saved.fields.planner, undefined);
    await assert.rejects(
        writeKnowledge(owner, { ...saved, fields: {} }),
        /strukturu/,
    );
    await assert.rejects(
        writeKnowledge(owner, {
            ...saved,
            fields: { database: { ...database, titleKey: 'Other' } },
        }),
        /naslova/,
    );
    const bodyOnly = await writeKnowledge(owner, {
        ...row,
        version: 1,
        body: 'Bilješke',
    });
    assert.deepEqual(bodyOnly.fields.properties, { Name: '', ...dates });
    const renamed = await writeKnowledge(owner, {
        ...bodyOnly,
        title: 'Rok isporuke',
    });
    assert.equal(renamed.fields.properties?.Name, renamed.title);
    const followUp = await writeKnowledge(owner, {
        ...renamed,
        body: 'Izmjena tijekom spremanja',
        fields: {
            properties: {
                ...bodyOnly.fields.properties,
                US: '2028-02-29T09:30',
            },
        },
    });
    assert.deepEqual(followUp.fields.properties, {
        ...dates,
        Name: renamed.title,
        US: '2028-02-29T09:30',
    });
    const reset = await changeKnowledgeTrash(
        owner,
        row.id,
        followUp.version,
        'restore',
        1,
    );
    assert.equal(reset.title, row.title);
    assert.deepEqual(reset.fields.properties, { Name: '', ...dates });
});

test('database schemas validate view references and typed cells without accepting writes to computed fields', async () => {
    assert.equal(process.env.TEST_ENV, '1');
    const actor = { admin: true, userId: randomUUID() };
    await storage()
        .insert(users)
        .values({
            id: actor.userId,
            userName: `${actor.userId}@example.test`,
            role: 'admin',
        });
    const section = await createKnowledgeSection(actor, 'Ponude', true);
    const database: KnowledgeDatabase = {
        titleKey: 'Name',
        columns: [
            { key: 'amount', name: 'Iznos', type: 'number' },
            { key: 'date', name: 'Rok', type: 'date' },
            { key: 'url', name: 'Poveznica', type: 'url' },
            { key: 'paid', name: 'Plaćeno', type: 'checkbox' },
            { key: 'memo', name: 'Bilješke', type: 'text' },
            { key: 'related', name: 'Vezano', type: 'relation' },
            {
                key: 'total',
                name: 'Ukupno',
                type: 'formula',
                expression: '[Iznos] * 2',
            },
            {
                key: 'count',
                name: 'Broj',
                type: 'rollup',
                relation: 'related',
                aggregate: 'count',
            },
            {
                key: 'phase',
                name: 'Status',
                type: 'select',
                options: ['Novo', 'Gotovo'],
            },
        ],
        views: [
            { id: 'board', name: 'Ploča', type: 'board', group: 'phase' },
            {
                id: 'calendar',
                name: 'Kalendar',
                type: 'calendar',
                date: 'date',
            },
        ],
        defaultView: 'board',
    };
    const parent: KnowledgeInput = {
        sectionId: section.id,
        kind: 'archive',
        parentId: null,
        title: 'Ponude',
        fields: { database },
        body: '',
        tags: [],
        position: 0,
    };
    const malformed: Partial<KnowledgeDatabase>[] = [
        { columns: [...database.columns, database.columns[0]] },
        {
            columns: [
                ...database.columns,
                { key: 'amount2', name: 'iznos', type: 'number' },
            ],
        },
        {
            columns: [
                {
                    key: 'count',
                    name: 'Broj',
                    type: 'rollup',
                    relation: 'absent',
                    aggregate: 'count',
                },
            ],
            views: [{ id: 'board', name: 'Popis', type: 'list' }],
        },
        { views: [database.views[0], database.views[0]] },
        {
            views: [
                { id: 'board', name: 'Ploča', type: 'board', group: 'absent' },
            ],
        },
        {
            views: [
                {
                    id: 'board',
                    name: 'Kalendar',
                    type: 'calendar',
                    date: 'amount',
                },
            ],
        },
        { defaultView: 'absent' },
        { titleKey: 'phase' },
    ];
    for (const invalid of malformed) {
        await assert.rejects(
            writeKnowledge(actor, {
                ...parent,
                fields: { database: { ...database, ...invalid } },
            }),
            /Provjerite/,
        );
    }
    const table = await writeKnowledge(actor, parent);
    const properties = {
        amount: '15,50',
        date: '2028-02-29',
        url: 'https://example.test',
        paid: 'true',
        phase: 'Novo',
    };
    const makeRow = (values: Record<string, string>): KnowledgeInput => ({
        ...parent,
        title: 'Ponuda',
        parentId: table.id,
        fields: { properties: values },
    });
    const row = await writeKnowledge(actor, makeRow(properties));
    assert.deepEqual(row.fields.properties, { ...properties, Name: 'Ponuda' });
    const limit = 500000 - JSON.stringify({ memo: '' }).length;
    await assert.rejects(
        writeKnowledge(actor, makeRow({ memo: 'x'.repeat(limit) })),
        /s naslovom/,
    );
    await assert.rejects(
        writeKnowledge(actor, makeRow({ date: '2028-02-29T25:30' })),
        /datum/,
    );
    const foreign = await createKnowledgeSection(
        actor,
        'Zaseban prostor',
        true,
    );
    const external = await writeKnowledge(actor, {
        ...parent,
        sectionId: foreign.id,
    });
    const linkedPage = (linkedDatabaseId: string): KnowledgeInput => ({
        ...parent,
        kind: 'page',
        fields: { linkedDatabaseId },
    });
    const page = await writeKnowledge(actor, linkedPage(table.id));
    assert.equal(page.fields.linkedDatabaseId, table.id);
    for (const id of [external.id, row.id, page.id]) {
        await assert.rejects(
            writeKnowledge(actor, linkedPage(id)),
            /bazu podataka u istom prostoru/,
        );
    }
    const invalidCells = {
        amount: 'NaN',
        date: '2027-02-29',
        url: 'file:///etc/hosts',
        paid: 'maybe',
        related: external.id,
        total: '31',
        count: '1',
        unknown: 'extra',
    };
    for (const [key, value] of Object.entries(invalidCells)) {
        await assert.rejects(
            writeKnowledge(actor, makeRow({ ...properties, [key]: value })),
        );
    }
    await assert.rejects(
        writeKnowledge(actor, {
            ...row,
            fields: { properties: { Name: 'Ponuda' } },
        }),
        /izostaviti/,
    );
    await assert.rejects(
        writeKnowledge(actor, { ...row, parentId: null }),
        /ostati/,
    );
    await assert.rejects(
        writeKnowledge(actor, { ...row, fields: { database } }),
        /Vrsta zapisa/,
    );
    await assert.rejects(
        writeKnowledge(actor, { ...makeRow(properties), parentId: row.id }),
        /nije dostupna/,
    );
    const linked = await writeKnowledge(
        actor,
        makeRow({ ...properties, related: row.id }),
    );
    assert.equal(linked.fields.properties?.related, row.id);
    assert.deepEqual(
        (await listKnowledgeTable(actor, table.id))
            .map((item) => item.id)
            .sort(),
        [row.id, linked.id].sort(),
    );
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
