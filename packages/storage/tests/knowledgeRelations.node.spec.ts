import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import type { KnowledgeColumn, KnowledgeItem } from '../src/knowledge';
import {
    changeKnowledgeMember,
    changeKnowledgeTrash,
    createKnowledgeSection,
    listKnowledgeRelations,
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
    const section = await createKnowledgeSection(owner, 'Planovi', true);
    const restricted = await createKnowledgeSection(owner, 'Privatno', true);
    await changeKnowledgeMember(owner, section.id, reader.userId, 'reader');

    const input = {
        body: 'Privatne bilješke stranice',
        position: 0,
        tags: [],
    };
    const table = (
        title: string,
        columns: KnowledgeColumn[],
        sectionId = section.id,
    ) =>
        writeKnowledge(owner, {
            ...input,
            sectionId,
            title,
            kind: 'archive',
            parentId: null,
            fields: {
                database: {
                    columns,
                    views: [{ id: 'list', type: 'table', name: 'Sve' }],
                },
            },
        });
    const row = (
        parent: KnowledgeItem,
        title: string,
        properties: Record<string, string>,
    ) =>
        writeKnowledge(owner, {
            ...input,
            sectionId: parent.sectionId,
            parentId: parent.id,
            title,
            kind: 'archive',
            fields: { properties },
        });
    const relation = (target: KnowledgeItem): KnowledgeColumn => ({
        type: 'relation',
        key: 'link',
        name: 'Veza',
        targetDatabaseId: target.id,
    });
    const amount: KnowledgeColumn = {
        type: 'number',
        key: 'amount',
        name: 'Iznos',
    };
    const target = await table('Troškovi', [
        amount,
        { type: 'checkbox', key: 'paid', name: 'Plaćeno' },
        { type: 'text', key: 'memo', name: 'Opis' },
    ]);
    const expense = await row(target, 'Oprema', {
        amount: '12,5',
        paid: 'true',
        memo: 'Opis troška',
    });
    const source = await table('Ponude', [relation(target)]);
    const offer = await row(source, 'Ponuda', { link: expense.id });
    const other = await table('Druga baza', [amount]);
    const unrelated = await row(other, 'Ostalo', { amount: '782' });
    const foreign = await table('Privatna baza', [amount], restricted.id);
    const secret = await row(foreign, 'Tajni zapis', { amount: '301' });
    return {
        owner,
        reader,
        section,
        restricted,
        table,
        row,
        relation,
        source,
        target,
        expense,
        offer,
        unrelated,
        secret,
    };
}

test('relation choices expose only reachable calculation inputs, never notes, unrelated values or other sections', async () => {
    const {
        owner,
        reader,
        section,
        restricted,
        table,
        relation,
        source,
        expense,
        offer,
        unrelated,
        secret,
    } = await setup();
    await assert.rejects(
        table('Pogrešan zapis', [relation(expense)]),
        /Povezana baza/,
    );
    await assert.rejects(
        table('Drugi prostor', [
            { ...relation(source), targetDatabaseId: secret.parentId ?? '' },
        ]),
        /Povezana baza/,
    );
    const overview = await table('Izvještaji', [relation(source)]);
    const choices = await listKnowledgeRelations(
        reader,
        section.id,
        overview.id,
    );
    const byId = new Map(choices.map((choice) => [choice.id, choice]));
    assert.deepEqual(byId.get(offer.id)?.properties, { link: expense.id });
    assert.deepEqual(byId.get(expense.id)?.properties, {
        amount: '12,5',
        paid: 'true',
    });
    assert.equal(byId.get(unrelated.id)?.properties, undefined);
    assert.equal(byId.has(secret.id), false);
    assert.ok(secret.parentId);
    assert.equal(byId.has(secret.parentId), false);
    assert.doesNotMatch(
        JSON.stringify(choices),
        /Privatne bilješke stranice|Opis troška|Tajni zapis/,
    );
    await assert.rejects(
        listKnowledgeRelations(reader, restricted.id, secret.parentId),
        /Nemate pristup/,
    );
    const direct = await listKnowledgeRelations(owner, section.id, source.id);
    assert.equal(
        direct.find((item) => item.id === offer.id)?.properties,
        undefined,
    );
    assert.ok(!direct.some((item) => item.id === secret.id));
    await changeKnowledgeTrash(owner, expense.id, expense.version, 'trash');
    assert.ok(
        !(await listKnowledgeRelations(reader, section.id, overview.id)).some(
            (r) => r.id === expense.id,
        ),
    );
    await changeKnowledgeMember(owner, section.id, reader.userId, 'remove');
    await assert.rejects(
        listKnowledgeRelations(reader, section.id, overview.id),
        /Nemate pristup/,
    );
});

test('targeted relations accept multiple real rows and reject wrong tables, ordinary pages, cross-section and trashed rows atomically', async () => {
    const {
        owner,
        section,
        row,
        source,
        target,
        expense,
        offer,
        unrelated,
        secret,
    } = await setup();
    const page = await writeKnowledge(owner, {
        sectionId: section.id,
        parentId: target.id,
        title: 'Bilješke',
        kind: 'page',
        fields: {},
        position: 0,
        body: '',
        tags: [],
    });
    const choices = await listKnowledgeRelations(owner, section.id, source.id);
    assert.equal(choices.find((r) => r.id === page.id)?.isRecord, false);
    assert.equal(choices.find((r) => r.id === expense.id)?.isRecord, true);
    const schema = source.fields.database;
    assert.ok(schema);
    await assert.rejects(
        writeKnowledge(owner, {
            ...source,
            fields: {
                database: {
                    ...schema,
                    columns: [
                        {
                            type: 'relation',
                            key: 'link',
                            name: 'Veza',
                            targetDatabaseId: unrelated.parentId ?? '',
                        },
                    ],
                },
            },
        }),
        /postojeće veze/,
    );
    const extra = await row(target, 'Voda', { amount: '22' });
    const link = `${expense.id}, ${extra.id}`;
    const saved = await writeKnowledge(owner, {
        ...offer,
        fields: { properties: { link } },
    });
    assert.equal(saved.fields.properties?.link, link);
    const deleted = await row(target, 'Stari račun', { amount: '11' });
    await changeKnowledgeTrash(owner, deleted.id, deleted.version, 'trash');
    for (const invalid of [
        unrelated.id,
        page.id,
        secret.id,
        target.id,
        deleted.id,
        randomUUID(),
    ]) {
        await assert.rejects(
            writeKnowledge(owner, {
                ...saved,
                fields: { properties: { link: `${expense.id},${invalid}` } },
            }),
            /Veza/,
        );
    }
    await assert.rejects(
        row(source, 'Pogrešna ponuda', { link: unrelated.id }),
        /Veza/,
    );
    const after = await readKnowledge(owner, offer.id);
    assert.equal(after?.item.version, saved.version);
    assert.deepEqual(after?.item.fields, saved.fields);
});
