import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before } from 'node:test';
import {
    accountAchievements,
    accounts,
    accountUsers,
    aiChatConversations,
    aiChatMessages,
    communityEditRequests,
    createAttributeDefinition,
    createEntity,
    createFarm,
    deliveryRequests,
    events,
    gardenBlocks,
    gardenLikes,
    gardens,
    getNewYearRecap,
    knownEvents,
    operations,
    pickupLocations,
    raisedBedFields,
    raisedBeds,
    storage,
    timeSlots,
    updateEntity,
    upsertAttributeValue,
    upsertEntityType,
    users,
} from '@gredice/storage';
import { desc, eq, gt, inArray } from 'drizzle-orm';
import type { PreparedQueryConfig } from 'drizzle-orm/pg-core';
import {
    attributeDefinitions,
    entities,
    entityTypes,
    farms,
    raisedBedPlantings,
} from '../src/schema';
import { closeStorage } from '../src/storage';
import { createSelectedTaskFixture } from './helpers/selectedPlantingFixture';
import { createTestDb } from './testDb';

const year = 2026;
// The year in Zagreb, not in UTC.
const firstMoment = '2025-12-31T23:00:00.000Z';
const lastMoment = '2026-12-31T22:59:59.999Z';
const lastYear = '2025-12-31T22:59:59.999Z';
const nextYear = '2026-12-31T23:00:00.000Z';

let initial = { definition: 0, entity: 0, entityType: 0, event: 0, farm: 0 };
let disposableFixtureInitialized = false;

before(async () => {
    createTestDb();
    const db = storage();
    initial = {
        definition:
            (
                await db.query.attributeDefinitions.findFirst({
                    orderBy: desc(attributeDefinitions.id),
                })
            )?.id ?? 0,
        entity:
            (
                await db.query.entities.findFirst({
                    orderBy: desc(entities.id),
                })
            )?.id ?? 0,
        entityType:
            (
                await db.query.entityTypes.findFirst({
                    orderBy: desc(entityTypes.id),
                })
            )?.id ?? 0,
        event:
            (await db.query.events.findFirst({ orderBy: desc(events.id) }))
                ?.id ?? 0,
        farm:
            (await db.query.farms.findFirst({ orderBy: desc(farms.id) }))?.id ??
            0,
    };
    disposableFixtureInitialized = true;
});

after(async () => {
    if (!disposableFixtureInitialized) return;
    // Later specs share this database and read every active farm, entity and
    // planting, so retire the rows of this one.
    const db = storage();
    const specGardens = db
        .select({ id: gardens.id })
        .from(gardens)
        .where(gt(gardens.farmId, initial.farm));
    const specBeds = db
        .select({ id: raisedBeds.id })
        .from(raisedBeds)
        .where(inArray(raisedBeds.gardenId, specGardens));
    await db
        .update(raisedBedPlantings)
        .set({ isDeleted: true, isActive: false })
        .where(inArray(raisedBedPlantings.raisedBedId, specBeds));
    await db
        .update(operations)
        .set({ isDeleted: true })
        .where(gt(operations.farmId, initial.farm));
    await db
        .update(raisedBeds)
        .set({ isDeleted: true })
        .where(inArray(raisedBeds.gardenId, specGardens));
    await db
        .update(gardens)
        .set({ isDeleted: true })
        .where(gt(gardens.farmId, initial.farm));
    await db
        .update(farms)
        .set({ isDeleted: true })
        .where(gt(farms.id, initial.farm));
    await db.delete(events).where(gt(events.id, initial.event));
    await db
        .update(entities)
        .set({ isDeleted: true })
        .where(gt(entities.id, initial.entity));
    await db
        .update(attributeDefinitions)
        .set({ isDeleted: true })
        .where(gt(attributeDefinitions.id, initial.definition));
    await db.delete(entityTypes).where(gt(entityTypes.id, initial.entityType));
    await closeStorage();
});

async function createPerson(accountId: string, createdAt: string) {
    const userId = randomUUID();
    await storage()
        .insert(users)
        .values({
            id: userId,
            userName: `recap-${userId}@example.com`,
            role: 'user',
            createdAt: new Date(createdAt),
        });
    await storage().insert(accountUsers).values({ accountId, userId });
    return userId;
}

