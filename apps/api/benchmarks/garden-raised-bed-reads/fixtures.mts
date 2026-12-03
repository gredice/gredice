import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
    accountAchievements,
    accountUsers,
    createAccount,
    createFarm,
    entities,
    events,
    gardenBlocks,
    gardenLikes,
    gardenPreviews,
    gardenStacks,
    gardens,
    knownEvents,
    knownEventTypes,
    operations,
    raisedBedFields,
    raisedBedPlantingFields,
    raisedBedPlantings,
    raisedBeds,
    storage,
    users,
} from '@gredice/storage';
import { sql } from 'drizzle-orm';

const day = 86_400_000;
const start = Date.UTC(2025, 2, 1, 0, 0);
const fieldEvents = knownEvents.raisedBedFields;
const bedEvents = knownEvents.raisedBeds;
const operationEvents = knownEvents.operations;
const privateEmail = 'benchmark-mail@example.test';

export const privateValues = [
    'benchmark-private-assignee',
    'benchmark-private-assigner',
    'benchmark-private-photo',
    'benchmark-private-preview-revision',
    'benchmark-private-planting-aggregate',
    'benchmark-private-planting-started-by',
    'benchmark-private-deleted-field',
    privateEmail,
];

type EventRow = typeof events.$inferInsert;

export type Fixture = {
    name: string;
    gardenId: number;
    publicBeds: number;
    publicFields: number;
    fieldEvents: number;
    plantCycles: number;
};

function datedEvent(event: EventRow, timestamp: number): EventRow {
    return { ...event, createdAt: new Date(timestamp) };
}

export function fieldHistory(
    aggregateId: string,
    fieldIndex: number,
    cycleCount: number,
    legacyDate: boolean,
) {
    if (fieldIndex % 17 === 0) {
        return [];
    }

    const history: EventRow[] = [];
    for (let cycle = 0; cycle < cycleCount; cycle++) {
        const cycleStart = start + cycle * 30 * day;
        const scheduled = new Date(cycleStart + day).toISOString();
        const placed = fieldEvents.plantPlaceV1(aggregateId, {
            plantSortId: String(100 + (fieldIndex % 41)),
            scheduledDate: scheduled,
            ...(fieldIndex % 2 === 0 ? { sowingLocation: 'greenhouse' } : {}),
            ...(cycle % 2 === 0
                ? {
                      purchase: {
                          cartItemId: 40 + fieldIndex,
                          currency: 'sunflower',
                          sunflowerAmount: 12,
                      },
                  }
                : {}),
        });
        // Some historical place events stored a number where current writers use a string.
        if (fieldIndex % 3 === 0) {
            history.push(
                datedEvent(
                    {
                        ...placed,
                        data: {
                            ...placed.data,
                            plantSortId: 100 + (fieldIndex % 41),
                        },
                    },
                    cycleStart,
                ),
            );
        } else {
            history.push(datedEvent(placed, cycleStart));
        }
        // Paired timestamps exercise the event-ID tie-breaker after placed and blocked.
        history.push(
            datedEvent(
                fieldEvents.plantUpdateV1(aggregateId, {
                    status: 'planned',
                    assignedUserId: privateValues[0],
                    assignedUserIds: [privateValues[0]],
                    assignedBy: privateValues[1],
                }),
                cycleStart,
            ),
            datedEvent(
                fieldEvents.plantScheduleV1(aggregateId, {
                    scheduledDate: fieldIndex % 4 === 0 ? null : scheduled,
                }),
                cycleStart + 1_000,
            ),
        );
        if (fieldIndex % 5 === 0) {
            history.push(
                datedEvent(
                    fieldEvents.plantBlockedV1(aggregateId, {
                        blockedBy: 'fixture-blocked-by',
                        reasonCode: 'missing_materials',
                        reasonLabel: 'Nedostaje materijal ili oprema',
                        note: 'Fixture reason',
                        images: ['https://example.test/fixture-material.webp'],
                    }),
                    cycleStart + 2_000,
                ),
            );
        }
        history.push(
            datedEvent(
                fieldEvents.plantReplaceSortV1(aggregateId, {
                    plantSortId: String(300 + (fieldIndex % 5)),
                    previousPlantSortId: 100 + (fieldIndex % 41),
                    correctedBy: privateValues[1],
                }),
                cycleStart + 2_000,
            ),
            datedEvent(
                fieldEvents.plantUpdateV1(aggregateId, {
                    status: 'sowed',
                    effectiveDate: new Date(cycleStart + 3_000).toISOString(),
                }),
                cycleStart + 4_000,
            ),
            datedEvent(
                fieldEvents.plantUpdateV1(aggregateId, {
                    status: 'sprouted',
                    ...(legacyDate
                        ? { effectiveDate: '03/04/2025 09:00:00' }
                        : {}),
                }),
                cycleStart + 5_000,
            ),
            datedEvent(
                fieldEvents.plantUpdateV1(aggregateId, { status: 'ready' }),
                cycleStart + 6_000,
            ),
        );
        if (fieldIndex % 3 !== 0 || cycle < cycleCount - 1) {
            history.push(
                datedEvent(
                    fieldEvents.plantUpdateV1(aggregateId, {
                        status: 'harvested',
                    }),
                    cycleStart + 7_000,
                ),
                datedEvent(
                    fieldEvents.plantUpdateV1(aggregateId, {
                        status: 'removed',
                    }),
                    cycleStart + 8_000,
                ),
            );
        }
        if (fieldIndex % 7 === 0) {
            history.push(
                datedEvent(
                    fieldEvents.plantUpdateV1(aggregateId, { status: 'ready' }),
                    cycleStart + 9_000,
                ),
            );
        }
        if (fieldIndex % 11 === 0) {
            history.push(
                datedEvent(
                    fieldEvents.deletedV1(aggregateId, {
                        reason: 'Fixture cancellation',
                    }),
                    cycleStart + 10_000,
                ),
            );
        }
    }
    if (fieldIndex % 3 === 0) {
        history.push(
            datedEvent(
                fieldEvents.weedStateSetV1(aggregateId, {
                    level: 'light',
                    source: 'ai',
                    observedAt: '2026-03-05T05:30:00+01:00',
                    notes: 'Fixture detected weeds',
                }),
                start + cycleCount * 30 * day,
            ),
        );
    }
    return history;
}

