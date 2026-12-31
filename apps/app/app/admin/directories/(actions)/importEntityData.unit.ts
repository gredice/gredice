import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import type { SelectAttributeDefinition } from '@gredice/storage';

const storage = await import('@gredice/storage');

type Import = Parameters<typeof storage.importEntityAttributeValues>[0];

let isAdmin = true;
let failure: Error | undefined;
let record: {
    id: number;
    entityTypeName: string;
    state: string;
    attributes: {
        attributeDefinition: SelectAttributeDefinition;
        attributeDefinitionId: number;
        value: string;
    }[];
};
let definitions: SelectAttributeDefinition[] = [];
const imports: { data: Import; actor: unknown }[] = [];
const revalidated: string[] = [];

mock.module('@gredice/storage', {
    namedExports: {
        ...storage,
        getAttributeDefinitions: async () => definitions,
        getEntitiesRaw: async () => [record],
        getEntityRaw: async (id: number) =>
            id === 7
                ? record
                : id === 42
                  ? { id, entityTypeName: 'plant', state: 'draft' }
                  : undefined,
        importEntityAttributeValues: async (data: Import, actor: unknown) => {
            if (failure) {
                throw failure;
            }
            imports.push({ data, actor });
            return data.attributes
                .filter(
                    ({ attributeDefinitionId, values }) =>
                        JSON.stringify(values) !==
                        JSON.stringify(
                            record.attributes
                                .filter(
                                    (attribute) =>
                                        attribute.attributeDefinitionId ===
                                        attributeDefinitionId,
                                )
                                .map(({ value }) => value),
                        ),
                )
                .map(({ attributeDefinitionId }) => attributeDefinitionId);
        },
    },
});
mock.module('next/cache', {
    namedExports: { revalidatePath: (path: string) => revalidated.push(path) },
});
mock.module('../../../../lib/auth/auth.ts', {
    namedExports: {
        auth: async () => {
            if (!isAdmin) {
                throw new Error('unauthorized');
            }
            return { userId: 'admin-1', user: { userName: 'Ana' } };
        },
    },
});
mock.module('../../../../lib/revalidation/publicDirectoryPages.ts', {
    namedExports: {
        revalidatePublicDirectoryPagesForEntityType: async () => {},
    },
});

const { importEntityData } = await import('./importEntityData.ts');

/** The record holds the given texts, each in a field of the given type. */
function openRecord(
    entityTypeName: string,
    fields: Record<
        string,
        { type?: string; category?: string; stored?: string | string[] }
    >,
) {
    definitions = Object.entries(fields).map(
        (
            [name, { type = 'text', category = 'attributes', stored }],
            index,
        ) => ({
            id: index + 1,
            category,
            createdAt: new Date(),
            dataType: type,
            defaultValue: null,
            description: null,
            display: false,
            entityTypeName,
            isDeleted: false,
            label: name,
            multiple: Array.isArray(stored),
            name,
            order: null,
            required: false,
            unit: null,
            updatedAt: new Date(),
        }),
    );
    record = {
        id: 7,
        entityTypeName,
        state: 'draft',
        attributes: definitions.flatMap((definition) =>
            [fields[definition.name]?.stored ?? []].flat().map((value) => ({
                attributeDefinition: definition,
                attributeDefinitionId: definition.id,
                value,
            })),
        ),
    };
}

function importFile(content: unknown, entityType = record.entityTypeName) {
    const form = new FormData();
    const text =
        typeof content === 'string' ? content : JSON.stringify(content);
    form.set('entityJson', new File([text], 'zapis.json'));
    return importEntityData(entityType, 7, form);
}

beforeEach(() => {
    isAdmin = true;
    failure = undefined;
    imports.length = 0;
    revalidated.length = 0;
    openRecord('plant', {
        color: { stored: 'crvena' },
        height: { type: 'number' },
        spacing: { type: 'range|0|10' },
    });
});

test('known fields are saved once and unknown ones are named', async () => {
    const result = await importFile({
        color: 'plava',
        spacing: { min: 1, max: 5 },
        taste: 'slatko',
    });

    assert.deepEqual(result, {
        success: true,
        message: 'Uvoz je gotov.',
        saved: ['color', 'spacing'],
        unchanged: [],
        skipped: ['taste'],
        problems: [],
    });
    assert.deepEqual(imports, [
        {
            data: {
                entityId: 7,
                entityTypeName: 'plant',
                attributes: [
                    { attributeDefinitionId: 1, values: ['plava'] },
                    { attributeDefinitionId: 3, values: ['{"min":1,"max":5}'] },
                ],
            },
            actor: { id: 'admin-1', name: 'Ana' },
        },
    ]);
    assert.deepEqual(revalidated, [
        '/admin/directories/plant/7',
        '/admin/directories/plant',
    ]);
});

test('one wrong value stops the whole import and every problem is named', async () => {
    const result = await importFile({
        spacing: { min: 1, max: 5 },
        taste: 'slatko',
        color: { hex: '#ff0000' },
        height: 'visoko',
    });

    assert.equal(result.success, false);
    assert.match(result.message, /^Ništa nije spremljeno\./);
    assert.deepEqual(result.problems, [
        { name: 'color', message: 'mora biti tekst' },
        { name: 'height', message: 'mora biti broj, npr. 12.5' },
    ]);
    assert.deepEqual(result.skipped, ['taste']);
    assert.deepEqual(imports, []);
    assert.deepEqual(revalidated, []);
});

