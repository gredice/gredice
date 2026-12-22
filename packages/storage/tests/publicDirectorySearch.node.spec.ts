import assert from 'node:assert/strict';
import test from 'node:test';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    entitySearchDocuments,
    entityTypes,
    refreshEntitySearchDocument,
    searchDirectoryEntities,
} from '@gredice/storage';
import { and, eq, inArray } from 'drizzle-orm';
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

test('only published credit targets and bounded first-page directory searches share across builds', () => {
    const targets = 'www:directory-credit-targets:v1:';
    const search = '["directory-search","v1","rajcica",[],[],2,null,null]';
    const reviewed = [
        ...[
            'plant',
            'plantSort',
            'plantDisease',
            'plantPest',
            'block',
            'operation',
        ].map((type) => targets + type),
        search,
        search.replace('rajcica', 'ra').replace(',2,', ',21,'),
        search.replace('rajcica', 'a'.repeat(32)),
    ];
    for (const key of reviewed) {
        assert.ok(isSharedPublicProjection(key, deps), key);
        for (const changed of [
            ...tables.map((table) => tables.filter((t) => t !== table)),
            [...tables, 'users'],
        ]) {
            assert.ok(
                !isSharedPublicProjection(key, publicReadDependencies(changed)),
            );
        }
    }
    for (const key of [
        `${targets}seed`,
        `${targets}plant:42`,
        `${targets.replace('v1', 'v2')}plant`,
        '["directory-search","rajcica",[],[],2,null]',
        search.replace('v1', 'v2'),
        ...['a', 'r2', 'a'.repeat(33), 'Rajčica', 'ra or sa', 'a-b', 'a*'].map(
            (q) => search.replace('rajcica', q),
        ),
        search.replace('[],[]', '["plant"],[]'),
        search.replace('[],[]', '[],["plants"]'),
        search.replace(',2,', ',20,'),
        search.replace('null,null', '{"id":1},null'),
        search.replace('null,null', 'null,"artwork"'),
        search.replace('null,null', 'null,null,"viewer"'),
        `${search}\n`,
    ])
        assert.ok(!isSharedPublicProjection(key, deps), key);
});

test('public search reuses the same payload and revokes results across builds', async (t) => {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'a',
    };
    delete process.env.NEXT_PUBLIC_BLOCK_IMAGE_VERSION;
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;

    const entityTypeName = 'block';
    const [type] = await db
        .insert(entityTypes)
        .values({ name: entityTypeName, label: 'Block' })
        .returning();
    const [entity] = await db
        .insert(entities)
        .values({ entityTypeName, state: 'published' })
        .returning();
    const [name] = await db
        .insert(attributeDefinitions)
        .values({
            entityTypeName,
            category: 'information',
            name: 'name',
            label: 'Name',
            dataType: 'text',
        })
        .returning();
    await db.insert(attributeValues).values({
        entityTypeName,
        entityId: entity.id,
        attributeDefinitionId: name.id,
        value: 'Žutablokproba',
    });
    await refreshEntitySearchDocument(entity.id);
    t.after(async () => {
        await db
            .delete(entitySearchDocuments)
            .where(eq(entitySearchDocuments.entityId, entity.id));
        await db
            .delete(attributeValues)
            .where(eq(attributeValues.entityId, entity.id));
        await db
            .delete(attributeDefinitions)
            .where(eq(attributeDefinitions.id, name.id));
        await db.delete(entities).where(eq(entities.id, entity.id));
        await db.delete(entityTypes).where(eq(entityTypes.id, type.id));
    });

    const primary = t.mock.method(main.client, 'eval');
    const secondary = t.mock.method(witness.client, 'eval');
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const read = (limit = 2) =>
        searchDirectoryEntities({ query: 'zutablokproba', limit });
    const result = await searchDirectoryEntities({
        query: '  ŽUTABLOKPROBA ',
        limit: 2,
    });
    assert.equal(result[0]?.entityId, entity.id);
    assert.ok(queries.mock.callCount() > 0);
    const payload = main.fills.get(deps);
    assert.ok(payload);
    const expiration = main.run('PEXPIRETIME', payload);
    assert.ok(main.run('TTL', payload) <= 86_400);
    process.env.VERCEL_DEPLOYMENT_ID = 'b';
    queries.mock.resetCalls();
    assert.deepEqual(await read(), result);
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(primary.mock.callCount(), 3, 'two probes and one fill');
    assert.equal(secondary.mock.callCount(), 2);
    assert.equal(main.run('PEXPIRETIME', payload), expiration);
    assert.equal(main.run('DBSIZE'), 2);
    assert.equal(witness.run('DBSIZE'), 1);

    // Keep distinct result limits and deployment-dependent image URLs isolated.
    assert.deepEqual(await read(21), result);
    assert.ok(queries.mock.callCount() > 0);
    process.env.NEXT_PUBLIC_BLOCK_IMAGE_VERSION = 'changed';
    assert.match((await read())[0].imageUrl ?? '', /\?v=changed$/u);
    delete process.env.NEXT_PUBLIC_BLOCK_IMAGE_VERSION;
    for (const store of [main, witness]) {
        store.unavailable = true;
        queries.mock.resetCalls();
        assert.deepEqual(await read(), result);
        assert.ok(queries.mock.callCount() > 0);
        store.unavailable = false;
    }

    // Only the secondary witness saw the unpublish. The search index still
    // has the published document, so the live query must recheck visibility.
    main.unavailable = true;
    await db
        .update(entities)
        .set({ state: 'draft' })
        .where(eq(entities.id, entity.id));
    main.unavailable = false;
    process.env.VERCEL_DEPLOYMENT_ID = 'a';
    assert.deepEqual(await read(), []);
    assert.deepEqual(await read(21), []);
    await db
        .update(entities)
        .set({ state: 'published' })
        .where(eq(entities.id, entity.id));
    assert.deepEqual(await read(), result);
    const hiddenTypes = await db
        .update(entityTypes)
        .set({ isDeleted: true })
        .where(
            and(
                eq(entityTypes.name, entityTypeName),
                eq(entityTypes.isDeleted, false),
            ),
        )
        .returning({ id: entityTypes.id });
    try {
        assert.deepEqual(await read(), []);
    } finally {
        await db
            .update(entityTypes)
            .set({ isDeleted: false })
            .where(
                inArray(
                    entityTypes.id,
                    hiddenTypes.map((row) => row.id),
                ),
            );
    }
    assert.deepEqual(await read(), result);
    await db
        .update(entities)
        .set({ isDeleted: true })
        .where(eq(entities.id, entity.id));
    assert.deepEqual(await read(), []);
});
