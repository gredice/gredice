import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    assignUserToFarm,
    correctLegacyRaisedBedPlantSort,
    createAccount,
    createEntity,
    createEvent,
    createNotification,
    createOperation,
    createRaisedBedPlanting,
    createUserWithPassword,
    deleteRaisedBedField,
    getAllOperations,
    getNotifications,
    getOrCreateShoppingCart,
    getRaisedBed,
    getRaisedBedFieldPlantCycles,
    getRaisedBedFieldsWithEvents,
    getRaisedBedPlantingsForRaisedBeds,
    knownEvents,
    knownEventTypes,
    mergeRaisedBeds,
    moveRaisedBedFieldPlantHistory,
    storage,
    updateActiveRaisedBedFieldPlantStatusEventCreatedAt,
    upsertEntityType,
    upsertOrRemoveCartItem,
    upsertRaisedBedField,
    users,
    withPlantingScheduleTaskFootprintTransaction,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { entities, events, raisedBeds } from '../src/schema';
import {
    createTestBlock,
    createTestGarden,
    createTestRaisedBed,
    ensureFarmId,
} from './helpers/testHelpers';
import { createTestDb } from './testDb';

async function getPlantEventsForAggregate(aggregateId: string) {
    return storage().query.events.findMany({
        where: (events, { and, eq, inArray }) =>
            and(
                eq(events.aggregateId, aggregateId),
                inArray(events.type, [
                    knownEventTypes.raisedBedFields.plantPlace,
                    knownEventTypes.raisedBedFields.plantSchedule,
                    knownEventTypes.raisedBedFields.plantUpdate,
                    knownEventTypes.raisedBedFields.plantReplaceSort,
                ]),
            ),
        orderBy: (events, { asc }) => [asc(events.createdAt), asc(events.id)],
    });
}

function createGate() {
    let openGate: (() => void) | undefined;
    const wait = new Promise<void>((resolve) => {
        openGate = resolve;
    });
    return {
        open: () => openGate?.(),
        wait,
    };
}

test('upsertRaisedBedField creates field, deleteRaisedBedField deletes the field', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-1');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    // Create field
    await upsertRaisedBedField({ raisedBedId, positionIndex: 0 });
    let fields = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.strictEqual(fields.length, 1);

    // Delete field
    await deleteRaisedBedField(raisedBedId, 0);
    fields = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.strictEqual(fields.length, 0);
});

test('getRaisedBed returns raised bed with event-sourced fields', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-1');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    await upsertRaisedBedField({ raisedBedId, positionIndex: 1 });
    const raisedBed = await getRaisedBed(raisedBedId);
    assert.ok(raisedBed);
    assert.ok(Array.isArray(raisedBed.fields));
    assert.strictEqual(raisedBed.fields.length, 1);
});

test('mergeRaisedBeds remaps source fields to the next block boundary without data loss', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockAId = await createTestBlock(gardenId, 'block-a');
    const blockBId = await createTestBlock(gardenId, 'block-b');

    const targetRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        blockAId,
    );
    const sourceRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        blockBId,
    );

    await Promise.all([
        upsertRaisedBedField({
            raisedBedId: targetRaisedBedId,
            positionIndex: 8,
        }),
        upsertRaisedBedField({
            raisedBedId: sourceRaisedBedId,
            positionIndex: 0,
        }),
    ]);

    const sourceRaisedBed = await getRaisedBed(sourceRaisedBedId);
    assert.ok(sourceRaisedBed);
    const cart = await getOrCreateShoppingCart(accountId);
    assert.ok(cart);

    const sourceField = sourceRaisedBed.fields[0];
    assert.ok(sourceField);

    const [targetCartItemId, sourceCartItemId] = await Promise.all([
        upsertOrRemoveCartItem(
            null,
            cart.id,
            '1',
            'plantSort',
            1,
            gardenId,
            targetRaisedBedId,
            8,
        ),
        upsertOrRemoveCartItem(
            null,
            cart.id,
            '2',
            'plantSort',
            1,
            gardenId,
            sourceRaisedBedId,
            0,
        ),
        createOperation({
            accountId,
            entityId: 1,
            entityTypeName: 'operation',
            gardenId,
            raisedBedId: sourceRaisedBedId,
            raisedBedFieldId: sourceField.id,
        }),
        createNotification({
            accountId,
            content: 'Merge test',
            header: 'Merge test',
            gardenId,
            raisedBedId: sourceRaisedBedId,
            timestamp: new Date(),
        }),
        createEvent(
            knownEvents.raisedBedFields.plantPlaceV1(
                `${sourceRaisedBedId.toString()}|0`,
                {
                    plantSortId: '99',
                    scheduledDate: new Date().toISOString(),
                },
            ),
        ),
    ]);
    assert.ok(targetCartItemId);
    assert.ok(sourceCartItemId);

    await mergeRaisedBeds(targetRaisedBedId, sourceRaisedBedId);

    const [
        targetRaisedBed,
        sourceAfterMerge,
        operations,
        notifications,
        movedFieldEvent,
        targetCartItemAfterMerge,
        sourceCartItemAfterMerge,
    ] = await Promise.all([
        getRaisedBed(targetRaisedBedId),
        getRaisedBed(sourceRaisedBedId),
        getAllOperations(),
        getNotifications(0, 100),
        storage().query.events.findFirst({
            where: (events, { and, eq }) =>
                and(
                    eq(events.type, 'raisedBedField.plantPlace'),
                    eq(events.aggregateId, `${targetRaisedBedId.toString()}|9`),
                ),
        }),
        storage().query.shoppingCartItems.findFirst({
            where: (shoppingCartItems, { eq }) =>
                eq(shoppingCartItems.id, targetCartItemId),
        }),
        storage().query.shoppingCartItems.findFirst({
            where: (shoppingCartItems, { eq }) =>
                eq(shoppingCartItems.id, sourceCartItemId),
        }),
    ]);

    assert.strictEqual(sourceAfterMerge, null);
    assert.ok(targetRaisedBed);
    assert.strictEqual(targetRaisedBed.fields.length, 18);
    assert.deepStrictEqual(
        targetRaisedBed.fields
            .map((field) => field.positionIndex)
            .sort((a, b) => a - b),
        Array.from({ length: 18 }, (_, index) => index),
    );

    const movedField = targetRaisedBed.fields.find(
        (field) => field.id === sourceField.id,
    );
    assert.ok(movedField);
    assert.strictEqual(movedField?.positionIndex, 9);

    const mergedOperation = operations.find(
        (operation) => operation.raisedBedFieldId === sourceField.id,
    );
    assert.ok(mergedOperation);
    assert.strictEqual(mergedOperation?.raisedBedId, targetRaisedBedId);

    const mergedNotification = notifications.find(
        (notification) => notification.header === 'Merge test',
    );
    assert.ok(mergedNotification);
    assert.strictEqual(mergedNotification?.raisedBedId, targetRaisedBedId);

    assert.ok(movedFieldEvent);
    assert.ok(targetCartItemAfterMerge);
    assert.strictEqual(targetCartItemAfterMerge?.isDeleted, false);
    assert.strictEqual(
        targetCartItemAfterMerge?.raisedBedId,
        targetRaisedBedId,
    );
    assert.ok(sourceCartItemAfterMerge);
    assert.strictEqual(sourceCartItemAfterMerge?.isDeleted, true);
    assert.strictEqual(
        sourceCartItemAfterMerge?.raisedBedId,
        sourceRaisedBedId,
    );
});

