import assert from 'node:assert/strict';
import test from 'node:test';
import {
    domainLiveEventTypeEntries,
    domainPulse,
} from '@gredice/js/liveActivity';
import { eq, inArray } from 'drizzle-orm';
import { mutationEffects } from '../src/cache/publicWriteFence';
import { getNextDueWorkAt } from '../src/repositories/dueWorkRepo';
import {
    createEvent,
    createEvents,
    knownEvents,
} from '../src/repositories/events';
import {
    acknowledgeLiveDomain,
    prepareLiveDomain,
} from '../src/repositories/liveDomainRepo';
import { events, liveDomainOutbox } from '../src/schema';
import { storage } from '../src/storage';

test('bulk and correction hints include statements outside the garden cache', () => {
    const insert =
        'insert into "events" ("id","type") values (default,$1),(default,$2)';
    assert.equal(
        mutationEffects(insert, undefined, ['unlisted', 'account.referral.v1'])
            .signalDomain,
        true,
    );
    assert.equal(
        mutationEffects(insert, undefined, ['unlisted', 'other']).signalDomain,
        false,
    );
    for (const stmt of [
        'update events set created_at=now()',
        'delete from "events"',
    ])
        assert.equal(mutationEffects(stmt).signalDomain, true);
});

test('an event with the time of its write touches no unrelated cache or hint', async (t) => {
    const queries = t.mock.method(storage()._.session, 'prepareQuery');
    const event = knownEvents.delivery.requestCancelledV1('private', {
        actorType: 'user',
        cancelReason: 'test',
    });
    await createEvent(event);
    await createEvents([event, event]);
    const inserts = queries.mock.calls
        .map((call) => call.arguments)
        .filter(([query]) => query.sql.startsWith('insert into "events"'));
    assert.deepEqual(
        inserts.map(([query, , , , , metadata]) =>
            mutationEffects(query.sql, metadata, query.params),
        ),
        [
            { tables: [], signalDomain: false },
            { tables: [], signalDomain: false },
        ],
    );
});

test('outbox follows rollback, bulk imports, corrections, future releases, late commits and exact ACKs', async () => {
    const db = storage();
    await db.delete(liveDomainOutbox);
    const base = {
        aggregateId: 'private',
        version: 1,
        data: { secret: 'private' },
        type: 'garden.create',
    };
    await assert.rejects(
        db.transaction(async (tx) => {
            await tx.insert(events).values(base);
            throw new Error('rollback');
        }),
        /rollback/,
    );
    await db.insert(events).values({ ...base, type: 'private' });
    assert.equal(await prepareLiveDomain(), null);
    const start = Date.now();
    const batch = await db
        .insert(events)
        .values(
            Array.from({ length: 97 }, () => ({
                ...base,
                createdAt: new Date(start),
            })),
        )
        .returning({ id: events.id, createdAt: events.createdAt });
    const toPulse = (i: number) =>
        domainPulse({
            type: base.type,
            source: 'gredice',
            id: String(batch[i].id),
            occurredAt: batch[i].createdAt,
            eventCount: 1,
        });
    const fixtureIds = new Set(batch.map((_, i) => toPulse(i).id));
    const own = (e: { id: string }) => fixtureIds.has(e.id);
    const first = await prepareLiveDomain();
    assert.ok(first);
    assert.equal(first.markers.length, 97);
    const garden = first.publication.events.filter(own);
    assert.equal(garden.length, 96);
    assert.deepEqual(garden[0], toPulse(1));
    assert.ok(!JSON.stringify(first.publication).includes('private'));
    await db.delete(events).where(eq(events.id, batch[96].id));
    await acknowledgeLiveDomain(first.markers);
    const next = await prepareLiveDomain();
    assert.ok(next);
    assert.equal(next.markers.length, 1);
    assert.deepEqual(next.publication.events.find(own), toPulse(0));
    const retry = await prepareLiveDomain();
    assert.ok(
        retry &&
            BigInt(retry.publication.version) >
                BigInt(next.publication.version),
    );
    const future = new Date(Date.now() + 3600000);
    await db
        .update(events)
        .set({ createdAt: future })
        .where(eq(events.id, batch[0].id));
    await db
        .update(events)
        .set({ type: 'private' })
        .where(eq(events.id, batch[1].id));
    await acknowledgeLiveDomain(next.markers);
    const corrected = await prepareLiveDomain();
    assert.ok(corrected);
    assert.equal(corrected.markers.length, 2);
    assert.equal(corrected.publication.events.filter(own).length, 94);
    await acknowledgeLiveDomain(corrected.markers);
    assert.deepEqual(await getNextDueWorkAt('live-domain'), future);
    assert.equal(await prepareLiveDomain(), null);
    await db.delete(events).where(
        inArray(
            events.id,
            batch.map((e) => e.id),
        ),
    );
    const deleted = await prepareLiveDomain();
    assert.ok(deleted);
    assert.equal(deleted.publication.events.filter(own).length, 0);
    await acknowledgeLiveDomain(deleted.markers);
    if (process.env.GREDICE_TEST_DB_PROVIDER !== 'pglite') {
        await db.transaction(async (tx) => {
            await tx.insert(events).values(base);
            await db.insert(events).values(base);
            const concurrent = await prepareLiveDomain();
            assert.ok(concurrent);
            assert.equal(concurrent.markers.length, 1);
            await acknowledgeLiveDomain(concurrent.markers);
        });
        assert.equal((await prepareLiveDomain())?.markers.length, 1);
    }
    await db.delete(liveDomainOutbox);
    assert.equal(domainLiveEventTypeEntries.length, 50);
    await db
        .insert(events)
        .values(
            domainLiveEventTypeEntries.map(({ type }) => ({ ...base, type })),
        );
    assert.equal((await prepareLiveDomain())?.markers.length, 50);
    await db.delete(events).where(eq(events.aggregateId, 'private'));
});