/** Raw rows. The repository also gives a welcome reward dated today. */
async function createAccountWithPerson(createdAt = '2025-04-12T08:00:00.000Z') {
    const accountId = randomUUID();
    await storage()
        .insert(accounts)
        .values({ id: accountId, createdAt: new Date(createdAt) });
    return { accountId, userId: await createPerson(accountId, createdAt) };
}

function createSpecFarm() {
    return createFarm({
        name: `Recap farm ${randomUUID()}`,
        latitude: 45.8,
        longitude: 15.9,
    });
}

async function createSpecGarden(
    accountId: string,
    farmId: number,
    isSandbox = false,
) {
    const [garden] = await storage()
        .insert(gardens)
        .values({
            accountId,
            farmId,
            isSandbox,
            name: 'Vrt',
            createdAt: new Date('2025-05-01T08:00:00.000Z'),
        })
        .returning({ id: gardens.id });
    assert.ok(garden);
    return garden.id;
}

async function createSpecBed({
    accountId,
    createdAt = '2025-05-02T08:00:00.000Z',
    gardenId,
    isDeleted = false,
    physicalId,
    positions = [],
    status = 'active',
}: {
    accountId: string;
    createdAt?: string;
    gardenId: number;
    isDeleted?: boolean;
    physicalId?: string;
    positions?: number[];
    status?: string;
}) {
    const [bed] = await storage()
        .insert(raisedBeds)
        .values({
            accountId,
            gardenId,
            isDeleted,
            name: 'Gredica',
            physicalId,
            status,
            createdAt: new Date(createdAt),
        })
        .returning({ id: raisedBeds.id });
    assert.ok(bed);
    if (positions.length > 0) {
        await storage()
            .insert(raisedBedFields)
            .values(
                positions.map((positionIndex) => ({
                    raisedBedId: bed.id,
                    positionIndex,
                })),
            );
    }
    return bed.id;
}

type EventInput = Pick<
    typeof events.$inferInsert,
    'aggregateId' | 'data' | 'type' | 'version'
>;

async function addEvents(rows: readonly (readonly [string, EventInput])[]) {
    await storage()
        .insert(events)
        .values(
            rows.map(([createdAt, event]) => ({
                ...event,
                createdAt: new Date(createdAt),
            })),
        );
}

const definitionIds = new Map<string, Promise<number>>();
function ensureDefinition(
    entityTypeName: string,
    category: string,
    name: string,
    dataType = 'text',
) {
    const key = `${entityTypeName}:${category}:${name}`;
    const existing = definitionIds.get(key);
    if (existing) return existing;
    const created = (async () => {
        await upsertEntityType({ name: entityTypeName, label: entityTypeName });
        return createAttributeDefinition({
            category,
            name,
            label: name,
            entityTypeName,
            dataType,
        });
    })();
    definitionIds.set(key, created);
    return created;
}

async function createSpecEntity(
    entityTypeName: string,
    attributes: readonly (readonly [string, string, string, string?])[],
) {
    const definitions = [];
    for (const [category, name, value, dataType] of attributes) {
        definitions.push({
            attributeDefinitionId: await ensureDefinition(
                entityTypeName,
                category,
                name,
                dataType,
            ),
            value,
        });
    }
    const entityId = await createEntity(entityTypeName);
    for (const definition of definitions) {
        await upsertAttributeValue({ ...definition, entityId, entityTypeName });
    }
    return entityId;
}

function createPlant(name: string) {
    return createSpecEntity('plant', [['information', 'name', name]]);
}

function createSort(plantId: number, name: string) {
    return createSpecEntity('plantSort', [
        ['information', 'name', name],
        ['information', 'plant', plantId.toString(), 'ref:plant'],
    ]);
}

async function createOperationDefinition(name: string, visualReward?: string) {
    const entityId = await createSpecEntity('operation', [
        ['information', 'name', name],
        ...(visualReward
            ? ([['attributes', 'visualReward', visualReward]] as const)
            : []),
    ]);
    await updateEntity({ id: entityId, state: 'published' });
    return entityId;
}