test('mergeRaisedBeds preserves sparse source positions inside the appended block', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockAId = await createTestBlock(gardenId, 'block-a');
    const blockBId = await createTestBlock(gardenId, 'block-b');

    const targetRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        blockAId,
    );
    const sourceRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        blockBId,
    );

    await Promise.all([
        upsertRaisedBedField({
            raisedBedId: targetRaisedBedId,
            positionIndex: 8,
        }),
        upsertRaisedBedField({
            raisedBedId: sourceRaisedBedId,
            positionIndex: 2,
        }),
        upsertRaisedBedField({
            raisedBedId: sourceRaisedBedId,
            positionIndex: 8,
        }),
        createEvent(
            knownEvents.raisedBedFields.plantPlaceV1(
                `${sourceRaisedBedId.toString()}|2`,
                {
                    plantSortId: '101',
                    scheduledDate: new Date().toISOString(),
                },
            ),
        ),
        createEvent(
            knownEvents.raisedBedFields.plantPlaceV1(
                `${sourceRaisedBedId.toString()}|8`,
                {
                    plantSortId: '102',
                    scheduledDate: new Date().toISOString(),
                },
            ),
        ),
    ]);

    await mergeRaisedBeds(targetRaisedBedId, sourceRaisedBedId);

    const [targetRaisedBed, movedFirstEvent, movedLastEvent] =
        await Promise.all([
            getRaisedBed(targetRaisedBedId),
            storage().query.events.findFirst({
                where: (events, { and, eq }) =>
                    and(
                        eq(events.type, 'raisedBedField.plantPlace'),
                        eq(
                            events.aggregateId,
                            `${targetRaisedBedId.toString()}|11`,
                        ),
                    ),
            }),
            storage().query.events.findFirst({
                where: (events, { and, eq }) =>
                    and(
                        eq(events.type, 'raisedBedField.plantPlace'),
                        eq(
                            events.aggregateId,
                            `${targetRaisedBedId.toString()}|17`,
                        ),
                    ),
            }),
        ]);

    assert.ok(targetRaisedBed);
    assert.strictEqual(targetRaisedBed.fields.length, 18);
    assert.deepStrictEqual(
        targetRaisedBed.fields
            .map((field) => field.positionIndex)
            .sort((a, b) => a - b),
        Array.from({ length: 18 }, (_, index) => index),
    );

    const plantedPositions = targetRaisedBed.fields
        .filter((field) => field.plantSortId)
        .map((field) => field.positionIndex)
        .sort((a, b) => a - b);

    assert.deepStrictEqual(plantedPositions, [11, 17]);
    assert.ok(movedFirstEvent);
    assert.ok(movedLastEvent);
});

test('mergeRaisedBeds translates active, inactive, and selected planting projections', async () => {
    createTestDb();
    await upsertEntityType({ name: 'plantSort', label: 'Plant sort' });
    const plantSortId = await createEntity('plantSort');
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const targetBlockId = await createTestBlock(gardenId, 'merge-target');
    const sourceBlockId = await createTestBlock(gardenId, 'merge-source');
    const targetRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        targetBlockId,
    );
    const sourceRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        sourceBlockId,
    );

    await Promise.all(
        [0, 1, 4, 5, 7, 8].map((positionIndex) =>
            upsertRaisedBedField({
                raisedBedId: sourceRaisedBedId,
                positionIndex,
            }),
        ),
    );
    const sourceFieldsByPosition = new Map(
        (await getRaisedBedFieldsWithEvents(sourceRaisedBedId)).map((field) => [
            field.positionIndex,
            field,
        ]),
    );
    const activeField = sourceFieldsByPosition.get(0);
    const inactiveField = sourceFieldsByPosition.get(1);
    const selectedFields = [8, 7, 5, 4].map((position) =>
        sourceFieldsByPosition.get(position),
    );
    assert.ok(activeField && inactiveField && selectedFields.every(Boolean));

    const activeAggregateId = `${sourceRaisedBedId.toString()}|0`;
    const activePlace = await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(activeAggregateId, {
            plantSortId: plantSortId.toString(),
            scheduledDate: null,
        }),
    );
    const activeLegacy = await createRaisedBedPlanting({
        raisedBedId: sourceRaisedBedId,
        plantSortId,
        eventAggregateId: `raised-bed-planting:legacy:${activePlace.id.toString()}`,
        legacyPlantPlaceEventId: activePlace.id,
        anchorPositionIndex: 0,
        configurationSource: 'legacy',
        memberships: [
            {
                raisedBedFieldId: activeField.id,
                relativeRow: 0,
                relativeColumn: 0,
                isAnchor: true,
            },
        ],
    });

    const inactiveAggregateId = `${sourceRaisedBedId.toString()}|1`;
    const inactivePlace = await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(inactiveAggregateId, {
            plantSortId: plantSortId.toString(),
            scheduledDate: null,
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(inactiveAggregateId, {
            status: 'removed',
        }),
    );
    const inactiveLegacy = await createRaisedBedPlanting({
        raisedBedId: sourceRaisedBedId,
        plantSortId,
        eventAggregateId: `raised-bed-planting:legacy:${inactivePlace.id.toString()}`,
        legacyPlantPlaceEventId: inactivePlace.id,
        anchorPositionIndex: 1,
        configurationSource: 'legacy',
        isActive: false,
        memberships: [
            {
                raisedBedFieldId: inactiveField.id,
                relativeRow: 0,
                relativeColumn: 0,
                isAnchor: true,
            },
        ],
    });
    await deleteRaisedBedField(sourceRaisedBedId, 1);

    const selected = await createRaisedBedPlanting({
        raisedBedId: sourceRaisedBedId,
        plantSortId,
        eventAggregateId: `raised-bed-planting:selected:merge:${sourceRaisedBedId.toString()}`,
        legacyPlantPlaceEventId: null,
        anchorPositionIndex: 8,
        minSeedingDistanceCm: 15,
        optimalSeedingDistanceCm: 30,
        maxSeedingDistanceCm: 60,
        selectedSeedingDistanceCm: 60,
        plantsPerAxis: 1,
        plantCount: 1,
        layoutKey: 'v1:fields:2x2:plants:1x1',
        spanRows: 2,
        spanColumns: 2,
        layoutVersion: 1,
        configurationSource: 'selected',
        lifecycleStarted: {
            commandId: randomUUID(),
            scheduledDate: '2026-08-10T08:00:00.000Z',
            sowingLocation: 'direct',
            startedBy: 'test-suite',
        },
        memberships: selectedFields.map((field, index) => ({
            raisedBedFieldId: field?.id ?? 0,
            relativeRow: Math.floor(index / 2),
            relativeColumn: index % 2,
            isAnchor: index === 0,
        })),
    });

    await mergeRaisedBeds(targetRaisedBedId, sourceRaisedBedId);

    const mergedPlantings =
        (await getRaisedBedPlantingsForRaisedBeds([targetRaisedBedId])).get(
            targetRaisedBedId,
        ) ?? [];
    const mergedById = new Map(
        mergedPlantings.map((planting) => [planting.id, planting]),
    );
    assert.equal(
        mergedById.get(activeLegacy.planting.id)?.raisedBedId,
        targetRaisedBedId,
    );
    assert.equal(
        mergedById.get(activeLegacy.planting.id)?.anchorPositionIndex,
        9,
    );
    assert.equal(mergedById.get(activeLegacy.planting.id)?.isActive, true);
    assert.equal(
        mergedById.get(inactiveLegacy.planting.id)?.raisedBedId,
        targetRaisedBedId,
    );
    assert.equal(
        mergedById.get(inactiveLegacy.planting.id)?.anchorPositionIndex,
        10,
    );
    assert.equal(mergedById.get(inactiveLegacy.planting.id)?.isActive, false);
    assert.equal(mergedById.get(selected.planting.id)?.anchorPositionIndex, 17);
    assert.deepStrictEqual(
        mergedById
            .get(selected.planting.id)
            ?.memberships.map(
                (membership) => membership.raisedBedField.positionIndex,
            ),
        [17, 16, 14, 13],
    );
});

