import assert from 'node:assert/strict';
import test from 'node:test';
import type { FaqData } from '@gredice/directory-types';
import {
    attributeDefinitions,
    attributeValues,
    getPublishedEntityFormatted as detail,
    entities,
    entityTypes,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import { publicWriteFence } from '../src/cache/publicReadCache';
import {
    isSharedPublicProjection,
    publicReadDependencies,
} from '../src/cache/publicReadProjections';
import { preparePublicCache } from './helpers/publicCache';

const reviewed = [
    'faq',
    'plant',
    'plantSort',
    'plantDisease',
    'plantPest',
    'seed',
    'brand',
    'operation',
    'block',
    'occasions',
    'hqLocations',
];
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

test('only versioned, typed public details with canonical int32 IDs and full catalog dependencies share', () => {
    const prefix = 'directory-entity:v1:';
    const key = `${prefix}["faq",42]`;
    for (const type of reviewed) {
        for (const id of [1, 42, 2_147_483_647]) {
            assert.ok(
                isSharedPublicProjection(`${prefix}["${type}",${id}]`, deps),
            );
        }
    }
    for (const other of [
        'entity:42',
        'directory-entity:42',
        `${prefix}42`,
        key.replace('v1', 'v2'),
        key.replace('faq', 'FAQ'),
        key.replace('faq', 'faq-category'),
        key.replace('faq', 'unreviewed'),
        key.replace('faq', 'faq:private'),
        `${key}:draft`,
        `${key}\n`,
        ...[
            '0',
            '-1',
            '+42',
            '042',
            ' 42',
            '42.0',
            '1e2',
            '"42"',
            'null',
            '2147483648',
            '10000000000',
            '42,"viewer"',
        ].map((id) => `${prefix}["faq",${id}]`),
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

test('published details reuse SQL across builds and revoke related and unpublished data', async (t) => {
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
        .values(
            [...reviewed, 'faq-category'].map((name) => ({
                name,
                label: name === 'faq' ? 'FAQ' : name,
            })),
        )
        .returning();
    const rows = await db
        .insert(entities)
        .values(
            types.map(({ name }) => ({
                entityTypeName: name,
                state: 'published',
            })),
        )
        .returning();
    const faq = rows[0];
    const category = rows.find((row) => row.entityTypeName === 'faq-category');
    assert.ok(category);
    const information = {
        name: 'choice-of-plants',
        header: 'Mogu li odabrati biljke?',
        content: 'Da. **Odaberi biljke** u aplikaciji.',
    };
    const categoryInfo = {
        name: 'usage',
        label: 'Sadnja i planiranje gredice',
    };
    const attributes = [
        ...Object.entries(information).map(([name, value]) => ({
            row: faq,
            category: 'information',
            name,
            value,
            dataType: name === 'content' ? 'markdown' : 'text',
        })),
        {
            row: faq,
            category: 'attributes',
            name: 'category',
            value: String(category.id),
            dataType: 'ref:faq-category',
        },
        ...Object.entries(categoryInfo).map(([name, value]) => ({
            row: category,
            category: 'information',
            name,
            value,
            dataType: 'text',
        })),
    ];
    const definitions = await db
        .insert(attributeDefinitions)
        .values(
            attributes.map(({ row, category, name, dataType }) => ({
                entityTypeName: row.entityTypeName,
                category,
                name,
                label: name,
                dataType,
                required: true,
            })),
        )
        .returning();
    const values = await db
        .insert(attributeValues)
        .values(
            attributes.map(({ row, value }, index) => ({
                entityId: row.id,
                entityTypeName: row.entityTypeName,
                attributeDefinitionId: definitions[index].id,
                value,
            })),
        )
        .returning();
    t.after(async () => {
        const ids = rows.map(({ id }) => id);
        await db
            .delete(attributeValues)
            .where(inArray(attributeValues.entityId, ids));
        await db.delete(attributeDefinitions).where(
            inArray(
                attributeDefinitions.id,
                definitions.map(({ id }) => id),
            ),
        );
        await db.delete(entities).where(inArray(entities.id, ids));
        await db.delete(entityTypes).where(
            inArray(
                entityTypes.id,
                types.map(({ id }) => id),
            ),
        );
    });

    const queries = t.mock.method(db._.session, 'prepareQuery');
    const read = () => detail<FaqData>(faq.id, 'faq');
    for (const id of [
        0,
        -1,
        1.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        2_147_483_648,
    ]) {
        assert.equal(await detail(id, 'faq'), null);
    }
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(await detail(faq.id, 'plant'), null);
    assert.equal(await detail(2_147_483_647, 'faq'), null);
    assert.equal(main.fills.size, 0);

    queries.mock.resetCalls();
    const original = await read();
    const faqQueries = queries.mock.callCount();
    assert.equal(faqQueries, 5);
    assert.ok(original);
    assert.deepEqual(JSON.parse(JSON.stringify(original)), {
        id: faq.id,
        entityType: { id: types[0].id, name: 'faq', label: 'FAQ' },
        slug: 'choice-of-plants',
        information,
        attributes: {
            category: { id: category.id, information: categoryInfo },
        },
        createdAt: faq.createdAt.toISOString(),
        updatedAt: faq.updatedAt.toISOString(),
    } satisfies FaqData);
    const payload = main.fills.get(deps);
    assert.ok(payload);
    const others = rows.filter(
        (row) => row.id !== faq.id && row.id !== category.id,
    );
    const readOthers = () =>
        Promise.all(others.map((row) => detail(row.id, row.entityTypeName)));
    const otherDetails = await readOthers();
    assert.deepEqual(
        otherDetails.map((entry) => entry?.entityType?.name),
        reviewed.slice(1),
    );
    const unreviewed = () => detail(category.id, 'faq-category');
    assert.ok(await unreviewed());

    build('b');
    queries.mock.resetCalls();
    assert.deepEqual(await read(), original);
    assert.deepEqual(await readOthers(), otherDetails);
    const repeatQueries = queries.mock.callCount();
    assert.equal(repeatQueries, 0);
    t.diagnostic(
        JSON.stringify({
            faqQueries,
            reviewedTypes: reviewed.length,
            repeatQueries,
        }),
    );
    assert.ok(await unreviewed());
    assert.ok(await unreviewed());
    assert.equal(
        queries.mock.callCount(),
        1,
        'unreviewed detail stays build-local',
    );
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
    assert.equal(main.fills.size, 0);
    await fence.finish();

    assert.deepEqual(await read(), original);
    const stored = main.run('HGET', payload, 'data');
    for (const mismatch of [
        { id: category.id },
        { entityType: { name: 'plant' } },
    ]) {
        main.run(
            'HSET',
            payload,
            'data',
            JSON.stringify({
                __grediceCacheEnvelope: 'v1',
                value: { ...original, ...mismatch },
            }),
        );
        queries.mock.resetCalls();
        assert.deepEqual(await read(), original);
        assert.equal(queries.mock.callCount(), faqQueries);
    }
    main.run('HSET', payload, 'data', stored);

    const label = values.find((row) => row.value === categoryInfo.label);
    assert.ok(label);
    await db
        .update(attributeValues)
        .set({ value: 'Updated' })
        .where(eq(attributeValues.id, label.id));
    assert.equal(
        (await read())?.attributes.category.information.label,
        'Updated',
    );
    await db
        .update(entities)
        .set({ state: 'draft' })
        .where(eq(entities.id, category.id));
    assert.equal((await read())?.attributes.category, null);
    await db
        .update(entities)
        .set({ state: 'published' })
        .where(eq(entities.id, category.id));
    assert.equal(
        (await read())?.attributes.category.information.label,
        'Updated',
    );

    // Only the second witness observes the unpublish. The old payload survives.
    main.unavailable = true;
    await db
        .update(entities)
        .set({ state: 'draft' })
        .where(eq(entities.id, faq.id));
    main.unavailable = false;
    build('a');
    main.fills.clear();
    assert.equal(await read(), null);
    assert.equal(main.fills.size, 0);
    await db
        .update(entities)
        .set({ state: 'published' })
        .where(eq(entities.id, faq.id));
    assert.ok(await read());
    await db
        .update(entityTypes)
        .set({ isDeleted: true })
        .where(eq(entityTypes.id, types[0].id));
    assert.equal(await read(), null);
    await db
        .update(entityTypes)
        .set({ isDeleted: false })
        .where(eq(entityTypes.id, types[0].id));
    assert.ok(await read());
    await db
        .update(entities)
        .set({ isDeleted: true })
        .where(eq(entities.id, faq.id));
    assert.equal(await read(), null);
});
