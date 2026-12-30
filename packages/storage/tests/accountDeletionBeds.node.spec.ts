import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { eq, inArray } from 'drizzle-orm';
import {
    createAccount,
    createGardenBlock,
    createUserWithPassword,
    deleteAccountWithDependencies,
    knownEventTypes,
    storage,
} from '../src';
import {
    accountUsers,
    events,
    farmUsers,
    operations,
    raisedBedFields,
    raisedBedSensors,
    raisedBeds,
} from '../src/schema';
import { createTestGarden, ensureFarmId } from './helpers/testHelpers';
import { createTestDb } from './testDb';

test('registration starter bed survives rollback and is erased with its account', async (t) => {
    const db = createTestDb();
    const farmId = await ensureFarmId();
    const userId = await createUserWithPassword(
        `${randomUUID()}@example.test`,
        randomUUID(),
    );
    const link = await db.query.accountUsers.findFirst({
        where: eq(accountUsers.userId, userId),
    });
    assert.ok(link);
    const { accountId } = link;
    const [starter] = await db
        .update(raisedBeds)
        .set({ name: 'Private garden nickname' })
        .where(eq(raisedBeds.accountId, accountId))
        .returning();
    assert.ok(starter);
    const readBed = () =>
        db.query.raisedBeds.findFirst({
            where: eq(raisedBeds.id, starter.id),
        });

    // A numeric aggregate ID can also belong to a different event family.
    const [other] = await db
        .insert(events)
        .values({
            type: knownEventTypes.transactions.update,
            aggregateId: String(starter.id),
            version: 1,
            data: {},
        })
        .returning({ id: events.id });
    t.after(async () => {
        await db.delete(events).where(eq(events.id, other.id));
    });
    await db.insert(farmUsers).values({ userId, farmId });
    const remove = () =>
        deleteAccountWithDependencies(accountId, userId, false);
    await assert.rejects(remove, /delete from "users"/i);
    assert.deepEqual(await readBed(), starter);
    await db.delete(farmUsers).where(eq(farmUsers.userId, userId));
    await remove();
    assert.equal(await readBed(), undefined);
    assert.ok(
        await db.query.events.findFirst({ where: eq(events.id, other.id) }),
    );
});

test('deletion removes names but keeps physical, paid, legacy and previously used beds', async (t) => {
    const db = createTestDb();
    const accountId = await createAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    async function bed(paidSunflowers: number | null = 0) {
        const blockId = await createGardenBlock(
            gardenId,
            'Raised_Bed',
            null,
            storage(),
            { paidSunflowers },
        );
        const [row] = await db
            .insert(raisedBeds)
            .values({
                accountId,
                gardenId,
                blockId,
                name: 'Private garden nickname',
            })
            .returning({ id: raisedBeds.id });
        return row.id;
    }

    const physical = await bed();
    const physicalId = randomUUID();
    await db
        .update(raisedBeds)
        .set({ physicalId })
        .where(eq(raisedBeds.id, physical));
    const built = await bed();
    await db
        .update(raisedBeds)
        .set({ status: 'built' })
        .where(eq(raisedBeds.id, built));
    const field = await bed();
    await db
        .insert(raisedBedFields)
        .values({ raisedBedId: field, positionIndex: 0 });
    const sensor = await bed();
    await db.insert(raisedBedSensors).values({ raisedBedId: sensor });
    const operated = await bed();
    await db.insert(operations).values({
        raisedBedId: operated,
        entityId: 1,
        entityTypeName: 'operation',
    });
    const recorded = await bed();
    const recordedField = await bed();
    const history = await db
        .insert(events)
        .values([
            {
                type: knownEventTypes.raisedBeds.create,
                aggregateId: String(recorded),
                version: 1,
                data: {},
            },
            {
                type: knownEventTypes.raisedBedFields.create,
                aggregateId: `${recordedField}|0`,
                version: 1,
                data: {},
            },
        ])
        .returning({ id: events.id });
    const retained = [
        physical,
        built,
        field,
        sensor,
        operated,
        recorded,
        recordedField,
        await bed(10),
        await bed(null),
    ];
    const unused = await bed();
    const otherAccountId = await createAccount();
    const [other] = await db
        .insert(raisedBeds)
        .values({ accountId: otherAccountId, name: 'Unrelated bed' })
        .returning();

    const historyIds = history.map((row) => row.id);
    t.after(async () => {
        await db.delete(events).where(inArray(events.id, historyIds));
        await db.delete(operations).where(eq(operations.raisedBedId, operated));
        await db
            .delete(raisedBedFields)
            .where(eq(raisedBedFields.raisedBedId, field));
        await db
            .delete(raisedBedSensors)
            .where(eq(raisedBedSensors.raisedBedId, sensor));
        await db
            .delete(raisedBeds)
            .where(inArray(raisedBeds.id, [...retained, unused, other.id]));
        await deleteAccountWithDependencies(
            otherAccountId,
            'missing-test-user',
        );
    });

    await deleteAccountWithDependencies(accountId, 'missing-test-user');
    assert.equal(
        (
            await db.query.events.findMany({
                where: inArray(events.id, historyIds),
            })
        ).length,
        historyIds.length,
    );
    const beds = await db.query.raisedBeds.findMany({
        where: inArray(raisedBeds.id, [...retained, unused]),
    });
    assert.deepEqual(new Set(beds.map((row) => row.id)), new Set(retained));
    for (const row of beds) {
        assert.equal(row.name, 'Gredica');
        assert.equal(row.status, 'abandoned');
        assert.equal(row.accountId, null);
        assert.equal(row.gardenId, null);
        assert.equal(row.blockId, null);
    }
    assert.equal(
        beds.find((row) => row.id === physical)?.physicalId,
        physicalId,
    );
    assert.deepEqual(
        await db.query.raisedBeds.findFirst({
            where: eq(raisedBeds.id, other.id),
        }),
        other,
    );
});