test('selected footprint placement and raised-bed merge keep field row locks in ID order', async () => {
    createTestDb();
    await upsertEntityType({ name: 'plantSort', label: 'Plant sort' });
    const plantSortId = await createEntity('plantSort');
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const targetBlockId = await createTestBlock(gardenId, 'lock-order-target');
    const sourceBlockId = await createTestBlock(gardenId, 'lock-order-source');
    const targetRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        targetBlockId,
    );
    const sourceRaisedBedId = await createTestRaisedBed(
        gardenId,
        accountId,
        sourceBlockId,
    );

    // Create the anchor first and the minimum position last so field IDs are
    // deliberately opposite the position-based advisory-lock order.
    for (const positionIndex of [4, 3, 1, 0]) {
        await upsertRaisedBedField({
            raisedBedId: sourceRaisedBedId,
            positionIndex,
        });
    }
    const initialFields = await getRaisedBedFieldsWithEvents(sourceRaisedBedId);
    const initialFieldsByPosition = new Map(
        initialFields.map((field) => [field.positionIndex, field]),
    );
    const positionZeroField = initialFieldsByPosition.get(0);
    const positionFourField = initialFieldsByPosition.get(4);
    assert.ok(positionZeroField && positionFourField);
    assert.ok(positionZeroField.id > positionFourField.id);
    await deleteRaisedBedField(sourceRaisedBedId, 4);

    const footprintLocked = createGate();
    const releasePlacement = createGate();
    const footprintPositions = [0, 1, 3, 4] as const;
    const placementPromise = withPlantingScheduleTaskFootprintTransaction(
        sourceRaisedBedId,
        footprintPositions,
        async (transaction) => {
            footprintLocked.open();
            await releasePlacement.wait;
            await upsertRaisedBedField(
                {
                    raisedBedId: sourceRaisedBedId,
                    positionIndex: 4,
                },
                transaction,
            );
            const fieldsByPosition = new Map(
                (
                    await getRaisedBedFieldsWithEvents(
                        sourceRaisedBedId,
                        transaction,
                    )
                ).map((field) => [field.positionIndex, field]),
            );
            assert.equal(fieldsByPosition.get(4)?.id, positionFourField.id);
            return createRaisedBedPlanting(
                {
                    raisedBedId: sourceRaisedBedId,
                    plantSortId,
                    eventAggregateId: `raised-bed-planting:selected:lock-order:${randomUUID()}`,
                    legacyPlantPlaceEventId: null,
                    anchorPositionIndex: 4,
                    minSeedingDistanceCm: 15,
                    optimalSeedingDistanceCm: 30,
                    maxSeedingDistanceCm: 60,
                    selectedSeedingDistanceCm: 60,
                    plantsPerAxis: 1,
                    plantCount: 1,
                    layoutKey: 'v1:fields:2x2:plants:1x1',
                    spanRows: 2,
                    spanColumns: 2,
                    layoutVersion: 1,
                    configurationSource: 'selected',
                    lifecycleStarted: {
                        commandId: randomUUID(),
                        scheduledDate: '2026-08-11T00:00:00.000Z',
                        sowingLocation: 'direct',
                        startedBy: 'test-suite',
                    },
                    memberships: [4, 3, 1, 0].map((positionIndex, index) => ({
                        raisedBedFieldId:
                            fieldsByPosition.get(positionIndex)?.id ?? 0,
                        relativeRow: Math.floor(index / 2),
                        relativeColumn: index % 2,
                        isAnchor: index === 0,
                    })),
                },
                transaction,
            );
        },
    );
    await footprintLocked.wait;

    let mergeSettled = false;
    const mergePromise = mergeRaisedBeds(
        targetRaisedBedId,
        sourceRaisedBedId,
    ).finally(() => {
        mergeSettled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const mergeWaitedForFootprint = !mergeSettled;
    releasePlacement.open();

    const [placement] = await Promise.all([placementPromise, mergePromise]);
    assert.equal(mergeWaitedForFootprint, true);
    const mergedPlantings =
        (await getRaisedBedPlantingsForRaisedBeds([targetRaisedBedId])).get(
            targetRaisedBedId,
        ) ?? [];
    const mergedPlanting = mergedPlantings.find(
        (candidate) => candidate.id === placement.planting.id,
    );
    assert.ok(mergedPlanting);
    assert.equal(mergedPlanting.anchorPositionIndex, 13);
    assert.deepStrictEqual(
        mergedPlanting.memberships.map(
            (membership) => membership.raisedBedField.positionIndex,
        ),
        [13, 12, 10, 9],
    );
});

test('moveRaisedBedFieldPlantHistory moves the selected active plant cycle to an empty position', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-a');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });

    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|0`,
            {
                plantSortId: '101',
                scheduledDate: new Date(
                    '2026-01-01T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|0`,
            {
                status: 'removed',
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|0`,
            {
                plantSortId: '202',
                scheduledDate: new Date(
                    '2026-02-01T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|0`,
            {
                status: 'sprouted',
            },
        ),
    );

    const sourceEventsBeforeMove = await getPlantEventsForAggregate(
        `${raisedBedId.toString()}|0`,
    );
    assert.strictEqual(sourceEventsBeforeMove.length, 4);

    const movedEventIds = sourceEventsBeforeMove
        .slice(2)
        .map((event) => event.id);
    const sourcePlantPlaceEventId = sourceEventsBeforeMove[2]?.id;
    const movedEventTimestampsById = new Map(
        sourceEventsBeforeMove
            .slice(2)
            .map((event) => [event.id, event.createdAt.getTime()]),
    );
    assert.ok(sourcePlantPlaceEventId);

    const result = await moveRaisedBedFieldPlantHistory({
        raisedBedId,
        sourcePositionIndex: 0,
        targetPositionIndex: 2,
        sourcePlantPlaceEventId,
    });
    assert.strictEqual(result.swapped, false);

    const raisedBed = await getRaisedBed(raisedBedId);
    assert.ok(raisedBed);

    const sourceField = raisedBed.fields.find(
        (candidate) => candidate.positionIndex === 0,
    );
    const targetField = raisedBed.fields.find(
        (candidate) => candidate.positionIndex === 2,
    );

    assert.ok(sourceField);
    assert.strictEqual(sourceField?.active, false);
    assert.strictEqual(sourceField?.plantStatus, 'removed');
    assert.strictEqual(sourceField?.plantSortId, 101);

    assert.ok(targetField);
    assert.strictEqual(targetField?.active, true);
    assert.strictEqual(targetField?.plantStatus, 'sprouted');
    assert.strictEqual(targetField?.plantSortId, 202);

    const movedEventsAfterMove = await storage().query.events.findMany({
        where: (events, { inArray }) => inArray(events.id, movedEventIds),
        orderBy: (events, { asc }) => [asc(events.createdAt), asc(events.id)],
    });
    assert.strictEqual(movedEventsAfterMove.length, movedEventIds.length);
    assert.deepStrictEqual(
        movedEventsAfterMove.map((event) => event.aggregateId),
        Array.from(
            { length: movedEventIds.length },
            () => `${raisedBedId.toString()}|2`,
        ),
    );
    assert.deepStrictEqual(
        movedEventsAfterMove.map((event) => event.createdAt.getTime()),
        movedEventsAfterMove.map(
            (event) => movedEventTimestampsById.get(event.id) ?? -1,
        ),
    );
});