test('a file with the values of the record changes nothing', async () => {
    openRecord('plant', {
        color: { stored: 'crvena' },
        height: { type: 'number', stored: '12.50' },
        organic: { type: 'boolean', stored: 'true' },
        spacing: { type: 'range|0|10', stored: '{"max":5,"min":1}' },
        cover: {
            type: 'image',
            stored: '{"url":"https://example.test/a.png"}',
        },
        source: { type: 'json|name:string', stored: '{"name":"Ana"}' },
        parent: { type: 'ref:plant', stored: '42' },
        tags: { stored: ['a', 'b'] },
        note: {},
    });
    const asStored = {
        color: 'crvena',
        height: '12.50',
        organic: 'true',
        spacing: '{"max":5,"min":1}',
        cover: '{"url":"https://example.test/a.png"}',
        source: '{"name":"Ana"}',
        parent: '42',
        tags: ['a', 'b'],
        note: null,
    };
    const asOnPublicPages = {
        color: 'crvena',
        height: 12.5,
        organic: true,
        spacing: { min: 1, max: 5 },
        cover: { url: 'https://example.test/a.png' },
        source: { name: 'Ana' },
        parent: 42,
        tags: ['a', 'b'],
        note: null,
    };

    for (const file of [asStored, asOnPublicPages]) {
        assert.deepEqual(await importFile(file), {
            success: true,
            message:
                'Ništa nije spremljeno. Zapis već ima vrijednosti iz datoteke.',
            saved: [],
            unchanged: Object.keys(file),
            skipped: [],
            problems: [],
        });
    }
    assert.deepEqual(revalidated, []);
});

test('a file without a known field says that nothing was saved', async () => {
    const result = await importFile({ taste: 'slatko' });

    assert.equal(
        result.message,
        'Ništa nije spremljeno. U datoteci nema nijednog polja ovog tipa zapisa.',
    );
    assert.deepEqual(result.skipped, ['taste']);
    assert.deepEqual(imports, []);
});

test('only an admin can import, and only into a record of this type', async () => {
    const otherType = await importFile({ color: 'plava' }, 'seed');
    assert.match(otherType.message, /Zapis nije pronađen/);

    isAdmin = false;
    await assert.rejects(importFile({ color: 'plava' }), /unauthorized/);
    assert.deepEqual(imports, []);
});

test('a file that is not a JSON object is refused', async () => {
    for (const content of ['{"color":', '[]', 'null', '"plava"', '']) {
        const result = await importFile(content);
        assert.match(result.message, /Datoteka mora biti JSON objekt/);
    }
    assert.deepEqual(imports, []);
});

test('a new reference has to point to a record of the right type', async () => {
    openRecord('plant', {
        similar: { type: 'ref:plant', stored: ['98'] },
        supplier: { type: 'ref:brand' },
    });

    const result = await importFile({
        // 98 no longer exists, but the record already points to it.
        similar: [98, 42, 7, 99],
        supplier: 42,
    });
    assert.deepEqual(result.problems, [
        {
            name: 'similar (7)',
            message: 'Zapis ne može biti povezan sam sa sobom.',
        },
        {
            name: 'similar (99)',
            message: 'Odabrani povezani zapis nije pronađen.',
        },
        {
            name: 'supplier',
            message: 'Odabrani povezani zapis nije pronađen.',
        },
    ]);
    assert.deepEqual(imports, []);
});

test('prices of an active package are checked together', async () => {
    openRecord('sunflowerPackage', {
        isActive: { category: 'availability', type: 'boolean', stored: 'true' },
        sunflowers: { category: 'pricing', type: 'number', stored: '100' },
        baseSunflowers: { category: 'pricing', type: 'number', stored: '100' },
        bonusSunflowers: { category: 'pricing', type: 'number', stored: '0' },
    });

    const wrong = await importFile({ sunflowers: 220, baseSunflowers: 200 });
    assert.deepEqual(
        wrong.problems.map(({ name }) => name),
        ['sunflowers', 'baseSunflowers'],
    );
    assert.deepEqual(imports, []);

    const right = await importFile({
        sunflowers: 220,
        baseSunflowers: 200,
        bonusSunflowers: 20,
    });
    assert.deepEqual(right.problems, []);
    assert.equal(right.saved.length, 3);
});

test('a failed save is explained without the file ending up in the logs', async (t) => {
    const log = t.mock.method(console, 'error', () => {});

    failure = new RangeError('Advanced Sowing attributes.seedingDistance …');
    assert.match(
        (await importFile({ color: 'plava' })).message,
        /Razmaci sjetve nisu ispravni/,
    );

    failure = new Error('Failed query: insert … params: plava');
    const result = await importFile({ color: 'plava' });
    assert.equal(result.success, false);
    assert.match(result.message, /Uvoz nije uspio\. Osvježi stranicu/);
    assert.equal(log.mock.callCount(), 1);
    assert.doesNotMatch(JSON.stringify(log.mock.calls[0]?.arguments), /plava/);
});
