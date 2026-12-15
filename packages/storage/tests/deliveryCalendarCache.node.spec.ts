import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
    autoCloseUpcomingSlots,
    createDeliveryRequest,
    createPickupLocation,
    listTimeSlotsPage,
    redisFailFastClient,
    TimeSlotStatuses,
    timeSlots,
    updatePickupLocation,
} from '@gredice/storage';
import { sql } from 'drizzle-orm';
import { createTestDb } from './testDb';

// Keep the repository, codec, deployment scope and Drizzle fences in the test.
// Model each witness independently on runners without local Redis binaries.
function installWitnesses(t: TestContext) {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        GREDICE_TEST_PUBLIC_CACHE: '1',
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'calendar-a',
    };
    const payloads = new Map<string, string[]>();
    const unavailable = new Set<string>();
    const writes: string[] = [];
    for (const store of ['gredice', 'plants'] as const) {
        const prefix = store.toUpperCase();
        process.env[`${prefix}_SILO_KV_REST_API_URL`] = 'http://127.0.0.1:1';
        process.env[`${prefix}_SILO_KV_REST_API_TOKEN`] = 'fixture';
        const client = redisFailFastClient(store, { timeoutMs: 2000 });
        assert.ok(client);
        const versions = new Map<string, string>();
        t.mock.method(
            client,
            'eval',
            async (script: string, keys: string[], args: string[]) => {
                if (unavailable.has(store)) throw new Error('Offline');
                const tables: string[] = JSON.parse(args[0]);
                if (args.length === 2) {
                    if (script.includes('HSETNX')) {
                        for (const table of tables) {
                            writes.push(`${store}:${table}`);
                            versions.set(table, args[1]);
                        }
                    }
                    return ['epoch'];
                }
                const version = [
                    'epoch',
                    ...tables.map((table) => versions.get(table) ?? '-'),
                ].join('/');
                if (args.length === 5) {
                    if (args[1] === version)
                        payloads.set(keys[1], args.slice(1, 4));
                    return 1;
                }
                const hit = payloads.get(keys[1]);
                return hit?.[0] === version ? hit : [version];
            },
        );
    }
    return { unavailable, writes };
}