test('moveRaisedBedFieldPlantHistory moves the selected historical plant cycle to an empty position without touching newer source cycles', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-a');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });

    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|0`,
            {
                plantSortId: '101',
                scheduledDate: new Date(
                    '2026-01-01T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|0`,
            {
                status: 'removed',
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|0`,
            {
                plantSortId: '202',
                scheduledDate: new Date(
                    '2026-02-01T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|0`,
            {
                status: 'sprouted',
            },
        ),
    );

    const sourceEventsBeforeMove = await getPlantEventsForAggregate(
        `${raisedBedId.toString()}|0`,
    );
    assert.strictEqual(sourceEventsBeforeMove.length, 4);

    const movedEventIds = sourceEventsBeforeMove
        .slice(0, 2)
        .map((event) => event.id);
    const sourcePlantPlaceEventId = sourceEventsBeforeMove[0]?.id;
    const movedEventTimestampsById = new Map(
        sourceEventsBeforeMove
            .slice(0, 2)
            .map((event) => [event.id, event.createdAt.getTime()]),
    );
    assert.ok(sourcePlantPlaceEventId);

    const result = await moveRaisedBedFieldPlantHistory({
        raisedBedId,
        sourcePositionIndex: 0,
        targetPositionIndex: 2,
        sourcePlantPlaceEventId,
    });
    assert.strictEqual(result.swapped, false);

    const raisedBed = await getRaisedBed(raisedBedId);
    assert.ok(raisedBed);

    const sourceField = raisedBed.fields.find(
        (candidate) => candidate.positionIndex === 0,
    );
    const targetField = raisedBed.fields.find(
        (candidate) => candidate.positionIndex === 2,
    );

    assert.ok(sourceField);
    assert.strictEqual(sourceField?.active, true);
    assert.strictEqual(sourceField?.plantStatus, 'sprouted');
    assert.strictEqual(sourceField?.plantSortId, 202);

    assert.ok(targetField);
    assert.strictEqual(targetField?.active, false);
    assert.strictEqual(targetField?.plantStatus, 'removed');
    assert.strictEqual(targetField?.plantSortId, 101);

    const movedEventsAfterMove = await storage().query.events.findMany({
        where: (events, { inArray }) => inArray(events.id, movedEventIds),
        orderBy: (events, { asc }) => [asc(events.createdAt), asc(events.id)],
    });
    assert.strictEqual(movedEventsAfterMove.length, movedEventIds.length);
    assert.deepStrictEqual(
        movedEventsAfterMove.map((event) => event.aggregateId),
        Array.from(
            { length: movedEventIds.length },
            () => `${raisedBedId.toString()}|2`,
        ),
    );
    assert.deepStrictEqual(
        movedEventsAfterMove.map((event) => event.createdAt.getTime()),
        movedEventsAfterMove.map(
            (event) => movedEventTimestampsById.get(event.id) ?? -1,
        ),
    );

    const sourceEventsAfterMove = await getPlantEventsForAggregate(
        `${raisedBedId.toString()}|0`,
    );
    assert.deepStrictEqual(
        sourceEventsAfterMove.map((event) => event.id),
        sourceEventsBeforeMove.slice(2).map((event) => event.id),
    );
});

test('moveRaisedBedFieldPlantHistory swaps all overlapping target plant cycles and leaves non-overlapping target history in place', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-a');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await Promise.all([
        upsertRaisedBedField({
            raisedBedId,
            positionIndex: 0,
        }),
        upsertRaisedBedField({
            raisedBedId,
            positionIndex: 1,
        }),
    ]);

    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|0`,
            {
                plantSortId: '101',
                scheduledDate: new Date(
                    '2026-01-01T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|1`,
            {
                plantSortId: '303',
                scheduledDate: new Date(
                    '2026-01-10T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|1`,
            {
                status: 'removed',
            },
        ),
    );

    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|1`,
            {
                plantSortId: '404',
                scheduledDate: new Date(
                    '2026-01-20T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|0`,
            {
                status: 'removed',
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|1`,
            {
                status: 'removed',
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|1`,
            {
                plantSortId: '505',
                scheduledDate: new Date(
                    '2026-03-01T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|1`,
            {
                status: 'planned',
            },
        ),
    );

    let [sourceEventsBeforeSwap, targetEventsBeforeSwap] = await Promise.all([
        getPlantEventsForAggregate(`${raisedBedId.toString()}|0`),
        getPlantEventsForAggregate(`${raisedBedId.toString()}|1`),
    ]);
    assert.strictEqual(sourceEventsBeforeSwap.length, 2);
    assert.strictEqual(targetEventsBeforeSwap.length, 6);

    const sourceRemovalEventId = sourceEventsBeforeSwap[1]?.id;
    const firstNonOverlappingTargetEvent = targetEventsBeforeSwap[4];
    assert.ok(sourceRemovalEventId);
    assert.ok(firstNonOverlappingTargetEvent);

    // Force an equal-timestamp boundary so overlap detection has to use event
    // order to keep the next target cycle in place.
    await storage()
        .update(events)
        .set({
            createdAt: firstNonOverlappingTargetEvent.createdAt,
        })
        .where(eq(events.id, sourceRemovalEventId));

    [sourceEventsBeforeSwap, targetEventsBeforeSwap] = await Promise.all([
        getPlantEventsForAggregate(`${raisedBedId.toString()}|0`),
        getPlantEventsForAggregate(`${raisedBedId.toString()}|1`),
    ]);
    assert.strictEqual(sourceEventsBeforeSwap.length, 2);
    assert.strictEqual(targetEventsBeforeSwap.length, 6);

    const sourceCycleEventIds = sourceEventsBeforeSwap.map((event) => event.id);
    const sourcePlantPlaceEventId = sourceEventsBeforeSwap[0]?.id;
    const targetFirstOverlappingCycleEventIds = targetEventsBeforeSwap
        .slice(0, 2)
        .map((event) => event.id);
    const targetSecondOverlappingCycleEventIds = targetEventsBeforeSwap
        .slice(2, 4)
        .map((event) => event.id);
    const targetNonOverlappingCycleEventIds = targetEventsBeforeSwap
        .slice(4)
        .map((event) => event.id);
    assert.ok(sourcePlantPlaceEventId);

    const timestampsByEventId = new Map(
        [...sourceEventsBeforeSwap, ...targetEventsBeforeSwap].map((event) => [
            event.id,
            event.createdAt.getTime(),
        ]),
    );

    const result = await moveRaisedBedFieldPlantHistory({
        raisedBedId,
        sourcePositionIndex: 0,
        targetPositionIndex: 1,
        sourcePlantPlaceEventId,
    });
    assert.strictEqual(result.swapped, true);

    const raisedBed = await getRaisedBed(raisedBedId);
    assert.ok(raisedBed);

    const sourceField = raisedBed.fields.find(
        (candidate) => candidate.positionIndex === 0,
    );
    const targetField = raisedBed.fields.find(
        (candidate) => candidate.positionIndex === 1,
    );

    assert.ok(sourceField);
    assert.strictEqual(sourceField?.active, false);
    assert.strictEqual(sourceField?.plantStatus, 'removed');
    assert.strictEqual(sourceField?.plantSortId, 404);

    assert.ok(targetField);
    assert.strictEqual(targetField?.active, true);
    assert.strictEqual(targetField?.plantStatus, 'planned');
    assert.strictEqual(targetField?.plantSortId, 505);

    const movedEventsAfterSwap = await storage().query.events.findMany({
        where: (events, { inArray }) =>
            inArray(events.id, [
                ...sourceCycleEventIds,
                ...targetFirstOverlappingCycleEventIds,
                ...targetSecondOverlappingCycleEventIds,
                ...targetNonOverlappingCycleEventIds,
            ]),
        orderBy: (events, { asc }) => [asc(events.createdAt), asc(events.id)],
    });
    const aggregateByEventId = new Map(
        movedEventsAfterSwap.map((event) => [event.id, event.aggregateId]),
    );

    for (const eventId of sourceCycleEventIds) {
        assert.strictEqual(
            aggregateByEventId.get(eventId),
            `${raisedBedId.toString()}|1`,
        );
    }
    for (const eventId of targetFirstOverlappingCycleEventIds) {
        assert.strictEqual(
            aggregateByEventId.get(eventId),
            `${raisedBedId.toString()}|0`,
        );
    }
    for (const eventId of targetSecondOverlappingCycleEventIds) {
        assert.strictEqual(
            aggregateByEventId.get(eventId),
            `${raisedBedId.toString()}|0`,
        );
    }
    for (const eventId of targetNonOverlappingCycleEventIds) {
        assert.strictEqual(
            aggregateByEventId.get(eventId),
            `${raisedBedId.toString()}|1`,
        );
    }

    assert.deepStrictEqual(
        movedEventsAfterSwap.map((event) => event.createdAt.getTime()),
        movedEventsAfterSwap.map(
            (event) => timestampsByEventId.get(event.id) ?? -1,
        ),
    );
});

