import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    completeSelectedRaisedBedPlantingTask,
    createAccount,
    createSandboxGarden,
    deleteRaisedBed,
    getRaisedBedFieldsWithEventsForBeds,
    getRaisedBedPlantingsForRaisedBeds,
    getRaisedBedsWithPlantingsToReview,
    knownEventTypes,
    storage,
    verifySelectedRaisedBedPlantingTask,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import {
    events,
    raisedBedFields,
    raisedBedPlantings,
    raisedBeds,
} from '../src/schema';
import { createSelectedTaskFixture } from './helpers/selectedPlantingFixture';
import {
    createTestBlock,
    createTestGarden,
    createTestRaisedBed,
    ensureFarmId,
} from './helpers/testHelpers';
import { createTestDb } from './testDb';

type FieldEvent = {
    type: string;
    data?: Record<string, unknown>;
    day?: number;
};

const fieldEvents = knownEventTypes.raisedBedFields;
const sown = {
    type: fieldEvents.plantPlace,
    data: { plantSortId: '99', scheduledDate: '2026-05-01T08:00:00.000Z' },
};

function status(value: string | null, day?: number): FieldEvent {
    return { type: fieldEvents.plantUpdate, data: { status: value }, day };
}

const replacedSort = {
    type: fieldEvents.plantReplaceSort,
    data: { plantSortId: '100' },
};

const historiesToReview: Record<string, FieldEvent[]> = {
    'not confirmed': [sown],
    'not verified': [
        sown,
        status('planned'),
        status('pendingVerification'),
        { type: fieldEvents.weedStateSet, data: { level: 'low' } },
    ],
    'sown again after removal': [sown, status('removed'), sown],
    'assigned without a status': [
        sown,
        {
            type: fieldEvents.plantUpdate,
            data: { assignedUserId: 'farmer-1', assignedBy: 'admin-1' },
        },
    ],
    'status written as null': [
        sown,
        status('pendingVerification'),
        status(null),
    ],
    'sort replaced before verification': [
        sown,
        status('pendingVerification'),
        replacedSort,
    ],
    // An admin can delete the sowing from the history and leave the rest.
    'only a replaced sort is left': [replacedSort],
    'confirmation recorded late for an earlier day': [
        sown,
        status('pendingVerification', 3),
        status('planned', 2),
    ],
};

const otherHistories: Record<string, FieldEvent[]> = {
    'never sown': [],
    confirmed: [sown, status('planned')],
    'sort replaced after confirmation': [sown, status('planned'), replacedSort],
    verified: [sown, status('pendingVerification'), status('sowed')],
    blocked: [sown, { type: fieldEvents.plantBlock, data: {} }],
    cancelled: [sown, { type: fieldEvents.delete }],
    'verification recorded late for an earlier day': [
        sown,
        status('sowed', 3),
        status('pendingVerification', 2),
    ],
};

const histories = Object.entries({ ...historiesToReview, ...otherHistories });

async function createBed(gardenId: number, accountId: string) {
    const blockId = await createTestBlock(gardenId, `review-${randomUUID()}`);
    return createTestRaisedBed(gardenId, accountId, blockId);
}

async function addField(
    raisedBedId: number,
    positionIndex: number,
    history: FieldEvent[],
) {
    await storage()
        .insert(raisedBedFields)
        .values({ raisedBedId, positionIndex });
    if (history.length === 0) return;

    // One statement, so events of the same day share their time and only their
    // ID keeps them in order.
    await storage()
        .insert(events)
        .values(
            history.map(({ type, data, day = 1 }) => ({
                type,
                version: 1,
                aggregateId: `${raisedBedId}|${positionIndex}`,
                data,
                createdAt: new Date(Date.UTC(2026, 4, day)),
            })),
        );
}

function byId<T extends { id: number }>(rows: T[] = []) {
    return rows.toSorted((left, right) => left.id - right.id);
}

async function readBedToReview(raisedBedId: number) {
    return (await getRaisedBedsWithPlantingsToReview()).find(
        (raisedBed) => raisedBed.id === raisedBedId,
    );
}

