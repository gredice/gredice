import assert from 'node:assert/strict';
import {
    closeStorage,
    createAccount,
    createFarm,
    events,
    gardens,
    getAppliedRaisedBedOperationSummariesForGarden,
    knownEvents,
    operations,
    raisedBedFields,
    raisedBeds,
    storage,
} from '@gredice/storage';
import { sql } from 'drizzle-orm';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import { readPublicGardenOperationSummaries } from '../../lib/garden/gardenOperationSummaries';

const [, , sampleArgument = '30', ...options] = process.argv;
const samples = Number(sampleArgument);
assert(Number.isInteger(samples) && samples >= 10 && samples <= 200);
assert.equal(options.length, 0, 'Pass only the desired sample count.');
assertDisposableStorageTestDatabase();
const database = new URL(process.env.POSTGRES_URL ?? '');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname));
assert.equal(process.env.TZ, 'UTC');

const fixtureStart = Date.UTC(2026, 2, 1, 0, 0);
const actor = 'operation-benchmark-worker';
const image = `https://example.test/${'x'.repeat(20_000)}`;
const correctionDate = new Date(Date.UTC(2027, 0, 1)).toISOString();
const eventBuilders = knownEvents.operations;

type Scope = { accountId: string; gardenId: number };
async function createFixture(
    name: string,
    accountId: string,
    farmId: number,
    operationCount: number,
) {
    const db = storage();
    const [garden] = await db
        .insert(gardens)
        .values({ name, accountId, farmId, isPublic: false })
        .returning({ id: gardens.id });
    assert(garden);
    const gardenId = garden.id;
    const beds = await db
        .insert(raisedBeds)
        .values(
            Array.from(
                { length: Math.min(20, operationCount) },
                (_, index) => ({
                    accountId,
                    gardenId,
                    status: 'active',
                    name: `Benchmark bed ${index + 1}`,
                }),
            ),
        )
        .returning({ id: raisedBeds.id });
    const fields = await db
        .insert(raisedBedFields)
        .values(beds.map(({ id }) => ({ raisedBedId: id, positionIndex: 0 })))
        .returning({
            id: raisedBedFields.id,
            raisedBedId: raisedBedFields.raisedBedId,
        });
    const fieldByBed = new Map(
        fields.map(({ id, raisedBedId }) => [raisedBedId, id]),
    );
    const rows = await db
        .insert(operations)
        .values(
            Array.from({ length: operationCount }, (_, index) => {
                const bed = beds[index % beds.length];
                assert(bed);
                return {
                    accountId,
                    gardenId,
                    farmId,
                    entityId: 1 + (index % 10),
                    entityTypeName: 'operation',
                    raisedBedId: bed.id,
                    raisedBedFieldId:
                        index % 2 === 0 ? fieldByBed.get(bed.id) : null,
                    createdAt: new Date(fixtureStart + index * 1000),
                    timestamp: new Date(
                        fixtureStart + Math.floor(index / 2) * 1000,
                    ),
                    isDeleted: index % 17 === 0,
                };
            }),
        )
        .returning({ id: operations.id, entityId: operations.entityId });
    const fixtureEvents = rows.flatMap(({ id }, index) => {
        const aggregateId = String(id);
        const start = fixtureStart + 86_400_000 + index * 60_000;
        const canonicalSchedule = eventBuilders.scheduledV1(aggregateId, {
            scheduledDate: '2026-03-03T11:00:00+01:00',
        });
        const scheduled =
            index === 1
                ? { ...canonicalSchedule, data: { scheduledDate: 2026 } }
                : canonicalSchedule;
        const completed = eventBuilders.completedV1(aggregateId, {
            completedBy: actor,
            ...(index % 31 === 0 ? { images: [image] } : {}),
        });
        const verified = eventBuilders.verifiedV1(aggregateId, {
            verifiedBy: actor,
        });
        const history = [
            scheduled,
            eventBuilders.failedV1(aggregateId, {
                error: 'Transient operation failure',
                errorCode: 'fixture',
            }),
            scheduled,
            completed,
            verified,
            scheduled,
            completed,
            completed,
        ];
        if (index % 11 !== 0) history.push(verified);
        if (index % 13 === 0) history.push(scheduled);
        return history.map((event, offset) => ({
            ...event,
            // Paired timestamps exercise the secondary event-ID ordering.
            createdAt: new Date(start + Math.floor(offset / 2) * 1000),
        }));
    });
    const batchSize = 1000;
    for (let offset = 0; offset < fixtureEvents.length; offset += batchSize) {
        await db
            .insert(events)
            .values(fixtureEvents.slice(offset, offset + batchSize));
    }
    const eligible = rows.find(
        (_, index) => index % 17 !== 0 && index % 13 !== 0,
    );
    assert(eligible);
    return {
        scope: { accountId, gardenId },
        operation: eligible,
        events: fixtureEvents.length,
    };
}

async function readScene({ accountId, gardenId }: Scope) {
    const start = performance.now();
    const result = await readPublicGardenOperationSummaries(
        accountId,
        gardenId,
    );
    return { ...result, elapsedMs: performance.now() - start };
}

async function readCanonical({ accountId, gardenId }: Scope) {
    const start = performance.now();
    const summaries = await getAppliedRaisedBedOperationSummariesForGarden(
        accountId,
        gardenId,
    );
    return { summaries, elapsedMs: performance.now() - start };
}

function summarize(times: number[]) {
    const sorted = times.toSorted((a, b) => a - b);
    const percentile = (fraction: number) =>
        sorted[Math.ceil(sorted.length * fraction) - 1];
    return { p50: percentile(0.5), p95: percentile(0.95) };
}