function place(bedId: number, position: number, plantSortId: number) {
    return knownEvents.raisedBedFields.plantPlaceV1(`${bedId}|${position}`, {
        plantSortId: plantSortId.toString(),
        scheduledDate: null,
    });
}

function sowed(bedId: number, position: number) {
    return knownEvents.raisedBedFields.plantUpdateV1(`${bedId}|${position}`, {
        status: 'sowed',
    });
}

test('recap counts what happened in the real gardens in the Zagreb year', async () => {
    const db = storage();
    const { accountId, userId } = await createAccountWithPerson();
    const memberId = await createPerson(accountId, '2026-06-01T08:00:00.000Z');
    const stranger = await createAccountWithPerson();
    const secondStranger = await createAccountWithPerson();
    const farmId = await createSpecFarm();
    const gardenId = await createSpecGarden(accountId, farmId);
    const sandboxId = await createSpecGarden(accountId, farmId, true);
    const strangerGardenId = await createSpecGarden(stranger.accountId, farmId);

    const label = `R-${randomUUID()}`;
    const bedId = await createSpecBed({
        accountId,
        gardenId,
        physicalId: label,
        positions: [0, 1, 2, 3, 4, 5, 6],
    });
    // The second block of the same labelled bed, a bed that is not ready, one
    // built after the year and one that is gone.
    await createSpecBed({ accountId, gardenId, physicalId: label });
    await createSpecBed({ accountId, gardenId, status: 'new' });
    await createSpecBed({ accountId, gardenId, createdAt: nextYear });
    const removedBedId = await createSpecBed({
        accountId,
        gardenId,
        isDeleted: true,
        positions: [0],
    });
    const sandboxBedId = await createSpecBed({
        accountId,
        gardenId: sandboxId,
        positions: [0],
    });
    const strangerBedId = await createSpecBed({
        accountId: stranger.accountId,
        gardenId: strangerGardenId,
        positions: [0],
    });

    const tomatoId = await createPlant('Rajčica');
    const lettuceId = await createPlant('Salata');
    const cherrySortId = await createSort(tomatoId, 'Rajčica Cherry');
    const plumSortId = await createSort(tomatoId, 'Rajčica Šljivar');
    const lettuceSortId = await createSort(lettuceId, 'Salata Kristalka');
    await addEvents([
        // Sown, then the status is saved once more: one plant.
        ['2026-04-28T08:00:00.000Z', place(bedId, 0, cherrySortId)],
        ['2026-05-01T08:00:00.000Z', sowed(bedId, 0)],
        ['2026-05-02T08:00:00.000Z', sowed(bedId, 0)],
        // The same field again later in the year: another plant.
        ['2026-08-01T08:00:00.000Z', place(bedId, 0, cherrySortId)],
        ['2026-08-02T08:00:00.000Z', sowed(bedId, 0)],
        // Planned last year, sown in the first moment, with a corrected sort.
        ['2025-12-20T08:00:00.000Z', place(bedId, 1, lettuceSortId)],
        [firstMoment, sowed(bedId, 1)],
        [
            '2026-01-02T08:00:00.000Z',
            knownEvents.raisedBedFields.plantReplaceSortV1(`${bedId}|1`, {
                plantSortId: plumSortId.toString(),
            }),
        ],
        ['2026-12-01T08:00:00.000Z', place(bedId, 2, lettuceSortId)],
        [lastMoment, sowed(bedId, 2)],
        ['2025-12-01T08:00:00.000Z', place(bedId, 3, lettuceSortId)],
        [lastYear, sowed(bedId, 3)],
        ['2026-12-01T08:00:00.000Z', place(bedId, 4, lettuceSortId)],
        [nextYear, sowed(bedId, 4)],
        // Nobody recorded the sowing, but it sprouted.
        ['2026-04-01T08:00:00.000Z', place(bedId, 6, lettuceSortId)],
        [
            '2026-04-10T08:00:00.000Z',
            knownEvents.raisedBedFields.plantUpdateV1(`${bedId}|6`, {
                status: 'sprouted',
            }),
        ],
        // Planned and never sown.
        ['2026-05-01T08:00:00.000Z', place(bedId, 5, lettuceSortId)],
        // Sown in a bed that has been removed since.
        ['2026-03-01T08:00:00.000Z', place(removedBedId, 0, cherrySortId)],
        ['2026-03-02T08:00:00.000Z', sowed(removedBedId, 0)],
        ['2026-05-01T08:00:00.000Z', place(sandboxBedId, 0, lettuceSortId)],
        ['2026-05-01T08:00:00.000Z', sowed(sandboxBedId, 0)],
        ['2026-05-01T08:00:00.000Z', place(strangerBedId, 0, lettuceSortId)],
        ['2026-05-01T08:00:00.000Z', sowed(strangerBedId, 0)],
    ]);

    const wateringId = await createOperationDefinition('wateringRaisedBed');
    const harvestId = await createOperationDefinition('harvestPlant');
    const hoeingId = await createOperationDefinition('hoeing', 'weeding');
    const pullingId = await createOperationDefinition('pullingWeedsPlant');
    const supportId = await createOperationDefinition('supportPlant');
    const flowersId = await createOperationDefinition(
        'harvestFlowers',
        'harvest',
    );
    async function addOperation(
        entityId: number,
        history: readonly (readonly [string, (id: string) => EventInput])[],
        target: { gardenId?: number; raisedBedId?: number } = {
            gardenId,
            raisedBedId: bedId,
        },
    ) {
        const [operation] = await db
            .insert(operations)
            .values({
                entityId,
                entityTypeName: 'operation',
                accountId,
                farmId,
                ...target,
                isAccepted: true,
                timestamp: new Date('2025-11-01T08:00:00.000Z'),
                createdAt: new Date('2025-11-01T08:00:00.000Z'),
            })
            .returning({ id: operations.id });
        assert.ok(operation);
        await addEvents(
            history.map(([createdAt, event]) => [
                createdAt,
                event(operation.id.toString()),
            ]),
        );
        return operation.id;
    }
    const scheduled = (scheduledDate: string) => (id: string) =>
        knownEvents.operations.scheduledV1(id, { scheduledDate });
    const completed =
        (images: string[] = []) =>
        (id: string) =>
            knownEvents.operations.completedV1(id, {
                completedBy: 'farmer',
                images,
            });
    const verified = (id: string) =>
        knownEvents.operations.verifiedV1(id, { verifiedBy: 'admin' });

    const wateringOperationId = await addOperation(wateringId, [
        ['2026-05-10T08:00:00.000Z', completed(['/a.webp', '/b.webp'])],
        ['2026-05-10T18:00:00.000Z', verified],
    ]);
    // Finished and still waiting for a check.
    const harvestOperationId = await addOperation(harvestId, [
        ['2026-05-12T08:00:00.000Z', completed(['/b.webp', '/c.webp'])],
    ]);
    // Moved twice, done once.
    const hoeingOperationId = await addOperation(hoeingId, [
        ['2026-05-01T08:00:00.000Z', scheduled('2026-05-08T08:00:00.000Z')],
        ['2026-05-07T08:00:00.000Z', scheduled('2026-05-14T08:00:00.000Z')],
        ['2026-05-14T08:00:00.000Z', completed()],
        ['2026-05-14T18:00:00.000Z', verified],
    ]);
    await addOperation(pullingId, [['2026-05-15T08:00:00.000Z', completed()]]);
    await addOperation(flowersId, [['2026-05-16T08:00:00.000Z', completed()]]);
    // Has only its bed, and is another kind of job.
    await addOperation(supportId, [[lastMoment, completed()]], {
        raisedBedId: bedId,
    });
    await addOperation(wateringId, [
        ['2026-05-01T08:00:00.000Z', scheduled('2026-05-08T08:00:00.000Z')],
        [
            '2026-05-07T08:00:00.000Z',
            (id) =>
                knownEvents.operations.canceledV1(id, {
                    canceledBy: userId,
                    reason: 'Kiša',
                }),
        ],
    ]);
    // Sent back after the work and planned again for the next year.
    await addOperation(wateringId, [
        ['2026-05-01T08:00:00.000Z', completed(['/undone.webp'])],
        ['2026-05-02T08:00:00.000Z', scheduled('2027-01-20T08:00:00.000Z')],
    ]);
    const lastYearOperationId = await addOperation(wateringId, [
        [lastYear, completed(['/last-year.webp'])],
        ['2026-01-05T08:00:00.000Z', verified],
    ]);
    await addOperation(wateringId, [[nextYear, completed()]]);
    const sandboxOperationId = await addOperation(
        wateringId,
        [['2026-05-10T08:00:00.000Z', completed(['/play.webp'])]],
        { gardenId: sandboxId, raisedBedId: sandboxBedId },
    );
    await addOperation(
        wateringId,
        [['2026-05-10T08:00:00.000Z', completed()]],
        { raisedBedId: sandboxBedId },
    );

    const [location] = await db
        .insert(pickupLocations)
        .values({
            name: `Recap ${randomUUID()}`,
            street1: 'Testna 1',
            city: 'Zagreb',
            postalCode: '10000',
        })
        .returning({ id: pickupLocations.id });
    assert.ok(location);
    async function addSlot(type: 'delivery' | 'pickup') {
        assert.ok(location);
        const [slot] = await db
            .insert(timeSlots)
            .values({
                locationId: location.id,
                type,
                startAt: new Date('2026-06-05T08:00:00.000Z'),
                endAt: new Date('2026-06-05T10:00:00.000Z'),
                status: 'archived',
            })
            .returning({ id: timeSlots.id });
        assert.ok(slot);
        return slot.id;
    }
    const doorSlotId = await addSlot('delivery');
    const pickupSlotId = await addSlot('pickup');
    async function addDelivery(
        operationId: number,
        mode: 'delivery' | 'pickup',
        fulfilledAt: string | null,
    ) {
        const requestId = randomUUID();
        const createdAt = '2025-12-01T08:00:00.000Z';
        await db.insert(deliveryRequests).values({
            id: requestId,
            operationId,
            createdAt: new Date(createdAt),
        });
        await addEvents([
            [
                createdAt,
                knownEvents.delivery.requestCreatedV1(requestId, {
                    accountId,
                    mode,
                    operationId,
                    slotId: mode === 'delivery' ? doorSlotId : pickupSlotId,
                }),
            ],
            ...(fulfilledAt
                ? [
                      [
                          fulfilledAt,
                          knownEvents.delivery.requestFulfilledV1(requestId, {
                              status: 'fulfilled',
                          }),
                      ] as const,
                  ]
                : []),
        ]);
    }
    // Two harvests in one visit, then a second visit and a pickup.
    await addDelivery(
        harvestOperationId,
        'delivery',
        '2026-06-05T08:10:00.000Z',
    );
    await addDelivery(
        wateringOperationId,
        'delivery',
        '2026-06-05T08:11:00.000Z',
    );
    await addDelivery(harvestOperationId, 'delivery', lastMoment);
    await addDelivery(hoeingOperationId, 'pickup', '2026-06-06T08:10:00.000Z');
    await addDelivery(harvestOperationId, 'pickup', null);
    await addDelivery(lastYearOperationId, 'delivery', lastYear);
    await addDelivery(lastYearOperationId, 'pickup', nextYear);
    await addDelivery(
        sandboxOperationId,
        'delivery',
        '2026-07-05T08:10:00.000Z',
    );

    const earned = (reason: string, amount: number) =>
        knownEvents.accounts.sunflowersEarnedV1(accountId, { amount, reason });
    await addEvents([
        [lastYear, earned('daily:6', 60)],
        // 1, 2 and 3 January in Zagreb, with the second one before midnight UTC.
        [firstMoment, earned('daily:7', 70)],
        ['2026-01-01T23:30:00.000Z', earned('daily:1', 10)],
        ['2026-01-03T09:00:00.000Z', earned('daily:2', 20)],
        ['2026-02-10T09:00:00.000Z', earned('daily:1', 10)],
        ['2026-02-11T09:00:00.000Z', earned('daily:2', 20)],
        [nextYear, earned('daily:3', 30)],
        ['2026-02-12T09:00:00.000Z', earned('achievement:planting_1', 100)],
        [
            '2026-02-13T09:00:00.000Z',
            knownEvents.accounts.sunflowerDropEarnedV1(accountId, {
                amount: 5,
                reason: 'garden-drop',
                gardenId,
                rewardDate: '2026-02-13',
                sourceBlockId: 'block',
                spawnId: randomUUID(),
            }),
        ],
        // Money and things that were undone.
        ['2026-03-01T09:00:00.000Z', earned('payment', 1000)],
        ['2026-03-01T09:00:00.000Z', earned('payment:cs_1', 1000)],
        ['2026-03-01T09:00:00.000Z', earned('sunflowerPackage:s', 1000)],
        ['2026-03-01T09:00:00.000Z', earned('refund:operation:1', 1000)],
        ['2026-03-01T09:00:00.000Z', earned('recycle:Bucket', 1000)],
        [
            '2026-03-01T09:00:00.000Z',
            earned('gardenStructure:1:shed:refund', 1000),
        ],
        ['2026-03-01T09:00:00.000Z', earned('gardenPack:refund:1', 1000)],
        ['2026-03-01T09:00:00.000Z', earned('gardenPack:recycle:a', 1000)],
        ['2026-03-01T09:00:00.000Z', earned('gardenBlock:1:recycle:a', 1000)],
        ...[1, 2, 24].map(
            (day) =>
                [
                    '2026-12-02T09:00:00.000Z',
                    knownEvents.occasions.adventCampaignDayOpenedV1(accountId, {
                        campaignId: 'calendar-2026',
                        day,
                        openedAt: '2026-12-02T09:00:00.000Z',
                        rewards: [{ kind: 'sunflowers', amount: 50 }],
                    }),
                ] as const,
        ),
    ]);

    const block = (createdAt: string, blockGardenId = gardenId) => ({
        id: randomUUID(),
        gardenId: blockGardenId,
        name: 'Block_Grass',
        createdAt: new Date(createdAt),
    });
    await db
        .insert(gardenBlocks)
        .values([
            block(firstMoment),
            block('2026-04-01T08:00:00.000Z'),
            block(lastMoment),
            block(lastYear),
            block(nextYear),
            { ...block('2026-04-01T08:00:00.000Z'), isDeleted: true },
            block('2026-04-01T08:00:00.000Z', sandboxId),
        ]);
    // A garden made this year comes with blocks that nobody placed.
    const newGardenId = await createSpecGarden(accountId, farmId);
    await db
        .update(gardens)
        .set({ createdAt: new Date('2026-09-01T08:00:00.000Z') })
        .where(eq(gardens.id, newGardenId));
    await db
        .insert(gardenBlocks)
        .values([
            block('2026-09-01T08:00:02.000Z', newGardenId),
            block('2026-09-01T08:05:00.000Z', newGardenId),
        ]);

    const award = (
        achievementKey: string,
        earnedAt: string,
        status: 'approved' | 'pending' | 'denied' = 'approved',
    ) => ({
        accountId,
        achievementKey,
        status,
        earnedAt: new Date(earnedAt),
    });
    await db
        .insert(accountAchievements)
        .values([
            award('planting_1', '2026-02-12T09:00:00.000Z'),
            award('watering_1', lastMoment),
            award('registration', lastYear),
            award('planting_10', '2026-05-12T09:00:00.000Z', 'pending'),
            award('harvest_1', '2026-05-12T09:00:00.000Z', 'denied'),
            award('retired-award', '2026-05-12T09:00:00.000Z'),
        ]);

    async function addConversation(
        ownerId: string,
        messages: readonly (readonly ['user' | 'assistant', string])[],
        conversationGardenId: number | null = null,
    ) {
        const conversationId = randomUUID();
        await db.insert(aiChatConversations).values({
            id: conversationId,
            accountId,
            userId: ownerId,
            gardenId: conversationGardenId,
        });
        await db.insert(aiChatMessages).values(
            messages.map(([role, createdAt]) => ({
                id: randomUUID(),
                conversationId,
                role,
                parts: [],
                createdAt: new Date(createdAt),
            })),
        );
    }
    await addConversation(userId, [
        ['user', lastYear],
        ['user', firstMoment],
        ['assistant', '2026-01-01T08:00:00.000Z'],
        ['user', '2026-07-01T08:00:00.000Z'],
    ]);
    await addConversation(
        userId,
        [['user', '2026-07-01T08:00:00.000Z']],
        sandboxId,
    );
    await addConversation(memberId, [['user', '2026-07-01T08:00:00.000Z']]);

    const like = (
        likerId: string,
        createdAt = '2026-06-01T08:00:00.000Z',
        likedGardenId = gardenId,
    ) => ({
        userId: likerId,
        gardenId: likedGardenId,
        createdAt: new Date(createdAt),
    });
    await db.insert(gardenLikes).values([
        like(stranger.userId),
        like(secondStranger.userId, lastYear),
        // The people of the garden, a play garden and somebody else's garden.
        like(userId),
        like(memberId),
        like(stranger.userId, undefined, sandboxId),
        like(userId, undefined, strangerGardenId),
    ]);

    const suggestion = (
        submitterUserId: string,
        status: string,
        appliedAt: string | null,
    ) => ({
        status,
        entityTypeName: 'plant',
        entityId: tomatoId,
        publicPath: '/biljke/rajcica',
        submitterUserId,
        createdAt: new Date('2025-12-01T08:00:00.000Z'),
        appliedAt: appliedAt ? new Date(appliedAt) : null,
    });
    await db
        .insert(communityEditRequests)
        .values([
            suggestion(userId, 'applied', '2026-03-01T08:00:00.000Z'),
            suggestion(userId, 'applied', lastYear),
            suggestion(userId, 'pending', null),
            suggestion(memberId, 'applied', '2026-03-01T08:00:00.000Z'),
        ]);

    const recap = await getNewYearRecap({ accountId, userId, year });
    assert.deepEqual(recap, {
        year,
        memberSince: '2025-04-12T08:00:00.000Z',
        topPlant: { name: 'Rajčica', count: 4 },
        busiestMonth: 5,
        stats: {
            plantsSown: 6,
            plantKinds: 2,
            raisedBeds: 1,
            harvests: 2,
            waterings: 1,
            weedings: 2,
            careTasks: 6,
            deliveries: 2,
            pickups: 1,
            photos: 3,
            sunflowersEarned: 235,
            activeDays: null,
            longestStreak: null,
            blocksPlaced: 4,
            achievements: 2,
            adventDays: 3,
            suncokretQuestions: 2,
            gardenLikes: 1,
            communityEdits: 1,
        },
    });

    // The garden is shared by the account. Questions and suggestions are not.
    const memberRecap = await getNewYearRecap({
        accountId,
        userId: memberId,
        year,
    });
    assert.equal(memberRecap.memberSince, '2026-06-01T08:00:00.000Z');
    assert.deepEqual(memberRecap.stats, {
        ...recap.stats,
        suncokretQuestions: 1,
        communityEdits: 1,
    });

    // The daily gift does not say who claimed it, so only somebody who has
    // the account alone sees their visits.
    await db.delete(accountUsers).where(eq(accountUsers.userId, memberId));
    const { stats } = await getNewYearRecap({ accountId, userId, year });
    assert.equal(stats.activeDays, 5);
    assert.equal(stats.longestStreak, 3);
});

