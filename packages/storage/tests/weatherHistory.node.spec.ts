import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { TableClient, type TransactionAction } from '@azure/data-tables';
import { sql } from 'drizzle-orm';
import { checkHistory, copyHistory } from '../scripts/weatherHistoryMigration';
import {
    getWeatherHistory,
    getWeatherHistoryBounds,
    getWeatherHistoryPage,
    insertWeatherHistory,
} from '../src/repositories/weatherHistoryRepo';
import { weatherHistory } from '../src/schema/weatherHistorySchema';
import { storage } from '../src/storage';
import { weatherClient, weatherTable } from '../src/weather/weatherTable';
import { createTestDb } from './testDb';

function fixture(t: TestContext) {
    type Entity = {
        partitionKey: string;
        rowKey: string;
        payload: string;
        etag: string;
    };
    const entities = new Map<string, Entity>();
    let revision = 0;
    const state = { loseAck: false, outage: false, queries: 0 };
    t.mock.method(
        TableClient.prototype,
        'getEntity',
        async (_partition: string, key: string) => {
            if (state.outage) throw new Error('redacted request');
            const entity = entities.get(key);
            if (!entity)
                throw Object.assign(new Error('missing'), { statusCode: 404 });
            return entity;
        },
    );
    t.mock.method(
        TableClient.prototype,
        'submitTransaction',
        async (actions: TransactionAction[]) => {
            assert.ok(actions.length <= 100);
            for (const [mode, entity, , options] of actions) {
                const existing = entities.get(entity.rowKey);
                if (
                    mode === 'create'
                        ? existing
                        : existing?.etag !== options?.etag
                )
                    throw new Error('conflict');
            }
            for (const [, entity] of actions) {
                const payload = entity.payload;
                assert.equal(typeof payload, 'string');
                entities.set(entity.rowKey, {
                    ...entity,
                    payload: String(payload),
                    etag: String(++revision),
                });
            }
            if (state.loseAck) {
                state.loseAck = false;
                throw new Error('lost ACK');
            }
            return { subResponses: actions.map(() => ({ status: 204 })) };
        },
    );
    t.mock.method(
        TableClient.prototype,
        'listEntities',
        ({
            queryOptions: { filter },
        }: {
            queryOptions: { filter: string };
        }) => {
            state.queries++;
            const match =
                /^PartitionKey eq 'history-v1' and RowKey (gt|ge) '([^']+)' and RowKey le '([^']+)'$/.exec(
                    filter,
                );
            assert.ok(match);
            const [, op, start, end] = match;
            const keys = Array.from(entities.keys())
                .sort()
                .filter(
                    (key) =>
                        (op === 'gt' ? key > start : key >= start) &&
                        key <= end,
                );
            return {
                async *byPage({ maxPageSize }: { maxPageSize: number }) {
                    assert.ok(maxPageSize <= 1000);
                    yield [];
                    for (const key of keys) yield [entities.get(key)];
                },
            };
        },
    );
    const table = weatherTable(
        weatherClient(async () => assert.fail('Unexpected Azure connection')),
    );
    return { table, state, entities };
}

