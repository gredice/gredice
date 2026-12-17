import assert from 'node:assert/strict';
import test from 'node:test';
import { foodAnchorDate, serviceAnchorDate } from '@gredice/js/pricing';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    entityRevisions,
    getEntityPriceHistory,
    getPublicCatalogPriceHistory,
    publicCatalogTables,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import { publicWriteFence } from '../src/cache/publicReadCache';
import {
    isSharedPublicProjection,
    publicReadDependencies,
} from '../src/cache/publicReadProjections';
import { preparePublicCache } from './helpers/publicCache';

const tables = [
    'attribute_definitions',
    'attribute_values',
    'entities',
    'entity_types',
    'entity_revisions',
];
const deps = publicReadDependencies(tables);
test('only the reviewed price list projections and dependencies can cross builds', () => {
    const key = `cjenik:history:v1:30:2026-09-10:2026-12-17:${'af'.repeat(32)}`;
    assert.ok(isSharedPublicProjection(key, deps));
    for (const other of [
        key.replace('v1', 'v2'),
        key.replace(':30:', ':7:'),
        key.replace(serviceAnchorDate, foodAnchorDate),
        key.replace('-12-17', '-13-17'),
        key.toUpperCase(),
        key.slice(0, -1),
        `${key}0`,
        `${key}:draft`,
        'price-history:[]:2026-12-17T00:00:00.000Z',
        'anchor-price-inputs:[]:2026-12-17T00:00:00.000Z',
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
    const packages = 'cjenik:active-packages:v1';
    const catalogDeps = publicReadDependencies(publicCatalogTables);
    assert.ok(isSharedPublicProjection(packages, catalogDeps));
    assert.ok(!isSharedPublicProjection(packages, deps));
    assert.ok(!isSharedPublicProjection(`${packages}:inactive`, catalogDeps));
    assert.ok(
        !isSharedPublicProjection(
            'entities:formatted:sunflowerPackage:state:published:locale:default:v1',
            catalogDeps,
        ),
    );
});

test('public price history reuses one day across builds, follows exact boundaries and revokes on writes', async (t) => {
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'history-a',
    };
    const expiry = Date.parse('2026-09-10T12:00:00Z');
    const cutoff = Date.parse('2026-09-10T22:00:00Z');
    const before = new Date('2026-06-01');
    const old = new Date(expiry - 30 * 86_400_000);
    const entityTypeName = 'hqLocations';
    const [definition] = await db
        .insert(attributeDefinitions)
        .values({
            entityTypeName,
            category: 'prices',
            name: 'pricePerKilometer',
            label: 'Catalog rate',
            dataType: 'number',
        })
        .returning();
    const [plant, second] = await db
        .insert(entities)
        .values(
            [1, 2].map(() => ({
                entityTypeName,
                createdAt: before,
                publishedAt: before,
                state: 'published',
            })),
        )
        .returning();
    const ids = [plant.id, second.id];
    t.after(async () => {
        await db
            .delete(entityRevisions)
            .where(inArray(entityRevisions.entityId, ids));
        await db
            .delete(attributeValues)
            .where(inArray(attributeValues.entityId, ids));
        await db.delete(entities).where(inArray(entities.id, ids));
        await db
            .delete(attributeDefinitions)
            .where(eq(attributeDefinitions.id, definition.id));
    });
    const base = { entityTypeName, attributeDefinitionId: definition.id };
    await db.insert(attributeValues).values({
        ...base,
        entityId: second.id,
        value: '4',
        createdAt: before,
        updatedAt: before,
    });
    const revision = {
        ...base,
        entityId: plant.id,
        action: 'attribute.updated',
        actorName: 'private editor',
    };
    await db.insert(entityRevisions).values([
        { ...revision, createdAt: old, previousValue: '1', nextValue: '6' },
        {
            ...revision,
            createdAt: new Date(cutoff - 1),
            previousValue: '6',
            nextValue: '5',
        },
        {
            ...revision,
            createdAt: new Date(cutoff - 1),
            previousValue: '5',
            nextValue: '8',
        },
        {
            ...revision,
            createdAt: new Date(cutoff),
            previousValue: '8',
            nextValue: '3',
        },
        {
            ...revision,
            createdAt: new Date(cutoff),
            previousValue: '3',
            nextValue: '9',
        },
        {
            ...revision,
            createdAt: new Date('2026-09-11'),
            previousValue: '9',
            nextValue: '2',
        },
    ]);
    const requests = ids.map((entityId) => ({
        key: `${entityTypeName}:${entityId}`,
        entityId,
        entityTypeName,
        attributeCategory: 'prices',
        attributeName: 'pricePerKilometer',
        currentPrice: 9,
    }));
    const [first, other] = requests;
    t.mock.timers.enable({ apis: ['Date'], now: expiry });
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const read = () => getPublicCatalogPriceHistory(requests);
    const initial = await read();
    assert.deepEqual(initial[first.key], {
        lowestPrice: 1,
        lastChangedAt: old,
        anchorPrice: null,
    });
    const coldQueries = queries.mock.callCount();
    assert.ok(coldQueries > 0);
    const key = main.fills.get(deps);
    assert.ok(key);
    const original = main.run('HGET', key, 'data');
    assert.doesNotMatch(
        original,
        /private editor|previousValue|nextState|previousState|publishedAt|actorId|attributeDefinitionId/,
    );
    process.env.VERCEL_DEPLOYMENT_ID = 'history-b';
    queries.mock.resetCalls();
    assert.deepEqual(await read(), initial);
    t.mock.timers.tick(1);
    assert.deepEqual((await read())[first.key], {
        lowestPrice: 9,
        lastChangedAt: null,
        anchorPrice: null,
    });
    t.mock.timers.setTime(cutoff - 1);
    assert.deepEqual((await read())[first.key], {
        lowestPrice: 5,
        lastChangedAt: new Date(cutoff - 1),
        anchorPrice: null,
    });
    t.mock.timers.tick(1);
    const atCutoff = await read();
    assert.deepEqual(atCutoff[first.key], {
        lowestPrice: 3,
        lastChangedAt: new Date(cutoff),
        anchorPrice: { date: serviceAnchorDate, price: 8 },
    });
    assert.equal(atCutoff[other.key].anchorPrice?.price, 4);
    assert.equal(queries.mock.callCount(), 0);
    t.diagnostic(
        JSON.stringify({
            coldQueries,
            warmAcrossBuildsAndCutoffs: queries.mock.callCount(),
        }),
    );

    process.env.VERCEL_ENV = 'preview';
    assert.deepEqual(await read(), atCutoff);
    assert.ok(queries.mock.callCount() > 0);
    process.env.VERCEL_ENV = 'production';
    // The generic reader remains independent of the public service snapshot.
    assert.deepEqual(
        await getEntityPriceHistory(requests, {
            anchorDate: serviceAnchorDate,
        }),
        atCutoff,
    );
    const custom = await getEntityPriceHistory(requests, {
        anchorDate: foodAnchorDate,
        historyDays: 0,
    });
    assert.equal(custom[first.key].anchorPrice, null);
    assert.equal(custom[first.key].lowestPrice, 3);
    await assert.rejects(
        getEntityPriceHistory(requests, { anchorDate: 'other' }),
        /Unsupported/,
    );
    const truncated = JSON.parse(original);
    truncated.value.rows.pop();
    const reordered = JSON.parse(original);
    reordered.value.rows.reverse();
    const missingBeginning = JSON.parse(original);
    missingBeginning.value.rows[0].changes.shift();
    for (const bad of [
        JSON.stringify(truncated),
        JSON.stringify(reordered),
        JSON.stringify(missingBeginning),
        JSON.stringify({ __grediceCacheEnvelope: 'v1', value: { rows: [] } }),
        'broken',
    ]) {
        main.run('HSET', key, 'data', bad);
        queries.mock.resetCalls();
        assert.deepEqual(await read(), atCutoff);
        assert.ok(queries.mock.callCount() > 0);
    }
    main.run('HSET', key, 'data', original);
    queries.mock.resetCalls();
    assert.deepEqual(
        Object.keys(await getPublicCatalogPriceHistory(requests.toReversed())),
        [other.key, first.key],
    );
    assert.ok(queries.mock.callCount() > 0);
    assert.equal(
        (
            await getPublicCatalogPriceHistory([
                { ...first, currentPrice: 0.5 },
                other,
            ])
        )[first.key].lowestPrice,
        0.5,
    );
    assert.deepEqual(await read(), atCutoff);

    for (const store of [main, witness]) {
        store.unavailable = true;
        queries.mock.resetCalls();
        assert.deepEqual(await read(), atCutoff);
        assert.ok(queries.mock.callCount() > 0);
        store.unavailable = false;
    }
    const fence = publicWriteFence();
    await fence.before(['attribute_values']);
    queries.mock.resetCalls();
    assert.deepEqual(await read(), atCutoff);
    assert.ok(queries.mock.callCount() > 0);
    await fence.finish();
    await read();
    // A write seen by only the secondary witness must invalidate the primary.
    main.unavailable = true;
    await db
        .update(attributeValues)
        .set({ value: '7', updatedAt: before })
        .where(eq(attributeValues.entityId, second.id));
    main.unavailable = false;
    assert.equal((await read())[other.key].anchorPrice?.price, 7);
    await db.insert(entityRevisions).values({
        ...revision,
        previousValue: '9',
        nextValue: '0.25',
        createdAt: new Date(),
    });
    assert.equal((await read())[first.key].lowestPrice, 0.25);
    main.fills.clear();
    await db
        .update(entities)
        .set({ state: 'draft' })
        .where(eq(entities.id, plant.id));
    assert.equal((await read())[first.key], undefined);
    assert.ok(!main.fills.has(deps));
    await db
        .update(entities)
        .set({ state: 'published', isDeleted: true })
        .where(eq(entities.id, plant.id));
    assert.equal((await read())[first.key], undefined);
    assert.ok(!main.fills.has(deps));
    await db
        .update(entities)
        .set({ isDeleted: false })
        .where(eq(entities.id, plant.id));
    assert.equal((await read())[first.key].lowestPrice, 0.25);
    await db
        .update(attributeDefinitions)
        .set({ name: 'retired' })
        .where(eq(attributeDefinitions.id, definition.id));
    assert.deepEqual((await read())[first.key], {
        lowestPrice: 9,
        lastChangedAt: null,
        anchorPrice: null,
    });
    await db
        .update(attributeDefinitions)
        .set({ name: 'pricePerKilometer' })
        .where(eq(attributeDefinitions.id, definition.id));
    await read();
    queries.mock.resetCalls();
    t.mock.timers.setTime(Date.parse('2026-09-11'));
    assert.equal(
        (await read())[first.key].lastChangedAt?.getTime(),
        Date.now(),
    );
    assert.ok(queries.mock.callCount() > 0);

    // Excessive breakpoints stay live without truncating the current price.
    await db.insert(entityRevisions).values(
        Array.from({ length: 65 }, (_, i) => ({
            ...revision,
            createdAt: new Date(Date.now() + i + 1),
            previousValue: '2',
            nextValue: '0.01',
        })),
    );
    main.fills.clear();
    assert.equal((await read())[first.key].lowestPrice, 0.25);
    t.mock.timers.tick(1);
    assert.equal((await read())[first.key].lowestPrice, 0.01);
    assert.ok(!main.fills.has(deps));

    const customRequest = { ...first, key: 'not-a-catalog-key' };
    await getPublicCatalogPriceHistory([customRequest]);
    process.env.VERCEL_DEPLOYMENT_ID = 'history-c';
    queries.mock.resetCalls();
    await getPublicCatalogPriceHistory([customRequest]);
    assert.ok(queries.mock.callCount() > 0);
});
