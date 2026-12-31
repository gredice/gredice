import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    countEntitiesWithAttributeValue,
    createAttributeDefinition,
    createEntity,
    deleteAttributeDefinition,
    deleteEntity,
    generatedImageUrlDefaultValue,
    getEntityRaw,
    getEntityRevisions,
    importEntityAttributeValues,
    upsertAttributeValue,
    upsertEntityType,
} from '@gredice/storage';
import { createTestDb } from './testDb';

const actor = { id: 'admin-1', name: 'Ana' };

async function createRecordType() {
    createTestDb();
    const entityTypeName = `import-${randomUUID()}`;
    await upsertEntityType({ name: entityTypeName, label: 'Uvoz' });
    return entityTypeName;
}

function createField(
    entityTypeName: string,
    name: string,
    options: {
        category?: string;
        dataType?: string;
        defaultValue?: string;
        multiple?: boolean;
    } = {},
) {
    return createAttributeDefinition({
        category: 'attributes',
        dataType: 'text',
        entityTypeName,
        label: name,
        name,
        ...options,
    });
}

async function storedValues(entityId: number, attributeDefinitionId: number) {
    const entity = await getEntityRaw(entityId);
    return (
        entity?.attributes
            // Id 0 is a default that is shown but not stored.
            .filter(
                (attribute) =>
                    attribute.id !== 0 &&
                    attribute.attributeDefinitionId === attributeDefinitionId,
            )
            .map((attribute) => attribute.value)
            .sort()
    );
}

async function revisionActions(entityId: number) {
    const revisions = await getEntityRevisions(entityId);
    return revisions.map(({ action }) => action);
}

test('an import changes the existing value instead of adding a second one', async () => {
    const entityTypeName = await createRecordType();
    const color = await createField(entityTypeName, 'color');
    const height = await createField(entityTypeName, 'height');
    const entityId = await createEntity(entityTypeName);
    const base = { entityId, entityTypeName };
    await upsertAttributeValue({
        ...base,
        attributeDefinitionId: color,
        value: 'crvena',
    });

    const changed = await importEntityAttributeValues(
        {
            ...base,
            attributes: [
                { attributeDefinitionId: color, values: ['plava'] },
                { attributeDefinitionId: height, values: ['12'] },
            ],
        },
        actor,
    );

    assert.deepEqual(changed, [color, height]);
    assert.deepEqual(await storedValues(entityId, color), ['plava']);
    assert.deepEqual(await storedValues(entityId, height), ['12']);
    const [imported, ...changes] = await getEntityRevisions(entityId);
    assert.equal(imported?.action, 'entity.imported');
    assert.equal(imported?.actorName, 'Ana');
    assert.equal(changes.at(0)?.actorId, 'admin-1');
    // The record page finds the changes of an import by their time.
    assert.deepEqual(
        changes
            .filter(
                ({ createdAt }) =>
                    createdAt.getTime() === imported?.createdAt.getTime(),
            )
            .map(({ attributeDefinitionId }) => attributeDefinitionId)
            .sort(),
        [color, height].sort(),
    );

    assert.deepEqual(
        await importEntityAttributeValues({
            ...base,
            attributes: [
                { attributeDefinitionId: color, values: ['plava'] },
                { attributeDefinitionId: height, values: ['12'] },
            ],
        }),
        [],
    );
    assert.equal((await getEntityRevisions(entityId)).length, 5);
});

test('an import leaves one value where older imports added more', async () => {
    const entityTypeName = await createRecordType();
    const code = await createField(entityTypeName, 'code');
    const image = await createField(entityTypeName, 'image', {
        dataType: 'image',
        defaultValue: generatedImageUrlDefaultValue({
            source: 'attributes.code',
            template: 'https://example.test/{encodedValue}.png',
        }),
    });
    const entityId = await createEntity(entityTypeName);
    const base = { entityId, entityTypeName };
    for (const value of ['stari', 'novi']) {
        await upsertAttributeValue({
            ...base,
            attributeDefinitionId: code,
            value,
        });
    }

    await importEntityAttributeValues({
        ...base,
        attributes: [{ attributeDefinitionId: code, values: ['novi'] }],
    });

    assert.deepEqual(await storedValues(entityId, code), ['novi']);
    assert.deepEqual(await storedValues(entityId, image), [
        '{"url":"https://example.test/novi.png"}',
    ]);
});

test('an image given in the file wins over the generated one', async () => {
    const entityTypeName = await createRecordType();
    // Created first, so its id alone would put it in front.
    const image = await createField(entityTypeName, 'image', {
        dataType: 'image',
        defaultValue: generatedImageUrlDefaultValue({
            source: 'attributes.code',
            template: 'https://example.test/{encodedValue}.png',
        }),
    });
    const code = await createField(entityTypeName, 'code');
    const entityId = await createEntity(entityTypeName);

    await importEntityAttributeValues({
        entityId,
        entityTypeName,
        attributes: [
            { attributeDefinitionId: image, values: ['{"url":"/moja.png"}'] },
            { attributeDefinitionId: code, values: ['a1'] },
        ],
    });

    assert.deepEqual(await storedValues(entityId, image), [
        '{"url":"/moja.png"}',
    ]);
});