test('getRaisedBed returns the latest plant cycle after a field is removed and replanted', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-a');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });
    const initialRaisedBed = await getRaisedBed(raisedBedId);
    const initialField = initialRaisedBed?.fields.find(
        (candidate) => candidate.positionIndex === 0,
    );
    assert.ok(initialField);

    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|0`,
            {
                plantSortId: '101',
                scheduledDate: new Date(
                    '2026-01-01T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|0`,
            {
                status: 'removed',
            },
        ),
    );
    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|0`,
            {
                plantSortId: '202',
                scheduledDate: null,
            },
        ),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(
            `${raisedBedId.toString()}|0`,
            {
                status: 'sprouted',
            },
        ),
    );

    const raisedBed = await getRaisedBed(raisedBedId);
    assert.ok(raisedBed);

    const field = raisedBed.fields.find(
        (candidate) => candidate.positionIndex === 0,
    );
    assert.ok(field);
    assert.strictEqual(raisedBed.fields.length, 1);
    assert.strictEqual(field?.id, initialField.id);
    assert.strictEqual(field?.active, true);
    assert.strictEqual(field?.plantStatus, 'sprouted');
    assert.strictEqual(field?.plantSortId, 202);
    assert.strictEqual(field?.plantScheduledDate, undefined);
    assert.strictEqual(field?.plantSowDate, undefined);
    assert.ok(field?.plantGrowthDate instanceof Date);
    assert.strictEqual(field?.plantDeadDate, undefined);
    assert.strictEqual(field?.plantHarvestedDate, undefined);
    assert.strictEqual(field?.plantRemovedDate, undefined);
    assert.strictEqual(field?.stoppedDate, undefined);
    assert.strictEqual(field?.toBeRemoved, false);
    assert.strictEqual(field?.plantCycles.length, 2);
    assert.deepStrictEqual(
        field?.plantCycles.map((plantCycle) => plantCycle.plantSortId),
        [101, 202],
    );
    assert.deepStrictEqual(
        field?.plantCycles.map((plantCycle) => plantCycle.active),
        [false, true],
    );
});

test('a later placement supersedes an unterminated historical plant cycle', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-superseded-cycle');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    const aggregateId = `${raisedBedId.toString()}|0`;

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
            plantSortId: '101',
            scheduledDate: '2026-01-01T00:00:00.000Z',
        }),
    );
    const replacement = await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
            plantSortId: '202',
            scheduledDate: '2026-02-01T00:00:00.000Z',
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'removed',
        }),
    );

    const [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.ok(field);
    assert.strictEqual(field.active, false);
    assert.deepStrictEqual(
        field.plantCycles.map((plantCycle) => plantCycle.plantSortId),
        [101, 202],
    );
    assert.deepStrictEqual(
        field.plantCycles.map((plantCycle) => plantCycle.active),
        [false, false],
    );
    assert.strictEqual(
        field.plantCycles[0]?.stoppedDate?.getTime(),
        replacement.createdAt.getTime(),
    );
});

test('malformed historical field events use the permissive read fallback without payload logging', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(
        gardenId,
        'block-malformed-history-fallback',
    );
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    const aggregateId = `${raisedBedId.toString()}|0`;
    await upsertRaisedBedField({ raisedBedId, positionIndex: 0 });
    const [unsupportedPlace, replacementPlace] = await storage()
        .insert(events)
        .values([
            {
                aggregateId,
                type: knownEventTypes.raisedBedFields.plantPlace,
                version: 2,
                data: {
                    plantSortId: '101',
                    scheduledDate: null,
                },
                createdAt: new Date('2026-01-01T08:00:00.000Z'),
            },
            {
                aggregateId,
                type: knownEventTypes.raisedBedFields.plantPlace,
                version: 1,
                data: {
                    plantSortId: '202',
                    scheduledDate: null,
                },
                createdAt: new Date('2026-02-01T08:00:00.000Z'),
            },
        ])
        .returning();
    assert.ok(unsupportedPlace && replacementPlace);

    const originalWarn = console.warn;
    const warnings: unknown[][] = [];
    console.warn = (...args: unknown[]) => {
        warnings.push(args);
    };
    let field:
        | Awaited<ReturnType<typeof getRaisedBedFieldsWithEvents>>[number]
        | undefined;
    try {
        [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    } finally {
        console.warn = originalWarn;
    }

    assert.ok(field);
    assert.deepStrictEqual(
        field.plantCycles.map((cycle) => ({
            active: cycle.active,
            plantSortId: cycle.plantSortId,
            stoppedDate: cycle.stoppedDate?.toISOString(),
        })),
        [
            {
                active: false,
                plantSortId: 101,
                stoppedDate: replacementPlace.createdAt.toISOString(),
            },
            {
                active: true,
                plantSortId: 202,
                stoppedDate: undefined,
            },
        ],
    );
    assert.deepStrictEqual(warnings, [
        [
            'Raised-bed field history used compatibility projection',
            {
                code: 'unsupported_event_version',
                eventId: unsupportedPlace.id,
            },
        ],
    ]);
});

test('raised bed field sowing location is projected from schedule events', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-sowing-location');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });

    const aggregateId = `${raisedBedId.toString()}|0`;
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
            plantSortId: '101',
            scheduledDate: new Date('2026-01-01T00:00:00.000Z').toISOString(),
        }),
    );

    let [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.strictEqual(field?.sowingLocation, 'direct');

    await createEvent(
        knownEvents.raisedBedFields.plantScheduleV1(aggregateId, {
            scheduledDate: new Date('2026-01-02T00:00:00.000Z').toISOString(),
            sowingLocation: 'greenhouse',
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantScheduleV1(aggregateId, {
            scheduledDate: new Date('2026-01-03T00:00:00.000Z').toISOString(),
        }),
    );

    [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.strictEqual(field?.sowingLocation, 'greenhouse');
    assert.strictEqual(
        field?.plantScheduledDate?.toISOString(),
        '2026-01-03T00:00:00.000Z',
    );

    let [plantCycle] = await getRaisedBedFieldPlantCycles(raisedBedId);
    assert.strictEqual(plantCycle?.sowingLocation, 'greenhouse');

    await createEvent(
        knownEvents.raisedBedFields.plantScheduleV1(aggregateId, {
            scheduledDate: field?.plantScheduledDate?.toISOString(),
            sowingLocation: 'direct',
        }),
    );

    [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.strictEqual(field?.sowingLocation, 'direct');

    [plantCycle] = await getRaisedBedFieldPlantCycles(raisedBedId);
    assert.strictEqual(plantCycle?.sowingLocation, 'direct');
});

test('greenhouse outlet seedlings preserve effective sowing date', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-outlet-seedling');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    const sowingDate = '2026-04-01T00:00:00.000Z';

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });

    const aggregateId = `${raisedBedId.toString()}|0`;
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
            plantSortId: '101',
            scheduledDate: null,
            sowingLocation: 'greenhouse',
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'sowed',
            effectiveDate: sowingDate,
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'sprouted',
        }),
    );

    const [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.strictEqual(field?.sowingLocation, 'greenhouse');
    assert.strictEqual(field?.plantStatus, 'sprouted');
    assert.strictEqual(field?.plantSowDate?.toISOString(), sowingDate);
    assert.ok(field?.plantGrowthDate);

    const [plantCycle] = await getRaisedBedFieldPlantCycles(raisedBedId);
    assert.strictEqual(plantCycle?.sowingLocation, 'greenhouse');
    assert.strictEqual(plantCycle?.plantStatus, 'sprouted');
    assert.strictEqual(plantCycle?.plantSowDate?.toISOString(), sowingDate);
    assert.strictEqual(
        plantCycle?.statusChanges[0]?.occurredAt.toISOString(),
        sowingDate,
    );
});

test('terminal active statuses preserve stopped dates and corrections clear them', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(
        gardenId,
        'block-terminal-active-statuses',
    );
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    const statuses = ['notSprouted', 'died', 'harvested'] as const;
    const stoppedAt = '2026-08-02T16:11:19.314Z';

    for (const [positionIndex, status] of statuses.entries()) {
        const aggregateId = `${raisedBedId.toString()}|${positionIndex.toString()}`;
        await upsertRaisedBedField({ raisedBedId, positionIndex });
        await createEvent(
            knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
                plantSortId: '101',
                scheduledDate: null,
            }),
        );
        await createEvent(
            knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
                status,
                effectiveDate: stoppedAt,
            }),
        );
    }

    let fields = await getRaisedBedFieldsWithEvents(raisedBedId);
    for (const field of fields) {
        assert.equal(field.active, true);
        assert.equal(field.toBeRemoved, true, field.plantStatus);
        assert.equal(field.plantCycles[0]?.active, true);
        assert.equal(
            field.plantCycles[0]?.toBeRemoved,
            true,
            field.plantStatus,
        );
        assert.equal(
            field.plantCycles[0]?.stoppedDate?.toISOString(),
            stoppedAt,
        );
    }

    for (const positionIndex of statuses.keys()) {
        await createEvent(
            knownEvents.raisedBedFields.plantUpdateV1(
                `${raisedBedId.toString()}|${positionIndex.toString()}`,
                { status: 'ready' },
            ),
        );
    }
    fields = await getRaisedBedFieldsWithEvents(raisedBedId);
    for (const field of fields) {
        assert.equal(field.toBeRemoved, false);
        assert.equal(field.plantCycles[0]?.active, true);
        assert.equal(field.plantCycles[0]?.stoppedDate, undefined);
        assert.equal(field.plantCycles[0]?.toBeRemoved, false);
    }
});

for (const terminalStatus of ['harvested', 'died']) {
    test(`ready plants can become ${terminalStatus}, be removed and leave a reusable field`, async () => {
        createTestDb();
        const accountId = await createAccount();
        const farmId = await ensureFarmId();
        const gardenId = await createTestGarden({ accountId, farmId });
        const blockId = await createTestBlock(
            gardenId,
            `block-${terminalStatus}-removal`,
        );
        const raisedBedId = await createTestRaisedBed(
            gardenId,
            accountId,
            blockId,
        );
        const aggregateId = `${raisedBedId.toString()}|0`;
        await upsertRaisedBedField({ raisedBedId, positionIndex: 0 });
        const placement = await createEvent(
            knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
                plantSortId: '101',
                scheduledDate: null,
            }),
        );
        for (const status of [
            'sowed',
            'sprouted',
            'firstFlowers',
            'firstFruitSet',
            'ready',
        ]) {
            await createEvent(
                knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
                    status,
                }),
            );
        }
        const [readyField] = await getRaisedBedFieldsWithEvents(raisedBedId);
        assert.equal(readyField?.toBeRemoved, false);

        const terminalEvent = await createEvent(
            knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
                status: terminalStatus,
            }),
        );
        const [terminalField] = await getRaisedBedFieldsWithEvents(raisedBedId);
        const [terminalCycle] = await getRaisedBedFieldPlantCycles(raisedBedId);
        assert.ok(terminalField);
        assert.ok(terminalCycle);
        // These projections drive both the Garden removal control and the
        // PATCH endpoint's removal and active-cycle identity checks.
        for (const projection of [terminalField, terminalCycle]) {
            assert.equal(projection.plantStatus, terminalStatus);
            assert.equal(projection.active, true);
            assert.equal(projection.toBeRemoved, true);
            assert.equal(
                projection.stoppedDate?.getTime(),
                terminalEvent.createdAt.getTime(),
            );
            const terminalDate =
                terminalStatus === 'harvested'
                    ? projection.plantHarvestedDate
                    : projection.plantDeadDate;
            assert.equal(
                terminalDate?.getTime(),
                terminalEvent.createdAt.getTime(),
            );
        }
        assert.equal(terminalCycle.plantPlaceEventId, placement.id);
        assert.equal(terminalCycle.endedEventId, terminalEvent.id);

        const removal = await createEvent(
            knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
                status: 'removed',
            }),
        );
        const [removedField] = await getRaisedBedFieldsWithEvents(raisedBedId);
        const [removedCycle] = await getRaisedBedFieldPlantCycles(raisedBedId);
        assert.equal(removedField?.active, false);
        assert.equal(removedCycle?.active, false);
        assert.equal(
            removedCycle?.plantRemovedDate?.getTime(),
            removal.createdAt.getTime(),
        );
        assert.equal(removedCycle?.plantPlaceEventId, placement.id);

        const replacement = await createEvent(
            knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
                plantSortId: '202',
                scheduledDate: null,
            }),
        );
        const [replantedField] =
            await getRaisedBedFieldsWithEvents(raisedBedId);
        assert.ok(replantedField);
        assert.equal(replantedField.active, true);
        assert.equal(replantedField.plantSortId, 202);
        assert.equal(replantedField.toBeRemoved, false);
        assert.equal(replantedField.plantHarvestedDate, undefined);
        assert.equal(replantedField.plantDeadDate, undefined);
        assert.equal(replantedField.plantRemovedDate, undefined);
        assert.deepEqual(
            replantedField.plantCycles.map((cycle) => ({
                active: cycle.active,
                plantPlaceEventId: cycle.plantPlaceEventId,
            })),
            [
                { active: false, plantPlaceEventId: placement.id },
                { active: true, plantPlaceEventId: replacement.id },
            ],
        );
    });
}

test('live status correction clears stale terminal plant dates', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(
        gardenId,
        'block-live-status-correction',
    );
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    const aggregateId = `${raisedBedId.toString()}|0`;

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
            plantSortId: '101',
            scheduledDate: '2026-06-26T00:00:00.000Z',
            sowingLocation: 'greenhouse',
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'sowed',
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'sprouted',
            effectiveDate: '2026-07-13T10:00:00.000Z',
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'died',
            effectiveDate: '2026-08-02T16:11:19.314Z',
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'sprouted',
            effectiveDate: '2026-08-02T10:00:00.000Z',
        }),
    );

    const [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.strictEqual(field?.active, true);
    assert.strictEqual(field?.plantStatus, 'sprouted');
    assert.strictEqual(field?.sowingLocation, 'greenhouse');
    assert.strictEqual(
        field?.plantGrowthDate?.toISOString(),
        '2026-08-02T10:00:00.000Z',
    );
    assert.strictEqual(field?.plantDeadDate, undefined);
    assert.strictEqual(field?.plantHarvestedDate, undefined);
    assert.strictEqual(field?.plantRemovedDate, undefined);
    assert.strictEqual(field?.stoppedDate, undefined);
    assert.strictEqual(field?.toBeRemoved, false);

    const [plantCycle] = await getRaisedBedFieldPlantCycles(raisedBedId);
    assert.strictEqual(plantCycle?.active, true);
    assert.strictEqual(plantCycle?.plantStatus, 'sprouted');
    assert.strictEqual(plantCycle?.sowingLocation, 'greenhouse');
    assert.strictEqual(
        plantCycle?.plantGrowthDate?.toISOString(),
        '2026-08-02T10:00:00.000Z',
    );
    assert.strictEqual(plantCycle?.plantDeadDate, undefined);
    assert.strictEqual(plantCycle?.plantHarvestedDate, undefined);
    assert.strictEqual(plantCycle?.plantRemovedDate, undefined);
    assert.strictEqual(plantCycle?.stoppedDate, undefined);
    assert.strictEqual(plantCycle?.toBeRemoved, false);
});

test('raised bed field assignment metadata is projected for assign and unassign updates', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-assignment');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    const assignedUserId = await createUserWithPassword(
        'assigned-user@example.com',
        'password',
    );
    const assignedByUserId = await createUserWithPassword(
        'assigned-by@example.com',
        'password',
    );

    await Promise.all([
        assignUserToFarm(farmId, assignedUserId),
        assignUserToFarm(farmId, assignedByUserId),
        upsertRaisedBedField({
            raisedBedId,
            positionIndex: 0,
        }),
    ]);

    const aggregateId = `${raisedBedId.toString()}|0`;
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
            plantSortId: '101',
            scheduledDate: new Date('2026-01-01T00:00:00.000Z').toISOString(),
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            assignedUserId,
            assignedBy: assignedByUserId,
        }),
    );

    let [plantCycle] = await getRaisedBedFieldPlantCycles(raisedBedId);
    assert.ok(plantCycle);
    assert.strictEqual(plantCycle.assignedUserId, assignedUserId);
    assert.strictEqual(plantCycle.assignedBy, assignedByUserId);
    assert.ok(plantCycle.assignedAt instanceof Date);

    let [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.ok(field);
    assert.strictEqual(field.assignedUserId, assignedUserId);
    assert.strictEqual(field.assignedBy, assignedByUserId);
    assert.ok(field.assignedAt instanceof Date);

    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            assignedUserId: null,
            assignedUserIds: [],
            assignedBy: assignedByUserId,
        }),
    );

    [plantCycle] = await getRaisedBedFieldPlantCycles(raisedBedId);
    assert.ok(plantCycle);
    assert.strictEqual(plantCycle.assignedUserId, null);
    assert.strictEqual(plantCycle.assignedBy, null);
    assert.strictEqual(plantCycle.assignedAt, undefined);

    [field] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.ok(field);
    assert.strictEqual(field.assignedUserId, null);
    assert.strictEqual(field.assignedBy, null);
    assert.strictEqual(field.assignedAt, undefined);
});

test('active plant status date updates the existing status event', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-status-date-edit');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });

    const aggregateId = `${raisedBedId.toString()}|0`;
    await createEvent({
        ...knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
            plantSortId: '101',
            scheduledDate: null,
        }),
        createdAt: new Date('2026-01-01T12:00:00.000Z'),
    });
    await createEvent({
        ...knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'sowed',
        }),
        createdAt: new Date('2026-01-02T12:00:00.000Z'),
    });
    await createEvent({
        ...knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'sprouted',
        }),
        createdAt: new Date('2026-01-10T12:00:00.000Z'),
    });
    await createEvent({
        ...knownEvents.raisedBedFields.plantScheduleV1(aggregateId, {
            scheduledDate: null,
        }),
        createdAt: new Date('2026-01-15T12:00:00.000Z'),
    });

    const eventsBefore = await getPlantEventsForAggregate(aggregateId);
    const sproutedEventBefore = eventsBefore.find((event) => {
        const data = event.data as Record<string, unknown> | null;
        return data?.status === 'sprouted';
    });
    assert.ok(sproutedEventBefore);

    const tooEarlyUpdated =
        await updateActiveRaisedBedFieldPlantStatusEventCreatedAt({
            raisedBedId,
            positionIndex: 0,
            status: 'sprouted',
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
        });
    const tooLateUpdated =
        await updateActiveRaisedBedFieldPlantStatusEventCreatedAt({
            raisedBedId,
            positionIndex: 0,
            status: 'sprouted',
            createdAt: new Date('2026-01-16T12:00:00.000Z'),
        });

    assert.strictEqual(tooEarlyUpdated, false);
    assert.strictEqual(tooLateUpdated, false);

    const eventsAfterRejectedEdits =
        await getPlantEventsForAggregate(aggregateId);
    const sproutedEventAfterRejectedEdits = eventsAfterRejectedEdits.find(
        (event) => {
            const data = event.data as Record<string, unknown> | null;
            return data?.status === 'sprouted';
        },
    );
    assert.strictEqual(
        sproutedEventAfterRejectedEdits?.createdAt.toISOString(),
        '2026-01-10T12:00:00.000Z',
    );

    const updated = await updateActiveRaisedBedFieldPlantStatusEventCreatedAt({
        raisedBedId,
        positionIndex: 0,
        status: 'sprouted',
        createdAt: new Date('2026-01-12T12:00:00.000Z'),
    });

    assert.strictEqual(updated, true);

    const eventsAfter = await getPlantEventsForAggregate(aggregateId);
    const sproutedEventsAfter = eventsAfter.filter((event) => {
        const data = event.data as Record<string, unknown> | null;
        return data?.status === 'sprouted';
    });
    assert.strictEqual(eventsAfter.length, eventsBefore.length);
    assert.strictEqual(sproutedEventsAfter.length, 1);
    assert.strictEqual(sproutedEventsAfter[0]?.id, sproutedEventBefore.id);
    assert.strictEqual(
        sproutedEventsAfter[0]?.createdAt.toISOString(),
        '2026-01-12T12:00:00.000Z',
    );

    const raisedBed = await getRaisedBed(raisedBedId);
    const field = raisedBed?.fields.find(
        (candidate) => candidate.positionIndex === 0,
    );
    assert.strictEqual(field?.plantStatus, 'sprouted');
    assert.strictEqual(
        field?.plantGrowthDate?.toISOString(),
        '2026-01-12T12:00:00.000Z',
    );
});

test('upsertRaisedBedField reuses the same row after a field is deleted and planted again', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(gardenId, 'block-a');
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });

    const initialRaisedBed = await getRaisedBed(raisedBedId);
    const initialField = initialRaisedBed?.fields.find(
        (candidate) => candidate.positionIndex === 0,
    );
    assert.ok(initialField);

    await createEvent(
        knownEvents.raisedBedFields.deletedV1(`${raisedBedId.toString()}|0`),
    );
    await deleteRaisedBedField(raisedBedId, 0);

    const deletedFields = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.strictEqual(deletedFields.length, 0);

    await upsertRaisedBedField({
        raisedBedId,
        positionIndex: 0,
    });
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(
            `${raisedBedId.toString()}|0`,
            {
                plantSortId: '303',
                scheduledDate: new Date(
                    '2026-03-01T00:00:00.000Z',
                ).toISOString(),
            },
        ),
    );

    const raisedBed = await getRaisedBed(raisedBedId);
    assert.ok(raisedBed);
    assert.strictEqual(raisedBed.fields.length, 1);

    const field = raisedBed.fields.find(
        (candidate) => candidate.positionIndex === 0,
    );
    assert.ok(field);
    assert.strictEqual(field?.id, initialField.id);
    assert.strictEqual(field?.active, true);
    assert.strictEqual(field?.plantSortId, 303);
});

test('admin sort correction retains the active legacy cycle and refuses stale or unauthorized edits', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const blockId = await createTestBlock(
        gardenId,
        `correction-${randomUUID()}`,
    );
    const raisedBedId = await createTestRaisedBed(gardenId, accountId, blockId);
    await upsertRaisedBedField({ raisedBedId, positionIndex: 0 });
    await upsertEntityType({ name: 'plantSort', label: 'Plant sort' });
    const plantSortId = await createEntity('plantSort');
    const nextPlantSortId = await createEntity('plantSort');
    const adminId = randomUUID();
    await storage()
        .insert(users)
        .values({
            id: adminId,
            userName: `${adminId}@example.com`,
            role: 'admin',
        });
    const aggregateId = `${raisedBedId}|0`;
    await createEvent(
        knownEvents.raisedBedFields.plantPlaceV1(aggregateId, {
            plantSortId: String(plantSortId),
            scheduledDate: undefined,
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'sowed',
        }),
    );
    await createEvent(
        knownEvents.raisedBedFields.plantUpdateV1(aggregateId, {
            status: 'firstFruitSet',
        }),
    );
    const [before] = await getRaisedBedFieldsWithEvents(raisedBedId);
    const cycle = before?.plantCycles.find((cycle) => cycle.active);
    assert.ok(before && cycle);
    const identity: import('@gredice/storage').LegacyPlantSortCorrectionIdentity =
        {
            kind: 'legacy',
            raisedBedId,
            positionIndex: 0,
            expectedPlantCycleEventId: cycle.plantPlaceEventId,
            expectedPlantCycleVersionEventId: cycle.endedEventId,
            expectedPlantSortId: plantSortId,
        };
    const actor: { role: 'admin'; userId: string } = {
        role: 'admin',
        userId: adminId,
    };
    await assert.rejects(
        correctLegacyRaisedBedPlantSort({
            ...identity,
            actor: { role: 'farmer', userId: adminId },
            plantSortId: nextPlantSortId,
        }),
    );
    await assert.rejects(
        correctLegacyRaisedBedPlantSort({
            ...identity,
            actor,
            plantSortId: -1,
        }),
    );
    await storage()
        .update(raisedBeds)
        .set({ status: 'abandoned' })
        .where(eq(raisedBeds.id, raisedBedId));
    await assert.rejects(
        correctLegacyRaisedBedPlantSort({
            ...identity,
            actor,
            plantSortId: nextPlantSortId,
        }),
        { code: 'invalid_status' },
    );
    await storage()
        .update(raisedBeds)
        .set({ status: 'active', isDeleted: true })
        .where(eq(raisedBeds.id, raisedBedId));
    await assert.rejects(
        correctLegacyRaisedBedPlantSort({
            ...identity,
            actor,
            plantSortId: nextPlantSortId,
        }),
        { code: 'not_found' },
    );
    await storage()
        .update(raisedBeds)
        .set({ isDeleted: false })
        .where(eq(raisedBeds.id, raisedBedId));
    await storage()
        .update(entities)
        .set({ isDeleted: true })
        .where(eq(entities.id, nextPlantSortId));
    await assert.rejects(
        correctLegacyRaisedBedPlantSort({
            ...identity,
            actor,
            plantSortId: nextPlantSortId,
        }),
        { code: 'invalid_input' },
    );
    await storage()
        .update(entities)
        .set({ isDeleted: false })
        .where(eq(entities.id, nextPlantSortId));
    await correctLegacyRaisedBedPlantSort({
        ...identity,
        actor,
        plantSortId: nextPlantSortId,
    });
    const [after] = await getRaisedBedFieldsWithEvents(raisedBedId);
    assert.ok(after);
    assert.equal(after.plantSortId, nextPlantSortId);
    assert.equal(after.plantStatus, 'firstFruitSet');
    assert.equal(after.plantStatusEventId, before.plantStatusEventId);
    assert.deepEqual(after.plantSowDate, before.plantSowDate);
    assert.equal(after.plantCycles.length, before.plantCycles.length);
    assert.equal(
        after.plantCycles.find((cycle) => cycle.active)?.plantPlaceEventId,
        cycle.plantPlaceEventId,
    );
    await assert.rejects(
        correctLegacyRaisedBedPlantSort({ ...identity, actor, plantSortId }),
    );
    const audit = (await getPlantEventsForAggregate(aggregateId)).at(-1);
    assert.equal(audit?.type, knownEventTypes.raisedBedFields.plantReplaceSort);
    assert.deepEqual(audit?.data, {
        plantSortId: String(nextPlantSortId),
        previousPlantSortId: plantSortId,
        correctedBy: adminId,
    });
});
