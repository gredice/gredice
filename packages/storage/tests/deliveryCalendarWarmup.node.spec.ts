import assert from 'node:assert/strict';
import test from 'node:test';
import { deliveryCalendarRange } from '@gredice/js/delivery';
import {
    createPickupLocation,
    listTimeSlotsPage,
    pickupLocations,
    TimeSlotStatuses,
    timeSlots,
    updatePickupLocation,
    warmPublicContentCache as warm,
    warmDeliveryCalendar,
} from '@gredice/storage';
import { eq, sql } from 'drizzle-orm';
import { preparePublicCache } from './helpers/publicCache';

test('the WWW range and warm key span 31 UTC dates across both Zagreb clock changes', async (t) => {
    const original = process.env.TZ;
    t.after(() => {
        if (original === undefined) delete process.env.TZ;
        else process.env.TZ = original;
    });
    process.env.TZ = 'Europe/Zagreb';
    for (const start of [
        '2026-03-01T00:15:00.123Z',
        '2026-10-01T23:45:00.987Z',
    ]) {
        const now = Date.parse(start);
        t.mock.timers.enable({ apis: ['Date'], now });
        const { fromDate, toDate } = deliveryCalendarRange();
        assert.equal(fromDate.getTime(), now);
        assert.equal(toDate.getTime(), now + 30 * 86_400_000);
        const keys: string[] = [];
        await warmDeliveryCalendar(async (key) => {
            keys.push(key);
            return undefined;
        });
        assert.deepEqual(keys, [
            `delivery-slots:v1:[${Math.floor(now / 86_400_000)},31,null,null,["scheduled","closed","archived"]]`,
        ]);
        t.mock.timers.reset();
    }
});

test('calendar warm failures are isolated from cleanup and omit error details', async (t) => {
    const warning = t.mock.method(console, 'warn', () => {});
    await warmDeliveryCalendar(async () => {
        throw new Error('private database details');
    });
    assert.equal(warning.mock.callCount(), 1);
    assert.doesNotMatch(
        JSON.stringify(warning.mock.calls[0].arguments),
        /private/,
    );
});

test('hourly maintenance fills only a missing calendar and tracks both revisions and UTC midnight', async (t) => {
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;
    let lease = '';
    const claim = t.mock.method(
        main.client,
        'set',
        async (key: string, value: string) => {
            lease = key;
            return main.run('SET', key, value, 'NX', 'EX', '60');
        },
    );
    t.mock.timers.enable({
        apis: ['Date'],
        now: Date.parse('2187-03-01T23:59:59.999Z'),
    });
    const locationId = await createPickupLocation({
        name: 'Calendar warmup',
        street1: 'Testna 1',
        city: 'Zagreb',
        postalCode: '10000',
    });
    t.after(async () => {
        await db.delete(timeSlots).where(eq(timeSlots.locationId, locationId));
        await db
            .delete(pickupLocations)
            .where(eq(pickupLocations.id, locationId));
    });
    const { fromDate, toDate } = deliveryCalendarRange();
    const slot = {
        locationId,
        type: 'delivery',
        startAt: fromDate,
        endAt: new Date(fromDate.getTime() + 7_200_000),
    };
    const last = {
        ...slot,
        startAt: toDate,
        endAt: new Date(toDate.getTime() + 7_200_000),
    };
    const ids = await db
        .insert(timeSlots)
        .values([
            { ...slot, startAt: new Date(fromDate.getTime() - 1) },
            slot,
            {
                ...slot,
                type: 'pickup',
                status: 'closed',
                startAt: sql`timestamp '2187-03-01 23:59:59.999123'`,
            },
            { ...last, status: 'archived' },
            { ...last, startAt: sql`timestamp '2187-03-31 23:59:59.999001'` },
        ])
        .returning({ id: timeSlots.id });
    const calendar = (after?: { id: number; startAt: string }) =>
        listTimeSlotsPage(
            {
                ...deliveryCalendarRange(),
                status: [
                    TimeSlotStatuses.SCHEDULED,
                    TimeSlotStatuses.CLOSED,
                    TimeSlotStatuses.ARCHIVED,
                ],
            },
            { limit: 101, after },
        );
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const reads = () =>
        queries.mock.calls.filter(({ arguments: [query] }) =>
            query.sql.includes('from "time_slots"'),
        ).length;
    const tables = '["pickup_locations","time_slots"]';

    await warm();
    const first = main.fills.get(tables);
    assert.ok(first);
    assert.equal(reads(), 1);
    assert.equal(claim.mock.callCount(), 1, 'one shared lease');
    main.fills.clear();
    await warm();
    const rows = await calendar();
    assert.deepEqual(
        rows.map(({ id }) => ({ id })),
        ids.slice(1, 4),
    );
    assert.deepEqual(
        await calendar({ id: rows[0].id, startAt: rows[0].cursorStartAt }),
        rows.slice(1),
    );
    assert.equal(reads(), 1, 'exact bounds and cursor use the warmed rows');
    assert.equal(claim.mock.callCount(), 1);
    assert.equal(main.fills.has(tables), false, 'no hot rewrite');

    await updatePickupLocation({ id: locationId, name: 'Changed' });
    await warm();
    assert.equal(reads(), 1, 'another run holds the lease');
    main.run('DEL', lease);
    await warm();
    assert.equal((await calendar())[1].location.name, 'Changed');
    assert.equal(reads(), 2);

    await db
        .update(timeSlots)
        .set({ status: 'closed' })
        .where(eq(timeSlots.id, rows[0].id));
    main.run('DEL', lease);
    witness.unavailable = true;
    await warm();
    assert.equal(reads(), 2, 'maintenance skips fallback');
    assert.equal((await calendar())[0].status, 'closed');
    assert.equal(reads(), 3, 'foreground still reads live');
    witness.unavailable = false;
    await warm();
    assert.equal((await calendar())[0].status, 'closed');
    assert.equal(reads(), 4, 'one refill after the slot edit');

    main.run('DEL', lease);
    t.mock.timers.tick(1);
    await warm();
    assert.notEqual(main.fills.get(tables), first);
    assert.deepEqual(
        (await calendar()).map(({ id }) => ({ id })),
        ids.slice(3),
    );
    assert.equal(reads(), 5, 'one new envelope at UTC midnight');
});