test('fields to review are the ones the full history leaves unconfirmed or unverified', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const raisedBedId = await createBed(gardenId, accountId);
    for (const [positionIndex, [, history]] of histories.entries()) {
        await addField(raisedBedId, positionIndex, history);
    }
    // Two rows can share one position, and the counts include both.
    await addField(raisedBedId, 0, []);

    const bed = await readBedToReview(raisedBedId);
    const allFields = (
        await getRaisedBedFieldsWithEventsForBeds([raisedBedId])
    ).get(raisedBedId);

    assert.deepEqual(
        new Set(
            bed?.fields.map((field) => histories[field.positionIndex]?.[0]),
        ),
        new Set(Object.keys(historiesToReview)),
    );
    assert.deepEqual(
        byId(bed?.fields),
        byId(
            allFields?.filter(
                ({ plantSortId, plantStatus = plantSortId ? 'new' : 'none' }) =>
                    ['new', 'pendingVerification'].includes(plantStatus),
            ),
        ),
    );
    assert.equal(
        bed?.fields.filter((field) => field.positionIndex === 0).length,
        2,
    );
});

test('beds to review include beds without a garden, but no play gardens or deleted beds and fields', async () => {
    createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const sandboxGardenId = await createSandboxGarden({ accountId });
    const [abandonedId, orphanedId, clearedId, deletedId, sandboxId] = [
        await createBed(gardenId, accountId),
        await createBed(gardenId, accountId),
        await createBed(gardenId, accountId),
        await createBed(gardenId, accountId),
        await createBed(sandboxGardenId, accountId),
    ];
    for (const raisedBedId of [
        abandonedId,
        orphanedId,
        clearedId,
        deletedId,
        sandboxId,
    ]) {
        await addField(raisedBedId, 0, [sown]);
    }
    await storage()
        .update(raisedBeds)
        .set({ physicalId: 'review-7', status: 'abandoned' })
        .where(eq(raisedBeds.id, abandonedId));
    // Deleting an account keeps its beds, but takes them out of the garden.
    await storage()
        .update(raisedBeds)
        .set({ gardenId: null })
        .where(eq(raisedBeds.id, orphanedId));
    await storage()
        .update(raisedBedFields)
        .set({ isDeleted: true })
        .where(eq(raisedBedFields.raisedBedId, clearedId));
    await deleteRaisedBed(deletedId);

    const abandonedBed = await readBedToReview(abandonedId);
    assert.equal(abandonedBed?.physicalId, 'review-7');
    assert.equal(abandonedBed?.status, 'abandoned');
    assert.equal(abandonedBed?.fields.length, 1);
    assert.equal((await readBedToReview(orphanedId))?.fields.length, 1);
    assert.equal(await readBedToReview(clearedId), undefined);
    assert.equal(await readBedToReview(deletedId), undefined);
    assert.equal(await readBedToReview(sandboxId), undefined);
});

test('a selected planting is up for review only between completion and verification', async () => {
    const fixture = await createSelectedTaskFixture();
    const { raisedBedId } = fixture;
    assert.equal(await readBedToReview(raisedBedId), undefined);

    const completed = await completeSelectedRaisedBedPlantingTask({
        ...fixture.task.identity,
        commandId: randomUUID(),
        actor: { userId: fixture.farmerId, role: 'farmer' },
    });
    const bed = await readBedToReview(raisedBedId);
    assert.deepEqual(bed?.fields, []);
    assert.equal(
        bed?.plantings[0]?.selectedTask?.status,
        'pendingVerification',
    );
    assert.deepEqual(
        bed?.plantings,
        (await getRaisedBedPlantingsForRaisedBeds([raisedBedId])).get(
            raisedBedId,
        ),
    );

    await verifySelectedRaisedBedPlantingTask({
        ...completed.task.identity,
        commandId: randomUUID(),
        actor: { userId: fixture.adminId, role: 'admin' },
    });
    assert.equal(await readBedToReview(raisedBedId), undefined);
});

test('a planting without its history does not stop the review list', async (t) => {
    const broken = await createSelectedTaskFixture();
    const waiting = await createSelectedTaskFixture();
    await completeSelectedRaisedBedPlantingTask({
        ...waiting.task.identity,
        commandId: randomUUID(),
        actor: { userId: waiting.farmerId, role: 'farmer' },
    });
    t.after(async () => {
        // Reads of every bed in other specs would fail on this planting.
        await storage()
            .update(raisedBedPlantings)
            .set({ isDeleted: true })
            .where(eq(raisedBedPlantings.id, broken.plantingId));
    });
    await storage()
        .delete(events)
        .where(eq(events.aggregateId, broken.aggregateId));

    await assert.rejects(
        getRaisedBedPlantingsForRaisedBeds([broken.raisedBedId]),
        { name: 'RaisedBedPlantingError', code: 'integrity_error' },
    );
    assert.equal(await readBedToReview(broken.raisedBedId), undefined);
    assert.equal(
        (await readBedToReview(waiting.raisedBedId))?.plantings.length,
        1,
    );
});