async function insertEvents(rows: EventRow[]) {
    for (let offset = 0; offset < rows.length; offset += 1_000) {
        await storage()
            .insert(events)
            .values(rows.slice(offset, offset + 1_000));
    }
}

async function createFixture(
    name: string,
    accountId: string,
    farmId: number,
    plantSortId: number,
    bedCount: number,
    fieldCount: number,
    cyclesPerField: number,
    {
        legacyDate = false,
        ...visibility
    }: {
        isPublic?: boolean;
        isDeleted?: boolean;
        legacyDate?: boolean;
    } = {},
): Promise<Fixture> {
    const db = storage();
    const [garden] = await db
        .insert(gardens)
        .values({ name, accountId, farmId, isPublic: true, ...visibility })
        .returning({ id: gardens.id });
    assert(garden);
    const gardenId = garden.id;
    const blocks = await db
        .insert(gardenBlocks)
        .values(
            Array.from({ length: bedCount + 1 }, (_, index) => ({
                id: `benchmark-${gardenId}-block-${index}`,
                gardenId,
                name: 'Raised_Bed',
                rotation: index % 4,
            })),
        )
        .returning({ id: gardenBlocks.id });
    await db.insert(gardenStacks).values(
        blocks.map(({ id }, index) => ({
            gardenId,
            positionX: index % 12,
            positionY: Math.floor(index / 12),
            blocks: [id],
            isDeleted: index === bedCount,
        })),
    );
    const beds = await db
        .insert(raisedBeds)
        .values(
            blocks.map(({ id }, index) => ({
                accountId,
                gardenId,
                blockId: id,
                status: index === bedCount - 2 ? 'abandoned' : 'active',
                name:
                    index === bedCount
                        ? 'Deleted fixture bed'
                        : `Gredica ${index + 1}`,
                physicalId: index % 2 === 0 ? `PH-${index + 1}` : null,
                isDeleted: index === bedCount,
            })),
        )
        .returning({ id: raisedBeds.id, status: raisedBeds.status });
    const fieldRows = beds.flatMap(({ id }, index) =>
        index === bedCount - 1
            ? []
            : Array.from({ length: fieldCount + 1 }, (_, positionIndex) => ({
                  raisedBedId: id,
                  positionIndex,
                  isDeleted: positionIndex === fieldCount,
              })),
    );
    const fields = await db
        .insert(raisedBedFields)
        .values(fieldRows)
        .returning();
    const activeBeds = beds.slice(0, -1);
    const visibleBedIds = new Set(activeBeds.map(({ id }) => id));
    const visibleFields = fields.filter(
        (field) => visibleBedIds.has(field.raisedBedId) && !field.isDeleted,
    );
    const plantedField = visibleFields.find(
        ({ positionIndex }) => positionIndex === 0,
    );
    assert(plantedField);
    const fieldEventsByField = visibleFields.flatMap((field, index) =>
        fieldHistory(
            `${field.raisedBedId}|${field.positionIndex}`,
            index,
            cyclesPerField,
            legacyDate,
        ),
    );
    const unseenEvents = fields
        .filter(
            (field) => field.isDeleted || !visibleBedIds.has(field.raisedBedId),
        )
        .map((field) =>
            datedEvent(
                fieldEvents.weedStateSetV1(
                    `${field.raisedBedId}|${field.positionIndex}`,
                    {
                        level: 'heavy',
                        source: 'admin',
                        notes: privateValues[6],
                    },
                ),
                start,
            ),
        );
    await insertEvents([...fieldEventsByField, ...unseenEvents]);
    await insertEvents(
        activeBeds.flatMap(({ id, status }) => [
            datedEvent(
                bedEvents.weedStateSetV1(String(id), {
                    level: 'heavy',
                    source: 'admin',
                    observedAt: '2026-03-05T05:30:00+01:00',
                }),
                start + 75_000,
            ),
            datedEvent(
                bedEvents.weedStateSetV1(String(id), {
                    level: 'none',
                    source: 'ai',
                }),
                start + 75_000,
            ),
            ...(status === 'abandoned'
                ? [
                      datedEvent(
                          bedEvents.abandonV1(String(id), { reason: 'user' }),
                          start,
                      ),
                  ]
                : []),
        ]),
    );
    const [planting] = await db
        .insert(raisedBedPlantings)
        .values({
            raisedBedId: plantedField.raisedBedId,
            plantSortId,
            eventAggregateId: `${privateValues[4]}-${gardenId}`,
            anchorPositionIndex: plantedField.positionIndex,
            minSeedingDistanceCm: 15,
            optimalSeedingDistanceCm: 30,
            maxSeedingDistanceCm: 60,
            selectedSeedingDistanceCm: 15,
            plantsPerAxis: 2,
            plantCount: 4,
            layoutKey: 'v1:fields:1x1:plants:2x2',
            configurationSource: 'selected',
        })
        .returning();
    assert(planting);
    await db.insert(raisedBedPlantingFields).values({
        plantingId: planting.id,
        raisedBedFieldId: plantedField.id,
        relativeRow: 0,
        relativeColumn: 0,
        isAnchor: true,
    });
    await insertEvents([
        datedEvent(
            knownEvents.raisedBedPlantings.lifecycleStartedV1(
                planting.eventAggregateId,
                {
                    commandId: randomUUID(),
                    plantingId: planting.id,
                    plantSortId,
                    status: 'planned',
                    scheduledDate: null,
                    sowingLocation: 'direct',
                    startedBy: privateValues[5],
                },
            ),
            start,
        ),
    ]);
    await db.insert(gardenPreviews).values({
        gardenId,
        phase: 'day',
        captureRequestId: `preview-${gardenId}`,
        imageUrl: `https://example.test/garden-preview-${gardenId}.webp`,
        pathname: `benchmark/garden-preview-${gardenId}.webp`,
        contentType: 'image/webp',
        byteSize: 1_024,
        width: 2_400,
        height: 1_260,
        sourceRevision: privateValues[3],
        rendererVersion: 'garden-preview-v3',
        captureRequestedAt: new Date(start),
        capturedAt: new Date(start + 1_000),
    });
    const operationRows = await db
        .insert(operations)
        .values(
            activeBeds.map(({ id }, index) => ({
                accountId,
                gardenId,
                farmId,
                entityId: index % 2 === 0 ? 301 : 40,
                entityTypeName: 'operation',
                raisedBedId: id,
                timestamp: new Date(start + 76_000),
                createdAt: new Date(start + 74_000),
            })),
        )
        .returning();
    await insertEvents(
        operationRows.flatMap(({ id, entityId }) =>
            entityId === 301
                ? [
                      datedEvent(
                          operationEvents.completedV1(String(id), {
                              completedBy: 'fixture-photographer',
                              images: [
                                  `https://example.test/${privateValues[2]}.webp`,
                              ],
                          }),
                          start + 75_000,
                      ),
                      datedEvent(
                          operationEvents.verifiedV1(String(id), {
                              verifiedBy: 'fixture-approved',
                          }),
                          start + 76_000,
                      ),
                  ]
                : [
                      datedEvent(
                          operationEvents.scheduledV1(String(id), {
                              scheduledDate: '2026-03-03T11:00:00+01:00',
                          }),
                          start + 76_000,
                      ),
                  ],
        ),
    );
    return {
        name,
        gardenId,
        publicBeds: bedCount,
        publicFields: visibleFields.length,
        fieldEvents: fieldEventsByField.length,
        plantCycles: fieldEventsByField.filter(
            (event) =>
                event.type === knownEventTypes.raisedBedFields.plantPlace,
        ).length,
    };
}

