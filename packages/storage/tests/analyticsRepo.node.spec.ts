import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accounts,
    accountUsers,
    createAccount as createAccountDirect,
    events,
    getAnalyticsTotals,
    getUserRegistrationsByWeekday,
    getUserRegistrationsDaily,
    knownEventTypes,
    storage,
    users,
} from '@gredice/storage';
import { createTestGarden, ensureFarmId } from './helpers/testHelpers';
import { createTestDb } from './testDb';

// If helpers/testHelpers does not export createTestGarden/ensureFarmId, fallback to direct import
// (for monorepo, this is safe)

test('getAnalyticsTotals returns correct counts for empty db', async () => {
    createTestDb();
    const totals = await getAnalyticsTotals();
    assert.strictEqual(typeof totals.users, 'number');
    assert.strictEqual(typeof totals.accounts, 'number');
    assert.strictEqual(typeof totals.farms, 'number');
    assert.strictEqual(typeof totals.gardens, 'number');
    assert.strictEqual(typeof totals.blocks, 'number');
    assert.strictEqual(typeof totals.events, 'number');
    assert.strictEqual(typeof totals.raisedBeds, 'number');
    assert.strictEqual(typeof totals.transactions, 'number');
    assert.ok(totals.activeUsers);
    assert.strictEqual(typeof totals.activeUsers.daily, 'number');
    assert.strictEqual(typeof totals.activeUsers.weekly, 'number');
    assert.strictEqual(typeof totals.activeUsers.monthly, 'number');
});

test('getAnalyticsTotals increases after creating entities', async () => {
    createTestDb();
    // Create account, farm, garden
    const accountId = await createAccountDirect();
    const farmId = await ensureFarmId();
    await createTestGarden({ accountId, farmId });
    // Now check totals
    const totals = await getAnalyticsTotals();
    assert.ok(totals.accounts >= 1);
    assert.ok(totals.farms >= 1);
    assert.ok(totals.gardens >= 1);
});

test('getUserRegistrationsByWeekday returns array of 7 zeros for empty range', async () => {
    createTestDb();
    const from = new Date('2000-01-01');
    const to = new Date('2000-01-01');
    const counts = await getUserRegistrationsByWeekday(from, to);
    assert.strictEqual(counts.length, 7);
    assert.ok(counts.every((c) => c === 0));
});

test('getUserRegistrationsByWeekday counts registrations per weekday', async () => {
    createTestDb();
    const db = storage();

    // Insert users on known dates: 2024-01-01 is Monday (index 1) and 2024-01-07 is Sunday (index 0)
    const mondayId = randomUUID();
    const sundayId = randomUUID();
    await db.insert(users).values([
        {
            id: mondayId,
            userName: `weekday-monday-${mondayId}@test.com`,
            displayName: 'Monday User',
            role: 'user',
            createdAt: new Date('2024-01-01T12:00:00Z'),
            updatedAt: new Date('2024-01-01T12:00:00Z'),
        },
        {
            id: sundayId,
            userName: `weekday-sunday-${sundayId}@test.com`,
            displayName: 'Sunday User',
            role: 'user',
            createdAt: new Date('2024-01-07T12:00:00Z'),
            updatedAt: new Date('2024-01-07T12:00:00Z'),
        },
    ]);

    const from = new Date('2024-01-01T00:00:00Z');
    const to = new Date('2024-01-07T23:59:59Z');
    const counts = await getUserRegistrationsByWeekday(from, to);

    assert.strictEqual(counts.length, 7);
    assert.ok(counts[0] >= 1, 'Expected at least 1 registration on Sunday');
    assert.ok(counts[1] >= 1, 'Expected at least 1 registration on Monday');
});

test('getUserRegistrationsByWeekday uses the requested timezone', async () => {
    createTestDb();
    const db = storage();
    const userId = randomUUID();

    await db.insert(users).values({
        id: userId,
        userName: `weekday-zagreb-${userId}@test.com`,
        displayName: 'Zagreb Monday User',
        role: 'user',
        createdAt: new Date('2024-01-07T23:30:00.000Z'),
        updatedAt: new Date('2024-01-07T23:30:00.000Z'),
    });

    const counts = await getUserRegistrationsByWeekday(
        new Date('2024-01-07T23:00:00.000Z'),
        new Date('2024-01-08T22:59:59.999Z'),
        'Europe/Zagreb',
    );

    assert.equal(counts[0], 0);
    assert.equal(counts[1], 1);
});

