import assert from 'node:assert/strict';
import test from 'node:test';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    entityTypes,
    getPublishedPlantSortVisuals as visuals,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import {
    isSharedPublicProjection,
    publicReadDependencies,
} from '../src/cache/publicReadProjections';
import { preparePublicCache } from './helpers/publicCache';

const tables = [
    'entities',
    'entity_types',
    'entity_type_categories',
    'attribute_values',
    'attribute_definitions',
    'attribute_definition_categories',
    'entity_search_documents',
];
const deps = publicReadDependencies(tables);

test('only the versioned plant visual digest shares the catalog revisions', () => {
    const key = `published-plant-sort-visuals:v1:${'af'.repeat(32)}`;
    assert.ok(isSharedPublicProjection(key, deps));
    for (const other of [
        '["published-plant-sort-visuals",[1,2]]',
        'published-plant-sort-visuals:v1:1,2',
        key.replace('v1', 'v2'),
        key.slice(0, -1),
        `${key}0`,
        `${key}:private`,
        key.replace('af', 'AF'),
    ])
        assert.ok(!isSharedPublicProjection(other, deps), other);
    for (const table of tables) {
        assert.ok(
            !isSharedPublicProjection(
                key,
                publicReadDependencies(tables.filter((t) => t !== table)),
            ),
        );
    }
    assert.ok(
        !isSharedPublicProjection(
            key,
            publicReadDependencies([...tables, 'users']),
        ),
    );
});