test('a tie names no favourite plant and no busiest month', async () => {
    const { accountId, userId } = await createAccountWithPerson();
    const farmId = await createSpecFarm();
    const gardenId = await createSpecGarden(accountId, farmId);
    const bedId = await createSpecBed({
        accountId,
        gardenId,
        positions: [0, 1, 2],
    });
    const tomatoSortId = await createSort(
        await createPlant('Rajčica'),
        'Rajčica Cherry',
    );
    const lettuceSortId = await createSort(
        await createPlant('Salata'),
        'Salata Kristalka',
    );
    await addEvents([
        ['2026-03-01T08:00:00.000Z', place(bedId, 0, tomatoSortId)],
        ['2026-03-02T08:00:00.000Z', sowed(bedId, 0)],
        ['2026-06-01T08:00:00.000Z', place(bedId, 1, lettuceSortId)],
        ['2026-06-02T08:00:00.000Z', sowed(bedId, 1)],
    ]);
    const tied = await getNewYearRecap({ accountId, userId, year });
    assert.equal(tied.stats.plantsSown, 2);
    assert.equal(tied.topPlant, null);
    assert.equal(tied.busiestMonth, null);

    await addEvents([
        ['2026-06-03T08:00:00.000Z', place(bedId, 2, lettuceSortId)],
        ['2026-06-04T08:00:00.000Z', sowed(bedId, 2)],
    ]);
    const decided = await getNewYearRecap({ accountId, userId, year });
    assert.deepEqual(decided.topPlant, { name: 'Salata', count: 2 });
    assert.equal(decided.busiestMonth, 6);
});