test('the public calendar survives deploys and idle closes, but tracks slot and pickup changes', async (t) => {
    const { unavailable, writes } = installWitnesses(t);
    const db = createTestDb();
    const locationId = await createPickupLocation({
        name: 'Calendar',
        street1: 'Testna 1',
        city: 'Zagreb',
        postalCode: '10000',
    });
    const deadline = new Date('2186-06-01T08:00:00Z');
    const slot = {
        locationId,
        type: 'delivery',
        startAt: new Date('2186-06-03T08:00:00Z'),
        endAt: new Date('2186-06-03T10:00:00Z'),
    };
    const later = sql`timestamp '2186-06-03 08:00:00.000123'`;
    const ids = await db
        .insert(timeSlots)
        .values([
            slot,
            { ...slot, type: 'pickup', startAt: later, closesAt: deadline },
            { ...slot, startAt: later, status: TimeSlotStatuses.ARCHIVED },
        ])
        .returning({ id: timeSlots.id });
    const filter = {
        fromDate: new Date('2186-05-04T09:00:00Z'),
        toDate: new Date('2186-06-03T09:00:00Z'),
        status: [
            TimeSlotStatuses.SCHEDULED,
            TimeSlotStatuses.CLOSED,
            TimeSlotStatuses.ARCHIVED,
        ],
    };
    const calendar = () => listTimeSlotsPage(filter, { limit: 101 });
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const cold = await calendar();
    assert.deepEqual(
        cold.map(({ id }) => ({ id })),
        ids,
    );
    assert.equal(queries.mock.callCount(), 1);
    queries.mock.resetCalls();
    process.env.VERCEL_DEPLOYMENT_ID = 'calendar-b';
    assert.deepEqual(await calendar(), cold);
    assert.equal(cold[1].cursorStartAt, '2186-06-03T08:00:00.000123Z');
    assert.deepEqual(
        await listTimeSlotsPage(
            { ...filter, toDate: slot.startAt },
            { limit: 5 },
        ),
        cold.slice(0, 1),
    );
    for (const [i, row] of cold.entries()) {
        const page = await listTimeSlotsPage(
            { ...filter, fromDate: new Date(filter.fromDate.getTime() + 1) },
            { limit: 1, after: { id: row.id, startAt: row.cursorStartAt } },
        );
        assert.deepEqual(page, cold.slice(i + 1, i + 2));
    }
    assert.equal(
        queries.mock.callCount(),
        0,
        'rolling dates and cursors reuse the UTC envelope',
    );
    for (const [params, expected] of [
        [{ type: 'delivery' }, [cold[0], cold[2]]],
        [{ locationId: locationId + 1 }, []],
        [{ status: TimeSlotStatuses.SCHEDULED }, cold.slice(0, 2)],
    ] as const) {
        assert.deepEqual(
            await listTimeSlotsPage({ ...filter, ...params }, { limit: 5 }),
            expected,
        );
    }
    queries.mock.resetCalls();
    const pickup = () =>
        listTimeSlotsPage(
            {
                ...filter,
                type: 'pickup',
                locationId,
                status: TimeSlotStatuses.SCHEDULED,
            },
            { limit: 1 },
        );
    assert.deepEqual(await pickup(), [cold[1]]);
    assert.equal(queries.mock.callCount(), 1);

    writes.length = 0;
    queries.mock.resetCalls();
    await autoCloseUpcomingSlots(new Date(deadline.getTime() - 1));
    assert.equal(queries.mock.callCount(), 1, 'idle cron only probes for work');
    assert.deepEqual(writes, []);
    queries.mock.resetCalls();
    assert.deepEqual(await calendar(), cold);
    assert.equal(queries.mock.callCount(), 0);

    await autoCloseUpcomingSlots(deadline);
    assert.deepEqual(writes, ['gredice:time_slots', 'plants:time_slots']);
    queries.mock.resetCalls();
    const closed = await calendar();
    assert.deepEqual(
        closed.map((row) => row.status),
        ['scheduled', 'closed', 'archived'],
    );
    assert.deepEqual(await pickup(), []);
    assert.equal(queries.mock.callCount(), 2);
    writes.length = 0;
    await autoCloseUpcomingSlots(deadline);
    assert.deepEqual(writes, []);
    queries.mock.resetCalls();
    assert.deepEqual(await calendar(), closed);
    assert.equal(queries.mock.callCount(), 0);
    await assert.rejects(
        createDeliveryRequest({
            accountId: 'fixture',
            operationId: 1,
            slotId: cold[1].id,
            mode: 'pickup',
            locationId,
        }),
        /not available for booking/,
    );
    assert.equal(queries.mock.callCount(), 1, 'booking checks the live slot');

    const wide = () =>
        listTimeSlotsPage(
            { ...filter, fromDate: new Date('2186-05-01T09:00:00Z') },
            { limit: 5 },
        );
    queries.mock.resetCalls();
    assert.deepEqual(await wide(), closed);
    process.env.VERCEL_DEPLOYMENT_ID = 'calendar-c';
    assert.deepEqual(await wide(), closed);
    assert.equal(queries.mock.callCount(), 2, 'wide pages stay build-specific');
    assert.deepEqual(await calendar(), closed);
    assert.equal(queries.mock.callCount(), 2);
    process.env.VERCEL_ENV = 'preview';
    assert.deepEqual(await calendar(), closed);
    assert.equal(queries.mock.callCount(), 3, 'preview has its own payload');
    process.env.VERCEL_ENV = 'production';

    unavailable.add('gredice');
    await updatePickupLocation({ id: locationId, name: 'Renamed' });
    unavailable.clear();
    assert.deepEqual(writes, ['plants:pickup_locations']);
    queries.mock.resetCalls();
    assert.equal((await calendar())[0].location.name, 'Renamed');
    assert.equal((await calendar())[0].location.name, 'Renamed');
    assert.equal(
        queries.mock.callCount(),
        1,
        'the second witness forces a refill',
    );
    unavailable.add('plants');
    await calendar();
    assert.equal(
        queries.mock.callCount(),
        2,
        'missing witness forces a live read',
    );
});