async function benchmark(name: string, scope: Scope, eventCount: number) {
    const canonicalTimes: number[] = [];
    const compactTimes: number[] = [];
    let summaryCount = 0;
    for (let attempt = -4; attempt < samples; attempt++) {
        // Alternate the reads so neither consistently benefits from having run second.
        let canonical: Awaited<ReturnType<typeof readCanonical>>;
        let compact: Awaited<ReturnType<typeof readScene>>;
        if (attempt % 2 === 0) {
            canonical = await readCanonical(scope);
            compact = await readScene(scope);
        } else {
            compact = await readScene(scope);
            canonical = await readCanonical(scope);
        }
        assert.match(compact.serverTiming, /;desc=SQL$/);
        assert.deepEqual(compact.items, canonical.summaries);
        summaryCount = canonical.summaries.length;
        if (attempt < 0) continue;
        canonicalTimes.push(canonical.elapsedMs);
        compactTimes.push(compact.elapsedMs);
    }
    assert(summaryCount > 0);
    console.log(
        JSON.stringify(
            {
                fixture: name,
                samples,
                inputEvents: eventCount,
                returnedSummaries: summaryCount,
                canonicalMs: summarize(canonicalTimes),
                compactMs: summarize(compactTimes),
            },
            null,
            2,
        ),
    );
}

try {
    const [accountId, otherAccountId] = await Promise.all([
        createAccount(),
        createAccount(),
    ]);
    const farmId = await createFarm({
        name: 'Operation benchmark farm',
        latitude: 45.9,
        longitude: 16.8,
    });
    assert(farmId);
    const ordinary = await createFixture(
        'Ordinary garden',
        accountId,
        farmId,
        48,
    );
    const longLived = await createFixture(
        'Event-heavy garden',
        accountId,
        farmId,
        1800,
    );
    // The test database has just been populated. Refresh planner estimates to
    // make the fixture representative of a maintained PostgreSQL database.
    await storage().execute(sql`ANALYZE operations`);
    await storage().execute(sql`ANALYZE events`);
    const empty = await readScene({
        ...ordinary.scope,
        accountId: otherAccountId,
    });
    assert.match(empty.serverTiming, /;desc=SQL$/);
    assert.deepEqual(empty.items, []);
    await benchmark('ordinary', ordinary.scope, ordinary.events);
    await benchmark('event-heavy', longLived.scope, longLived.events);

    const aggregateId = String(ordinary.operation.id);
    const revised = eventBuilders.adminUpdatedV1(aggregateId, {
        task: {
            entityId: ordinary.operation.entityId,
            isAccepted: false,
            assignedUserIds: [],
            status: 'completed',
            timestamp: correctionDate,
            createdAt: correctionDate,
            assignedAt: null,
            scheduledAt: null,
            scheduledDate: null,
            completedAt: correctionDate,
            verifiedAt: correctionDate,
            blockedAt: null,
            canceledAt: null,
            requestNote: '',
            blockReasonCode: '',
            blockReasonLabel: '',
            blockNote: '',
            error: '',
            errorCode: '',
            cancelReason: '',
        },
        updatedBy: actor,
        assignedBy: null,
        completedBy: actor,
        verifiedBy: actor,
        blockedBy: null,
        canceledBy: null,
        completionEventId: null,
        verificationEventId: null,
        blockedEventId: null,
    });
    await storage()
        .insert(events)
        .values({ ...revised, createdAt: new Date(correctionDate) });
    const corrected = await readCanonical(ordinary.scope);
    assert.equal(
        corrected.summaries
            .find(({ id }) => id === ordinary.operation.id)
            ?.completedAt?.toISOString(),
        correctionDate,
    );
    const correctedScene = await readScene(ordinary.scope);
    assert.match(correctedScene.serverTiming, /;desc=TypeScript$/);
    assert.deepEqual(correctedScene.items, corrected.summaries);

    await storage()
        .insert(events)
        .values({
            ...revised,
            createdAt: new Date(Date.UTC(2027, 0, 2)),
            data: { task: { status: 'completed', completedAt: 'bad-date' } },
        });
    const malformedScene = await readScene(ordinary.scope);
    assert.match(malformedScene.serverTiming, /;desc=TypeScript$/);
    assert.deepEqual(malformedScene.items, corrected.summaries);
    console.log(
        'Valid and malformed admin corrections both required the canonical TypeScript read.',
    );

    const longLivedAggregateId = String(longLived.operation.id);
    await storage()
        .insert(events)
        .values([
            {
                ...eventBuilders.scheduledV1(longLivedAggregateId, {
                    scheduledDate: '2027-01-03T11:00:00',
                }),
                createdAt: new Date(Date.UTC(2027, 0, 3)),
            },
            {
                ...eventBuilders.completedV1(longLivedAggregateId, {
                    completedBy: actor,
                }),
                createdAt: new Date(Date.UTC(2027, 0, 4)),
            },
        ]);
    const legacy = await readCanonical(longLived.scope);
    assert.equal(
        legacy.summaries
            .find(({ id }) => id === longLived.operation.id)
            ?.scheduledDate?.toISOString(),
        '2027-01-03T11:00:00.000Z',
    );
    const legacyScene = await readScene(longLived.scope);
    assert.match(legacyScene.serverTiming, /;desc=TypeScript$/);
    assert.deepEqual(legacyScene.items, legacy.summaries);
    console.log(
        'Legacy local schedule timestamps required the canonical TypeScript read.',
    );
} finally {
    await closeStorage();
}
