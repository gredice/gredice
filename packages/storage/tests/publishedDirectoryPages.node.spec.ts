import assert from 'node:assert/strict';
import test from 'node:test';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    entityTypes,
    getPublishedEntitiesFormattedPage as page,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import { publicWriteFence } from '../src/cache/publicReadCache';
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

test('only canonical published directory pages with the full catalog fence can cross builds', () => {
    const prefix = 'directory-page:v1:';
    const key = `${prefix}["faq",101]`;
    for (const type of [
        'faq',
        'operation',
        'block',
        'plant',
        'plantSort',
        'plantDisease',
        'plantPest',
        'seed',
        'brand',
        'occasions',
        'hqLocations',
    ]) {
        for (const suffix of ['2', '51,1', '101,2147483647']) {
            assert.ok(
                isSharedPublicProjection(
                    `${prefix}["${type}",${suffix}]`,
                    deps,
                ),
            );
        }
    }
    for (const other of [
        '["directory-page","faq",null,101]',
        'directory-entity:1',
        key.replace('v1', 'v2'),
        key.replace('faq', 'FAQ'),
        key.replace('faq', 'unreviewed'),
        key.replace('faq', 'faq:private'),
        key.replace(',', ', '),
        `${key}:draft`,
        `${key}\n`,
        ...[
            '0',
            '1',
            '102',
            '02',
            '2.0',
            '1e2',
            '"101"',
            'null',
            '101,0',
            '101,-1',
            '101,01',
            '101,1.5',
            '101,"1"',
            '101,null',
            '101,2147483648',
            '101,10000000000',
            '101,1,"viewer"',
        ].map((values) => `${prefix}["faq",${values}]`),
    ])
        assert.ok(!isSharedPublicProjection(other, deps), other);
    for (const changed of [
        ...tables.map((table) => tables.filter((t) => t !== table)),
        [...tables, 'users'],
    ])
        assert.ok(
            !isSharedPublicProjection(key, publicReadDependencies(changed)),
        );
});

test('published pages reuse SQL results across builds and revoke edited or hidden rows', async (t) => {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = { ...env, VERCEL_ENV: 'production' };
    const build = (id: string) => {
        process.env.VERCEL_DEPLOYMENT_ID = `directory-${id}`;
        process.env.VERCEL_GIT_COMMIT_SHA = `commit-${id}`;
    };
    build('a');
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;

    const types = await db
        .insert(entityTypes)
        .values([
            { name: 'faq', label: 'FAQ' },
            { name: 'operation', label: 'Operation' },
        ])
        .returning();
    const faq = { entityTypeName: 'faq', state: 'published' };
    const rows = await db
        .insert(entities)
        .values([
            faq,
            { ...faq, state: 'draft' },
            faq,
            { ...faq, isDeleted: true },
            faq,
            { entityTypeName: 'operation', state: 'published' },
        ])
        .returning();
    const [first, draft, second, , third] = rows;
    const [definition] = await db
        .insert(attributeDefinitions)
        .values({
            entityTypeName: 'faq',
            category: 'information',
            name: 'name',
            label: 'Question',
            dataType: 'string',
        })
        .returning();
    const [title] = await db
        .insert(attributeValues)
        .values({
            entityTypeName: 'faq',
            entityId: first.id,
            attributeDefinitionId: definition.id,
            value: 'Question',
        })
        .returning();
    t.after(async () => {
        await db
            .delete(attributeValues)
            .where(eq(attributeValues.id, title.id));
        await db
            .delete(attributeDefinitions)
            .where(eq(attributeDefinitions.id, definition.id));
        await db.delete(entities).where(
            inArray(
                entities.id,
                rows.map((row) => row.id),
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
    const read = (limit = 101, afterId?: number) =>
        page('faq', { limit, afterId });
    const ids = (items: Awaited<ReturnType<typeof read>>) =>
        items.map(({ id }) => id);
    const original = await read();
    const faqQueries = queries.mock.callCount();
    assert.equal(faqQueries, 4);
    assert.ok(main.fills.has(deps));
    assert.deepEqual(ids(original), [first.id, second.id, third.id]);
    assert.deepEqual(ids(await read(2)), [first.id, second.id]);
    assert.deepEqual(ids(await read(2, first.id)), [second.id, third.id]);
    assert.deepEqual(await read(2, third.id), []);
    queries.mock.resetCalls();
    const operations = await page('operation', { limit: 101 });
    const operationQueries = queries.mock.callCount();
    assert.ok(operationQueries > 0);
    assert.equal(operations[0].entityType.name, 'operation');
    const unreviewed = () => page('unreviewed', { limit: 101 });
    await unreviewed();
    assert.deepEqual(await read(1), original.slice(0, 1));

    build('b');
    queries.mock.resetCalls();
    assert.deepEqual(await read(), original);
    assert.deepEqual(await page('operation', { limit: 101 }), operations);
    assert.deepEqual(await read(2), original.slice(0, 2));
    assert.deepEqual(await read(2, first.id), original.slice(1));
    assert.deepEqual(await read(2, third.id), []);
    assert.equal(queries.mock.callCount(), 0);
    t.diagnostic(
        JSON.stringify({
            faqQueries,
            operationQueries,
            repeatQueries: queries.mock.callCount(),
        }),
    );

    await unreviewed();
    await unreviewed();
    assert.equal(queries.mock.callCount(), 1, 'unknown types stay build-local');
    queries.mock.resetCalls();
    assert.deepEqual(await read(1), original.slice(0, 1));
    assert.equal(queries.mock.callCount(), faqQueries, 'no lookahead');
    process.env.VERCEL_ENV = 'preview';
    queries.mock.resetCalls();
    assert.deepEqual(await read(), original);
    assert.equal(queries.mock.callCount(), faqQueries);
    process.env.VERCEL_ENV = 'production';

    for (const store of [main, witness]) {
        store.unavailable = true;
        queries.mock.resetCalls();
        assert.deepEqual(await read(), original);
        assert.equal(queries.mock.callCount(), faqQueries);
        store.unavailable = false;
    }
    const fence = publicWriteFence();
    await fence.before(['attribute_values']);
    main.fills.clear();
    queries.mock.resetCalls();
    assert.deepEqual(await read(), original);
    assert.equal(queries.mock.callCount(), faqQueries);
    assert.equal(main.fills.size, 0, 'pending writes prevent fills');
    await fence.finish();

    assert.deepEqual(await read(), original);
    assert.ok(main.fills.has(deps));
    await db
        .update(attributeValues)
        .set({ value: 'Updated' })
        .where(eq(attributeValues.id, title.id));
    assert.deepEqual((await read())[0].information, { name: 'Updated' });
    // The primary still holds the old page. Only the secondary saw the revocation.
    main.unavailable = true;
    await db
        .update(entities)
        .set({ state: 'draft' })
        .where(eq(entities.id, first.id));
    main.unavailable = false;
    build('a');
    assert.deepEqual(ids(await read()), [second.id, third.id]);
    assert.deepEqual(ids(await read(2, first.id)), [second.id, third.id]);
    await db
        .update(entities)
        .set({ isDeleted: true })
        .where(eq(entities.id, second.id));
    assert.deepEqual(ids(await read(2, first.id)), [third.id]);
    assert.deepEqual(ids(await read()), [third.id]);
    await db
        .update(entities)
        .set({ state: 'published' })
        .where(eq(entities.id, draft.id));
    assert.deepEqual(ids(await read()), [draft.id, third.id]);
});