test('daily registrations preserve repeated weekdays and Zagreb midnight boundaries', async () => {
    createTestDb();
    const dates = ['2038-10-24T22:30:00.000Z', '2038-10-31T23:30:00.000Z'];
    for (const date of dates) {
        const id = randomUUID();
        await storage()
            .insert(users)
            .values({
                id,
                userName: `daily-${id}@test.com`,
                role: 'user',
                createdAt: new Date(date),
                updatedAt: new Date(date),
            });
    }
    const rows = await getUserRegistrationsDaily(
        new Date('2038-10-24T22:00:00Z'),
        new Date('2038-11-01T22:59:59.999Z'),
        'Europe/Zagreb',
    );
    assert.deepEqual(rows, [
        { date: '2038-10-25', count: 1 },
        { date: '2038-11-01', count: 1 },
    ]);
    assert.deepEqual(
        await getUserRegistrationsDaily(
            new Date('2000-01-01'),
            new Date('2000-01-01'),
            'Europe/Zagreb',
        ),
        [],
    );
});

test('dashboard counts creations only between the selected calendar boundaries', async () => {
    createTestDb();
    const from = new Date('2024-03-30T23:00:00Z');
    const to = new Date('2024-03-31T21:59:59.999Z');
    const baseline = await getAnalyticsTotals({ from, to });
    for (const createdAt of [
        new Date(from.getTime() - 1),
        from,
        to,
        new Date(to.getTime() + 1),
    ]) {
        const id = randomUUID();
        await storage()
            .insert(users)
            .values({
                id,
                userName: `dashboard-${id}@test.com`,
                displayName: 'Dashboard test',
                role: 'user',
                createdAt,
                updatedAt: createdAt,
            });
    }
    const result = await getAnalyticsTotals({ from, to });
    assert.equal(result.users, baseline.users + 4);
    assert.equal(result.usersBefore, baseline.usersBefore + 1);
    assert.equal(result.created.users, baseline.created.users + 2);
});

test('active users count distinct members in rolling windows through Zagreb midnight and DST', async () => {
    const db = createTestDb();
    const [shared, repeat, month, week, recent] = Array.from(
        { length: 5 },
        () => randomUUID(),
    );
    const members = Array.from({ length: 5 }, () => randomUUID());
    await db
        .insert(accounts)
        .values([shared, repeat, month, week, recent].map((id) => ({ id })));
    await db.insert(users).values(
        members.map((id) => ({
            id,
            userName: `active-${id}@test.com`,
            role: 'user',
        })),
    );
    await db.insert(accountUsers).values([
        { accountId: shared, userId: members[0] },
        { accountId: shared, userId: members[1] },
        { accountId: repeat, userId: members[0] },
        { accountId: month, userId: members[2] },
        { accountId: week, userId: members[3] },
        { accountId: recent, userId: members[4] },
    ]);
    function reward(aggregateId: string, date: string, reason = 'daily:1') {
        return {
            aggregateId,
            createdAt: new Date(date),
            type: knownEventTypes.accounts.earnSunflowers,
            version: 1,
            data: { reason },
        };
    }
    await db.insert(events).values([
        // The first point needs the full lookback before the displayed range.
        reward(month, '2038-10-01T22:00:00Z'),
        reward(week, '2038-10-23T22:00:00Z'),
        reward(shared, '2038-10-30T20:00:00Z'),
        reward(repeat, '2038-10-30T21:00:00Z'),
        // On the 25-hour day this falls outside the final 24 hours.
        reward(shared, '2038-10-30T22:30:00Z'),
        reward(month, '2038-10-31T12:00:00Z', 'registration'),
        reward(recent, '2038-10-31T23:00:00Z'),
        reward(recent, '2038-11-01T08:00:00Z'),
        reward(month, '2038-11-01T14:00:00Z'),
    ]);

    const range = {
        dateKeys: ['2038-10-30', '2038-10-31', '2038-11-01', '2038-11-02'],
        timeZone: 'Europe/Zagreb',
        now: new Date('2038-11-01T12:00:00Z'),
    };
    const { activeUsers } = await getAnalyticsTotals(4, range);
    assert.deepEqual(activeUsers, {
        daily: 1,
        weekly: 3,
        monthly: 4,
        history: [
            { date: '2038-10-30', daily: 2, weekly: 3, monthly: 4 },
            { date: '2038-10-31', daily: 0, weekly: 2, monthly: 3 },
            { date: '2038-11-01', daily: 1, weekly: 3, monthly: 4 },
        ],
    });

    const historical = await getAnalyticsTotals(1, {
        ...range,
        dateKeys: ['2038-09-01'],
    });
    assert.deepEqual(historical.activeUsers, {
        ...activeUsers,
        history: [{ date: '2038-09-01', daily: 0, weekly: 0, monthly: 0 }],
    });
});