test('published visuals reuse an exact batch across builds and revoke sort and plant data', async (t) => {
    const environment = process.env;
    t.after(() => {
        process.env = environment;
    });
    process.env = {
        ...environment,
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'visuals-a',
        VERCEL_GIT_COMMIT_SHA: 'commit-a',
    };
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;

    const types = await db
        .insert(entityTypes)
        .values([
            { name: 'plant', label: 'Plant' },
            { name: 'plantSort', label: 'Sort' },
        ])
        .returning();
    const plant = { entityTypeName: 'plant', state: 'published' };
    const sort = { entityTypeName: 'plantSort', state: 'published' };
    const rows = await db
        .insert(entities)
        .values([plant, sort, sort])
        .returning();
    const [tomato, first, second] = rows;
    const information = {
        category: 'information',
        name: 'name',
        label: 'Name',
        dataType: 'string',
    };
    const number = {
        entityTypeName: 'plant',
        category: 'attributes',
        label: 'Days',
        dataType: 'number',
    };
    const definitions = await db
        .insert(attributeDefinitions)
        .values([
            { ...information, entityTypeName: 'plantSort' },
            {
                ...information,
                entityTypeName: 'plantSort',
                name: 'plant',
                dataType: 'ref:plant',
            },
            { ...information, entityTypeName: 'plant' },
            { ...information, entityTypeName: 'plant', name: 'latinName' },
            { ...number, name: 'seedingDistance' },
            { ...number, name: 'germinationWindowMax' },
            { ...number, name: 'growthWindowMax', defaultValue: '90' },
        ])
        .returning();
    const [name, reference, plantName, latin, distance, germination, growth] =
        definitions;
    const ids = [first.id, second.id];
    const value = (
        entityId: number,
        definition: typeof name,
        value: string,
    ) => ({
        entityId,
        attributeDefinitionId: definition.id,
        entityTypeName: definition.entityTypeName,
        value,
    });
    const [title, link, spacing] = await db
        .insert(attributeValues)
        .values([
            value(first.id, name, 'Cherry'),
            value(first.id, reference, String(tomato.id)),
            value(tomato.id, distance, '7.5'),
            value(tomato.id, plantName, 'Tomato'),
            value(tomato.id, latin, 'Solanum lycopersicum'),
            value(tomato.id, germination, '12'),
            value(second.id, name, 'Roma'),
        ])
        .returning();
    t.after(async () => {
        const all = rows.map((r) => r.id);
        await db
            .delete(attributeValues)
            .where(inArray(attributeValues.entityId, all));
        await db.delete(entities).where(inArray(entities.id, all));
        await db.delete(attributeDefinitions).where(
            inArray(
                attributeDefinitions.id,
                definitions.map((d) => d.id),
            ),
        );
        await db.delete(entityTypes).where(
            inArray(
                entityTypes.id,
                types.map((type) => type.id),
            ),
        );
    });

    const queries = t.mock.method(db._.session, 'prepareQuery');
    for (const invalid of [
        [],
        Array(101).fill(first.id),
        ...[0, -1, 1.5, NaN, Infinity, 2147483648].map((id) => [first.id, id]),
    ]) {
        assert.deepEqual(await visuals(invalid), []);
    }
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(main.fills.size, 0);
    const initial = await visuals([second.id, first.id, second.id]);
    const coldQueries = queries.mock.callCount();
    assert.equal(coldQueries, 8);
    const absent = {
        plantName: null,
        latinName: null,
        seedingDistance: null,
        germinationWindowMax: null,
        growthWindowMax: null,
    };
    assert.deepEqual(initial, [
        {
            id: first.id,
            name: 'Cherry',
            plantName: 'Tomato',
            latinName: 'Solanum lycopersicum',
            seedingDistance: 7.5,
            germinationWindowMax: 12,
            growthWindowMax: 90,
        },
        { id: second.id, name: 'Roma', ...absent },
    ]);
    const key = main.fills.get(deps);
    assert.ok(key);
    const original = main.run('HGET', key, 'data');
    assert.deepEqual(JSON.parse(original).value, initial);
    process.env.VERCEL_DEPLOYMENT_ID = 'visuals-b';
    process.env.VERCEL_GIT_COMMIT_SHA = 'commit-b';
    queries.mock.resetCalls();
    assert.deepEqual(await visuals(ids), initial);
    assert.deepEqual(
        await visuals(Array(100).fill(first.id).with(1, second.id)),
        initial,
    );
    assert.equal(queries.mock.callCount(), 0);
    t.diagnostic(
        JSON.stringify({
            coldQueries,
            warmAcrossBuilds: queries.mock.callCount(),
        }),
    );

    const count = main.run('DBSIZE');
    assert.deepEqual(await visuals([2147483647]), []);
    assert.deepEqual(await visuals([...ids, tomato.id]), initial);
    assert.equal(main.run('DBSIZE'), count, 'no negative or partial entries');
    assert.deepEqual(await visuals([first.id]), [initial[0]]);
    assert.equal(main.run('DBSIZE'), count + 1);
    process.env.VERCEL_ENV = 'preview';
    queries.mock.resetCalls();
    assert.deepEqual(await visuals(ids), initial);
    assert.equal(queries.mock.callCount(), coldQueries);
    process.env.VERCEL_ENV = 'production';

    for (const malformed of [
        null,
        [],
        [initial[0]],
        initial.toReversed(),
        [initial[0], initial[0]],
        [initial[0], { ...initial[1], id: tomato.id }],
        [{ ...initial[0], growthWindowMax: '90' }, initial[1]],
        [{ ...initial[0], privateNote: 'hidden' }, initial[1]],
        [{ ...initial[0], name: 'x'.repeat(257) }, initial[1]],
    ]) {
        main.run(
            'HSET',
            key,
            'data',
            JSON.stringify({ __grediceCacheEnvelope: 'v1', value: malformed }),
        );
        queries.mock.resetCalls();
        assert.deepEqual(await visuals(ids), initial);
        assert.equal(queries.mock.callCount(), coldQueries);
    }
    main.run('HSET', key, 'data', original);

    for (const store of [main, witness]) {
        store.unavailable = true;
        queries.mock.resetCalls();
        assert.deepEqual(await visuals(ids), initial);
        assert.equal(queries.mock.callCount(), coldQueries);
        store.unavailable = false;
    }
    main.paused = witness.paused = true;
    queries.mock.resetCalls();
    assert.deepEqual(await visuals(ids), initial);
    assert.equal(queries.mock.callCount(), coldQueries);
    main.paused = witness.paused = false;

    const edit = (id: number, value: string) =>
        db
            .update(attributeValues)
            .set({ value })
            .where(eq(attributeValues.id, id));
    const change = (id: number, data: Partial<typeof entities.$inferInsert>) =>
        db.update(entities).set(data).where(eq(entities.id, id));
    const readFirst = async () => (await visuals(ids))[0];
    const oversized = 'x'.repeat(257);
    await edit(title.id, oversized);
    queries.mock.resetCalls();
    assert.equal((await readFirst()).name, oversized);
    assert.equal(queries.mock.callCount(), coldQueries);
    assert.equal(main.run('HGET', key, 'data'), original);
    await edit(title.id, 'Cherry Red');
    assert.equal((await readFirst()).name, 'Cherry Red');
    await edit(spacing.id, '8');
    assert.equal((await readFirst()).seedingDistance, 8);
    await db
        .update(attributeDefinitions)
        .set({ defaultValue: '95' })
        .where(eq(attributeDefinitions.id, growth.id));
    assert.equal((await readFirst()).growthWindowMax, 95);

    // A revocation witnessed only by the secondary must invalidate the old primary payload.
    main.unavailable = true;
    await change(tomato.id, { state: 'draft' });
    main.unavailable = false;
    const noPlant = { id: first.id, name: 'Cherry Red', ...absent };
    assert.deepEqual(await readFirst(), noPlant);
    await change(tomato.id, { state: 'published' });
    assert.equal((await readFirst()).plantName, 'Tomato');
    await edit(link.id, '2147483648');
    assert.deepEqual(await readFirst(), noPlant);
    await edit(link.id, String(tomato.id));
    assert.equal((await readFirst()).plantName, 'Tomato');
    await change(tomato.id, { isDeleted: true });
    assert.deepEqual(await readFirst(), noPlant);
    await change(first.id, { state: 'draft' });
    assert.deepEqual(await visuals(ids), [initial[1]]);
    await change(first.id, { state: 'published' });
    assert.deepEqual(await readFirst(), noPlant);
    await change(first.id, { isDeleted: true });
    assert.deepEqual(await visuals(ids), [initial[1]]);
});