async function seedNativeSceneCoverage(
    accountId: string,
    otherAccountId: string,
    farmId: number,
    ordinary: Fixture,
    dense: Fixture,
    compatibility: Fixture,
) {
    const db = storage();
    const memberId = randomUUID();
    const temporaryId = randomUUID();
    await db.insert(users).values([
        {
            id: memberId,
            userName: privateEmail,
            displayName: privateEmail,
            role: 'user',
        },
        {
            id: temporaryId,
            userName: 'temporary-fixture-user',
            displayName: privateValues[0],
            role: 'user',
            isTemporary: true,
        },
    ]);
    await db.insert(accountUsers).values([
        {
            userId: memberId,
            accountId: otherAccountId,
            createdAt: new Date(start - day),
        },
        { userId: memberId, accountId },
        { userId: memberId, accountId },
        { userId: temporaryId, accountId },
    ]);
    await db.insert(accountAchievements).values([
        {
            accountId: otherAccountId,
            achievementKey: 'planting_1',
            status: 'approved',
        },
        {
            accountId: otherAccountId,
            achievementKey: 'unreleased_test_achievement',
            status: 'approved',
        },
        {
            accountId: otherAccountId,
            achievementKey: 'harvest_1',
            status: 'pending',
        },
    ]);
    await db
        .insert(gardenLikes)
        .values({ gardenId: ordinary.gardenId, userId: memberId });
    await db.insert(gardenPreviews).values({
        gardenId: ordinary.gardenId,
        phase: 'night',
        captureRequestId: 'native-preview-night',
        imageUrl: 'https://example.test/garden-preview-night.webp',
        pathname: 'benchmark/garden-preview-night.webp',
        contentType: 'image/webp',
        byteSize: 1_024,
        width: 2_400,
        height: 1_260,
        sourceRevision: privateValues[3],
        rendererVersion: 'garden-preview-v3',
        captureRequestedAt: new Date(start),
        capturedAt: new Date(start + 1_000),
    });

    for (const [fixture, count] of [
        [ordinary, 9],
        [dense, 90],
        [compatibility, 1],
    ] as const) {
        const beds = await db.query.raisedBeds.findMany({
            where: sql`${raisedBeds.gardenId} = ${fixture.gardenId} and not ${raisedBeds.isDeleted}`,
        });
        const bed = beds.at(0);
        assert(bed);
        const rows = await db
            .insert(operations)
            .values(
                Array.from({ length: count }, (_, index) => ({
                    accountId,
                    gardenId: fixture.gardenId,
                    farmId,
                    entityId: 40,
                    entityTypeName: 'operation',
                    raisedBedId: bed.id,
                    isAccepted: index % 4 === 1,
                    timestamp: new Date(start + 1_000 + index),
                    createdAt: new Date(start + 1_000 + index),
                })),
            )
            .returning({ id: operations.id });
        const eventTime = start + 10_000;
        if (fixture === compatibility) {
            const [operation] = rows;
            assert(operation);
            const at = new Date(eventTime).toISOString();
            await insertEvents([
                datedEvent(
                    operationEvents.adminUpdatedV1(String(operation.id), {
                        updatedBy: memberId,
                        assignedBy: null,
                        blockedBy: null,
                        canceledBy: null,
                        completedBy: memberId,
                        verifiedBy: memberId,
                        completionEventId: null,
                        verificationEventId: null,
                        blockedEventId: null,
                        task: {
                            entityId: 40,
                            status: 'completed',
                            isAccepted: false,
                            assignedUserIds: [],
                            timestamp: at,
                            createdAt: at,
                            assignedAt: null,
                            scheduledAt: at,
                            scheduledDate: at,
                            completedAt: at,
                            verifiedAt: at,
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
                    }),
                    eventTime,
                ),
            ]);
            continue;
        }
        await insertEvents(
            rows.flatMap(({ id }, index) => {
                const events = [
                    datedEvent(
                        operationEvents.scheduledV1(String(id), {
                            scheduledDate: new Date(
                                start + 30_000 + index,
                            ).toISOString(),
                        }),
                        eventTime,
                    ),
                ];
                if (index % 4 === 1) {
                    events.push(
                        datedEvent(
                            operationEvents.assignedV1(String(id), {
                                assignedUserIds: [memberId],
                                assignedBy: privateValues[1],
                            }),
                            eventTime + 1,
                        ),
                    );
                }
                if (index % 4 === 2 || index % 4 === 3) {
                    events.push(
                        datedEvent(
                            operationEvents.completedV1(String(id), {
                                completedBy: memberId,
                                images: [
                                    `https://example.test/${privateValues[2]}.webp`,
                                ],
                            }),
                            eventTime + 2,
                        ),
                    );
                }
                if (index % 4 === 3) {
                    events.push(
                        datedEvent(
                            operationEvents.verifiedV1(String(id), {
                                verifiedBy: memberId,
                            }),
                            eventTime + 3,
                        ),
                    );
                }
                return events;
            }),
        );
    }
}

export async function makeFixtures() {
    const [accountId, otherAccountId, farmId] = await Promise.all([
        createAccount(),
        createAccount(),
        createFarm({
            name: 'Garden benchmark farm',
            latitude: 45.9,
            longitude: 16.8,
        }),
    ]);
    const [plantSort] = await storage()
        .insert(entities)
        .values({ entityTypeName: 'plantSort' })
        .returning({ id: entities.id });
    assert(plantSort);
    const ordinary = await createFixture(
        'ordinary',
        accountId,
        farmId,
        plantSort.id,
        3,
        18,
        2,
    );
    const dense = await createFixture(
        'event-dense',
        accountId,
        farmId,
        plantSort.id,
        18,
        18,
        8,
    );
    const privateGarden = await createFixture(
        'private',
        otherAccountId,
        farmId,
        plantSort.id,
        2,
        2,
        1,
        { isPublic: false },
    );
    const deletedGarden = await createFixture(
        'deleted',
        otherAccountId,
        farmId,
        plantSort.id,
        2,
        2,
        1,
        { isDeleted: true },
    );
    const compatibility = await createFixture(
        'legacy-date',
        accountId,
        farmId,
        plantSort.id,
        2,
        3,
        1,
        { legacyDate: true },
    );
    await seedNativeSceneCoverage(
        accountId,
        otherAccountId,
        farmId,
        ordinary,
        dense,
        compatibility,
    );
    await storage().execute(sql`ANALYZE`);
    return { ordinary, dense, privateGarden, deletedGarden, compatibility };
}
