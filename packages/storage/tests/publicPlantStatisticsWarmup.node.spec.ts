import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    entities,
    events,
    getPublicPlantStatisticsCounts,
    knownEventTypes,
    publicReadCached,
    warmPublicContentCache as warm,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { preparePublicCache } from './helpers/publicCache';

// Match the public statistics route, independently of the warmer.
const tables = ['entities', 'entity_types', 'events:plant-placements'];
const read = () =>
    publicReadCached(
        'statistics:plants:v1',
        getPublicPlantStatisticsCounts,
        tables,
    );

test('hourly maintenance fills only confirmed plant statistics misses', async (t) => {
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;
    const claim = t.mock.method(main.client, 'set', async () => 'OK');
    const [plants, sorts, placements] = await getPublicPlantStatisticsCounts();
    const queries = t.mock.method(db._.session, 'prepareQuery');

    witness.unavailable = true;
    await warm();
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(claim.mock.callCount(), 0);
    witness.unavailable = false;

    // A failed count leaves the key cold and the other warmers can proceed.
    const warning = t.mock.method(console, 'warn', () => {});
    queries.mock.mockImplementationOnce(() => {
        throw new Error('private database details');
    });
    await warm();
    assert.equal(warning.mock.callCount(), 1);
    assert.doesNotMatch(
        JSON.stringify(warning.mock.calls[0].arguments),
        /private/,
    );
    assert.ok(main.fills.has('["cms_pages"]'));
    assert.ok(!main.fills.has(JSON.stringify(tables)));
    assert.equal(claim.mock.callCount(), 1, 'one shared lease');

    queries.mock.resetCalls();
    await warm();
    const key = main.fills.get(JSON.stringify(tables));
    assert.ok(key);
    assert.deepEqual(await read(), [plants, sorts, placements]);
    assert.equal(
        queries.mock.callCount(),
        1,
        'one aggregate and a foreground hit',
    );
    const ttl = main.run('TTL', key);
    assert.ok(ttl > 86_340 && ttl <= 86_400);

    main.run('EXPIRE', key, '120');
    queries.mock.resetCalls();
    claim.mock.resetCalls();
    await warm();
    assert.deepEqual(await read(), [plants, sorts, placements]);
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(claim.mock.callCount(), 0);
    assert.ok(main.run('TTL', key) <= 120, 'hits preserve the original expiry');

    const aggregateId = randomUUID();
    await db.insert(events).values({
        type: knownEventTypes.raisedBedFields.plantPlace,
        aggregateId,
        version: 1,
    });
    t.after(async () => {
        await db.delete(events).where(eq(events.aggregateId, aggregateId));
    });
    queries.mock.resetCalls();
    await warm();
    assert.deepEqual(await read(), [plants, sorts, placements + 1]);
    assert.equal(queries.mock.callCount(), 1, 'refill after placement');

    const [plant] = await db
        .insert(entities)
        .values({ entityTypeName: 'plant', state: 'published' })
        .returning({ id: entities.id });
    t.after(async () => {
        await db.delete(entities).where(eq(entities.id, plant.id));
    });
    queries.mock.resetCalls();
    assert.deepEqual(await read(), [plants + 1, sorts, placements + 1]);
    assert.equal(
        queries.mock.callCount(),
        1,
        'publication invalidates immediately',
    );
});
