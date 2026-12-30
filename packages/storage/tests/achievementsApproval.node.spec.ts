import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    approveAchievement,
    denyAchievement,
    ensureAccountAchievement,
    getAccountAchievements,
    getSunflowersHistory,
    storage,
} from '@gredice/storage';
import { users } from '../src/schema';
import { createTestAccount } from './helpers/testHelpers';
import { createTestDb } from './testDb';

test('a rejected achievement can still be approved and pays its reward once', async () => {
    createTestDb();
    const accountId = await createTestAccount();
    const adminId = randomUUID();
    await storage()
        .insert(users)
        .values({ id: adminId, userName: adminId, role: 'admin' });
    const { achievement } = await ensureAccountAchievement(
        accountId,
        'planting_1',
        { status: 'pending', rewardSunflowersOverride: 250 },
    );
    const rewards = async () =>
        (await getSunflowersHistory(accountId))
            .filter((event) => event.reason === 'achievement:planting_1')
            .map((event) => event.amount);
    const saved = async () =>
        (await getAccountAchievements(accountId)).find(
            ({ id }) => id === achievement.id,
        );

    await denyAchievement(achievement.id, adminId);
    assert.equal((await saved())?.status, 'denied');
    assert.deepEqual(await rewards(), []);

    await approveAchievement(achievement.id, adminId);
    const approved = await saved();
    assert.equal(approved?.status, 'approved');
    assert.equal(approved?.approvedByUserId, adminId);
    assert.equal(approved?.deniedAt, null);
    assert.equal(approved?.deniedByUserId, null);
    assert.deepEqual(await rewards(), [250]);

    // Approving again, also after another rejection, never pays twice.
    await approveAchievement(achievement.id, adminId);
    await denyAchievement(achievement.id, adminId);
    await approveAchievement(achievement.id, adminId);
    assert.deepEqual(await rewards(), [250]);
});