test('plants with their own spacing count once, on the day they were really sown', async () => {
    const fixture = await createSelectedTaskFixture();
    const lifecycle = (status: 'sowed' | 'sprouted', effectiveAt?: string) =>
        knownEvents.raisedBedPlantings.lifecycleStatusChangedV1(
            fixture.aggregateId,
            {
                changedBy: fixture.adminId,
                commandId: randomUUID(),
                effectiveAt,
                expectedLifecycleVersionEventId: 1,
                status,
            },
        );
    const read = async () =>
        (await getNewYearRecap({ ...fixture.owner, year })).stats.plantsSown;

    assert.equal(await read(), 0);
    await addEvents([
        // Written down in the new year, sown in the old one.
        ['2027-01-02T08:00:00.000Z', lifecycle('sowed', lastMoment)],
        ['2027-01-20T08:00:00.000Z', lifecycle('sprouted')],
    ]);
    assert.equal(await read(), 1);
});

test('a brand new person gets a recap with nothing in it', async (t) => {
    const log = t.mock.method(console, 'error', () => undefined);
    const createdAt = '2026-12-31T18:30:00.000Z';
    const person = await createAccountWithPerson(createdAt);

    assert.deepEqual(await getNewYearRecap({ ...person, year }), {
        year,
        memberSince: createdAt,
        topPlant: null,
        busiestMonth: null,
        stats: {
            plantsSown: 0,
            plantKinds: 0,
            raisedBeds: 0,
            harvests: 0,
            waterings: 0,
            weedings: 0,
            careTasks: 0,
            deliveries: 0,
            pickups: 0,
            photos: 0,
            sunflowersEarned: 0,
            activeDays: 0,
            longestStreak: 0,
            blocksPlaced: 0,
            achievements: 0,
            adventDays: 0,
            suncokretQuestions: 0,
            gardenLikes: 0,
            communityEdits: 0,
        },
    });
    assert.equal(log.mock.callCount(), 0);

    await assert.rejects(
        getNewYearRecap({ ...person, userId: randomUUID(), year }),
    );
});