test('an imported list replaces the values of a field that allows several', async () => {
    const entityTypeName = await createRecordType();
    const tags = await createField(entityTypeName, 'tags', { multiple: true });
    const entityId = await createEntity(entityTypeName);
    const base = { entityId, entityTypeName };
    for (const value of ['a', 'b', 'c']) {
        await upsertAttributeValue({
            ...base,
            attributeDefinitionId: tags,
            value,
        });
    }
    const importTags = (values: string[]) =>
        importEntityAttributeValues({
            ...base,
            attributes: [{ attributeDefinitionId: tags, values }],
        });

    assert.deepEqual(await importTags(['c', 'b', 'a']), []);
    assert.deepEqual(await importTags(['b', 'd']), [tags]);
    assert.deepEqual(await storedValues(entityId, tags), ['b', 'd']);
    await importTags(['b', 'd', 'e']);
    assert.deepEqual(await storedValues(entityId, tags), ['b', 'd', 'e']);
    await importTags([]);
    assert.deepEqual(await storedValues(entityId, tags), []);
});

test('an emptied field is emptied, one with a default gets it back once', async () => {
    const entityTypeName = await createRecordType();
    const note = await createField(entityTypeName, 'note');
    const shownUnit = await createField(entityTypeName, 'shownUnit', {
        defaultValue: 'cm',
    });
    const unit = await createField(entityTypeName, 'unit', {
        defaultValue: 'cm',
    });
    const entityId = await createEntity(entityTypeName);
    const base = { entityId, entityTypeName };
    await upsertAttributeValue({
        ...base,
        attributeDefinitionId: note,
        value: 'Stara napomena',
    });
    await upsertAttributeValue({
        ...base,
        attributeDefinitionId: unit,
        value: 'mm',
    });
    const importFile = () =>
        importEntityAttributeValues({
            ...base,
            attributes: [
                { attributeDefinitionId: note, values: [] },
                { attributeDefinitionId: shownUnit, values: ['cm'] },
                { attributeDefinitionId: unit, values: [] },
            ],
        });

    assert.deepEqual(await importFile(), [note, unit]);
    assert.deepEqual(await storedValues(entityId, note), [null]);
    assert.deepEqual(await storedValues(entityId, shownUnit), []);
    assert.deepEqual(await storedValues(entityId, unit), ['cm']);
    assert.deepEqual(await importFile(), []);
});

test('plant spacings are checked together and a refused one saves nothing', async (t) => {
    createTestDb();
    await upsertEntityType({ name: 'plant', label: 'Biljka' });
    const createSpacing = (name: string) =>
        createField('plant', name, { dataType: 'number' });
    const optimal = await createSpacing('seedingDistance');
    const min = await createSpacing('seedingDistanceMin');
    const max = await createSpacing('seedingDistanceMax');
    const note = await createField('plant', `note-${randomUUID()}`);
    const plantId = await createEntity('plant');
    t.after(async () => {
        await deleteEntity(plantId);
        await Promise.all(
            [optimal, min, max, note].map(deleteAttributeDefinition),
        );
    });
    const importSpacings = (values: [string, string, string], text: string) =>
        importEntityAttributeValues({
            entityId: plantId,
            entityTypeName: 'plant',
            attributes: [
                { attributeDefinitionId: note, values: [text] },
                { attributeDefinitionId: min, values: [values[0]] },
                { attributeDefinitionId: optimal, values: [values[1]] },
                { attributeDefinitionId: max, values: [values[2]] },
            ],
        });

    await importSpacings(['10', '20', '30'], 'prvi');
    // Saved one by one, the first of these would be refused: 50 is over 30.
    await importSpacings(['40', '50', '60'], 'drugi');
    assert.deepEqual(await storedValues(plantId, optimal), ['50']);

    const before = await revisionActions(plantId);
    await assert.rejects(
        importSpacings(['50', '40', '60'], 'treći'),
        RangeError,
    );
    assert.deepEqual(await storedValues(plantId, note), ['drugi']);
    assert.deepEqual(await storedValues(plantId, min), ['40']);
    assert.deepEqual(await revisionActions(plantId), before);
});

test('a record of another type and a foreign field are refused', async () => {
    const entityTypeName = await createRecordType();
    const otherTypeName = await createRecordType();
    const color = await createField(entityTypeName, 'color');
    const foreign = await createField(otherTypeName, 'color');
    const entityId = await createEntity(entityTypeName);

    await assert.rejects(
        importEntityAttributeValues({
            entityId,
            entityTypeName: otherTypeName,
            attributes: [{ attributeDefinitionId: foreign, values: ['x'] }],
        }),
    );
    await assert.rejects(
        importEntityAttributeValues({
            entityId,
            entityTypeName,
            attributes: [
                { attributeDefinitionId: color, values: ['x'] },
                { attributeDefinitionId: foreign, values: ['x'] },
            ],
        }),
    );
    assert.deepEqual(await storedValues(entityId, color), []);
});

test('the number of records that use an attribute counts each one once', async () => {
    const entityTypeName = await createRecordType();
    const tags = await createField(entityTypeName, 'tags', { multiple: true });
    const [first, second, empty, deleted] = [
        await createEntity(entityTypeName),
        await createEntity(entityTypeName),
        await createEntity(entityTypeName),
        await createEntity(entityTypeName),
    ];
    for (const [entityId, value] of [
        [first, 'a'],
        [first, 'b'],
        [second, 'a'],
        [empty, null],
        [empty, ''],
        [deleted, 'a'],
    ] as const) {
        await upsertAttributeValue({
            attributeDefinitionId: tags,
            entityId,
            entityTypeName,
            value,
        });
    }
    await deleteEntity(deleted);

    assert.equal(await countEntitiesWithAttributeValue(tags), 2);
});