test('migrates ordered microsecond ties, serves cold reads and safely restores an Azure suffix', async (t) => {
    const db = createTestDb();
    const { table, state, entities } = fixture(t);
    const previous = process.env.WEATHER_HISTORY_SOURCE;
    const previousAttribution = process.env.WEATHER_DB_ATTRIBUTION;
    const logs = t.mock.method(console, 'info', () => {});
    delete process.env.WEATHER_DB_ATTRIBUTION;
    t.after(() => {
        if (previousAttribution === undefined)
            delete process.env.WEATHER_DB_ATTRIBUTION;
        else process.env.WEATHER_DB_ATTRIBUTION = previousAttribution;
        if (previous === undefined) delete process.env.WEATHER_HISTORY_SOURCE;
        else process.env.WEATHER_HISTORY_SOURCE = previous;
    });
    process.env.WEATHER_HISTORY_SOURCE = 'postgres';
    const from = new Date('2026-03-29T00:00:00.123Z');
    const to = new Date('2026-03-29T01:00:00.000Z');
    await db.insert(weatherHistory).values([
        { id: 49, recordedAt: from, temperature: -1.7 },
        {
            id: 31,
            recordedAt: sql`'2026-03-29 00:00:00.123456'::timestamp`,
            windDirection: 'NE',
        },
        {
            id: 7,
            recordedAt: sql`'2026-03-29 00:00:00.123456'::timestamp`,
            temperature: 0,
        },
        { id: 2, recordedAt: to, snowy: 0.33 },
    ]);
    const pgRows = await getWeatherHistory(from, to);
    assert.deepEqual(
        pgRows.map((r) => r.id),
        [49, 7, 31, 2],
    );
    const bounds = await getWeatherHistoryBounds();
    const options = { from, to, limit: 2 };
    const first = await getWeatherHistoryPage(options);
    assert.ok(first.nextCursor);
    const last = await getWeatherHistoryPage({
        ...options,
        cursor: first.nextCursor,
    });
    assert.deepEqual(
        last.items.map((r) => r.id),
        [31, 2],
    );

    assert.equal(logs.mock.callCount(), 0);
    state.loseAck = true;
    await assert.rejects(copyHistory(table), /lost ACK/);
    assert.deepEqual(await copyHistory(table), { count: 0, more: false });
    await assert.rejects(table.readyHead(), /not verified/);
    const entry = Array.from(entities.values()).find((e) =>
        e.rowKey.startsWith('r'),
    );
    assert.ok(entry);
    const saved = entry.payload;
    entry.payload = JSON.stringify({ ...JSON.parse(saved), rain: 55 });
    await assert.rejects(checkHistory(table, 'seal'), /values differ/);
    entry.payload = saved;
    assert.equal((await checkHistory(table, 'verify')).ready, false);
    assert.equal((await checkHistory(table, 'seal')).ready, true);
    await assert.rejects(copyHistory(table), /activated/);
    const head = entities.get('head');
    assert.ok(head);
    const valid = head.payload;
    head.payload = JSON.stringify({
        ...JSON.parse(valid),
        database: 'a'.repeat(64),
    });
    await assert.rejects(checkHistory(table, 'restore'), /migration state/);
    head.payload = valid;

    process.env.WEATHER_HISTORY_SOURCE = 'azure';
    process.env.WEATHER_DB_ATTRIBUTION = '1';
    const statements = t.mock.method(storage()._.session, 'prepareQuery');
    assert.deepEqual(await getWeatherHistory(from, to), pgRows);
    assert.deepEqual(logs.mock.calls[0].arguments, [
        'weather.database',
        { source: 'azure', operation: 'range' },
    ]);
    assert.deepEqual(await getWeatherHistoryPage(options), first);
    assert.deepEqual(
        await getWeatherHistoryPage({ ...options, cursor: first.nextCursor }),
        last,
    );
    assert.deepEqual(await getWeatherHistoryBounds(), bounds);
    assert.deepEqual(
        (await getWeatherHistory(from, from)).map((r) => r.id),
        [49],
    );
    assert.deepEqual(await getWeatherHistory(to, from), []);
    const before = state.queries;
    await assert.rejects(
        getWeatherHistoryPage({
            ...options,
            from: to,
            cursor: first.nextCursor,
        }),
        /cursor/,
    );
    assert.equal(state.queries, before);
    const now = new Date('2026-03-29T02:00:02.321Z');
    state.loseAck = true;
    assert.deepEqual(
        await insertWeatherHistory(
            { rain: 0.2, temperature: 1.234567890123 },
            now,
        ),
        {
            id: 50,
        },
    );
    assert.deepEqual(
        await insertWeatherHistory({ rain: 1 }, new Date('2026-03-29T02:01Z')),
        { id: 50 },
    );
    assert.equal((await getWeatherHistory(now))[0].rain, 0.2);
    assert.deepEqual(await getWeatherHistoryBounds(), { ...bounds, to: now });
    const log = t.mock.method(console, 'error', () => {});
    state.outage = true;
    await assert.rejects(getWeatherHistoryBounds(), /history unavailable/);
    await assert.rejects(insertWeatherHistory({}, now), /history unavailable/);
    assert.doesNotMatch(
        JSON.stringify(log.mock.calls.map((c) => c.arguments)),
        /redacted request/,
    );
    state.outage = false;
    assert.equal(
        statements.mock.callCount(),
        0,
        'Azure must not prepare PostgreSQL queries',
    );
    statements.mock.restore();
    await assert.rejects(checkHistory(table, 'verify'), /lengths differ/);
    assert.equal((await checkHistory(table, 'restore')).restored, 1);
    assert.equal((await checkHistory(table, 'restore')).restored, 0);
    await checkHistory(table, 'verify');
    process.env.WEATHER_HISTORY_SOURCE = 'postgres';
    assert.deepEqual(await getWeatherHistoryBounds(), { ...bounds, to: now });
    assert.equal((await checkHistory(table, 'reopen')).ready, false);
    assert.ok(((await insertWeatherHistory({}))?.id ?? 0) > 50);
    assert.deepEqual(await copyHistory(table), { count: 1, more: false });
    await checkHistory(table, 'verify');
});

test('Azure requires a verified checkpoint, supports an empty table and coalesces concurrent appends', async (t) => {
    const { table } = fixture(t);
    await assert.rejects(table.readyHead(), /not verified/);
    await table.commit(null, [], true, 'a'.repeat(64));
    assert.equal((await table.readyHead()).last, null);
    const now = new Date('2026-10-25T01:00:00Z');
    assert.deepEqual(
        await Promise.all([table.append({}, now), table.append({}, now)]),
        [{ id: 1 }, { id: 1 }],
    );
    assert.equal((await table.readyHead()).count, 1);
    await assert.rejects(
        table.append({}, new Date('2026-10-25T00:00:00Z')),
        /Out-of-order/,
    );
});