test('a part that fails becomes unknown and leaves the rest of the recap', async (t) => {
    const person = await createAccountWithPerson();
    const log = t.mock.method(console, 'error', () => undefined);
    const session = storage()._.session;
    const prepareQuery = session.prepareQuery.bind(session);
    t.mock.method(
        session,
        'prepareQuery',
        <T extends PreparedQueryConfig>(
            ...args: Parameters<typeof prepareQuery>
        ) => {
            const { sql } = args[0];
            if (
                sql.includes('from "garden_likes"') ||
                sql.includes('from "raised_beds"')
            ) {
                throw new Error(`Failed for ${person.accountId}`);
            }
            return prepareQuery<T>(...args);
        },
    );

    const recap = await getNewYearRecap({ ...person, year });

    assert.equal(recap.memberSince, '2025-04-12T08:00:00.000Z');
    assert.equal(recap.topPlant, null);
    assert.equal(recap.busiestMonth, null);
    const unknown = Object.entries(recap.stats)
        .filter(([, value]) => value === null)
        .map(([name]) => name);
    assert.deepEqual(unknown.sort(), [
        'gardenLikes',
        'plantKinds',
        'plantsSown',
        'raisedBeds',
    ]);
    // Logged once each, without the account in the message.
    assert.equal(log.mock.callCount(), 2);
    assert.ok(
        !JSON.stringify(log.mock.calls.map((call) => call.arguments)).includes(
            person.accountId,
        ),
    );
});
