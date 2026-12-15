import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    applyFarmSnow,
    assignUserToFarm,
    createFarm,
    deleteSetting,
    farms,
    getFarm,
    getFarmsForUser,
    SettingsKeys,
    storage,
    users,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { createTestDb } from './testDb';

async function createFarmer() {
    const userId = randomUUID();
    await storage()
        .insert(users)
        .values({
            id: userId,
            userName: `farm-dashboard-${userId}@example.com`,
            displayName: 'Farm Dashboard User',
            role: 'farmer',
        });

    return userId;
}

async function createTestFarm(name: string) {
    return createFarm({
        name,
        latitude: 0,
        longitude: 0,
    });
}

test('getFarmsForUser returns only assigned active farms', async () => {
    createTestDb();

    const userId = await createFarmer();
    const otherUserId = await createFarmer();
    const assignedFarmId = await createTestFarm('Assigned farm');
    const otherUsersFarmId = await createTestFarm("Other user's farm");
    const deletedFarmId = await createTestFarm('Deleted assigned farm');

    await Promise.all([
        assignUserToFarm(assignedFarmId, userId),
        assignUserToFarm(otherUsersFarmId, otherUserId),
        assignUserToFarm(deletedFarmId, userId),
    ]);
    await storage()
        .update(farms)
        .set({ isDeleted: true })
        .where(eq(farms.id, deletedFarmId));

    const visibleFarms = await getFarmsForUser(userId);

    assert.deepEqual(
        visibleFarms.map((farm) => farm.id),
        [assignedFarmId],
    );
});

test('snow is applied once per changed hour and a stale farm rolls back the claim', async (t) => {
    createTestDb();
    t.after(() => deleteSetting(SettingsKeys.FarmSnowHour));
    const farmId = await createFarm({
        name: 'Snow',
        latitude: 45,
        longitude: 16,
    });
    const now = new Date('2026-12-15T16:00Z');
    const changes = [{ farmId, previousSnow: 0, newSnow: 0.7 }];
    assert.deepEqual(await applyFarmSnow(now, []), []);
    await assert.rejects(
        applyFarmSnow(now, [
            ...changes,
            { farmId, previousSnow: 0, newSnow: 1 },
        ]),
        /snow changed/,
    );
    assert.equal((await getFarm(farmId))?.snowAccumulation, 0);
    assert.deepEqual(await applyFarmSnow(now, changes), [
        { farmId, newSnow: 0.7 },
    ]);
    const melt = [{ farmId, previousSnow: 0.7, newSnow: 0.5 }];
    assert.deepEqual(await applyFarmSnow(now, melt), []);
    assert.deepEqual(await applyFarmSnow(new Date('2026-12-15T17:00Z'), melt), [
        { farmId, newSnow: 0.5 },
    ]);
    assert.equal((await getFarm(farmId))?.snowAccumulation, 0.5);
});
