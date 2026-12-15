import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accounts,
    accountUsers,
    notificationEmailLog,
    notifications,
    notificationsDigest,
    storage,
    userNotificationSettings,
    users,
} from '@gredice/storage';
import { inArray } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('batches direct and shared digest notifications per eligible recipient', async (t) => {
    createTestDb();
    const now = new Date('2026-12-11T08:00:00Z');
    t.mock.timers.enable({ apis: ['Date'], now });
    const db = storage();
    const [first, second, optedOut, elsewhere, noAccount] = Array.from(
        { length: 5 },
        () => randomUUID(),
    );
    const userIds: string[] = [first, second, optedOut, elsewhere, noAccount];
    const shared = randomUUID();
    const other = randomUUID();
    await db.insert(users).values(
        userIds.map((id) => ({
            id,
            role: 'user',
            userName: `${id}@example.com`,
        })),
    );
    await db.insert(accounts).values([
        { id: shared, timeZone: 'UTC' },
        { id: other, timeZone: 'Asia/Tokyo' },
    ]);
    await db.insert(accountUsers).values([
        { userId: first, accountId: shared },
        { userId: first, accountId: shared },
        { userId: first, accountId: other },
        { userId: second, accountId: shared },
        { userId: optedOut, accountId: shared },
        { userId: elsewhere, accountId: other },
    ]);
    await db
        .insert(userNotificationSettings)
        .values({ userId: optedOut, dailyDigest: false });

    const common = {
        accountId: shared,
        header: 'Test',
        content: 'Test',
        timestamp: now,
    };
    const ids = {
        shared: randomUUID(),
        direct: randomUUID(),
        directNoAccount: randomUUID(),
        other: randomUUID(),
        read: randomUUID(),
        advent: randomUUID(),
        emailed: randomUUID(),
    };
    await db.insert(notifications).values([
        {
            ...common,
            id: ids.shared,
            imageUrl: '/shared',
            createdAt: new Date(now.getTime() - 3_000),
        },
        {
            ...common,
            id: ids.direct,
            userId: first,
            imageUrl: '/direct',
            createdAt: new Date(now.getTime() - 2_000),
        },
        { ...common, id: ids.directNoAccount, userId: noAccount },
        {
            ...common,
            id: ids.other,
            accountId: other,
            imageUrl: '/direct',
            createdAt: new Date(now.getTime() - 4_000),
        },
        { ...common, id: ids.read, readAt: now },
        { ...common, id: ids.advent, type: 'advent_reminder' },
        { ...common, id: ids.emailed, userId: first },
    ]);
    await db
        .insert(notificationEmailLog)
        .values({ notificationId: ids.emailed, userId: first });

    const atEight = (
        await notificationsDigest({ markSent: false, targetHour: 8 })
    ).filter(({ userId }) => userIds.includes(userId));
    assert.deepEqual(
        new Map(atEight.map((row) => [row.userId, row])),
        new Map([
            [
                first,
                {
                    userId: first,
                    email: `${first}@example.com`,
                    newNotificationsCount: 3,
                    notificationImageUrls: ['/direct', '/shared'],
                },
            ],
            [
                second,
                {
                    userId: second,
                    email: `${second}@example.com`,
                    newNotificationsCount: 1,
                    notificationImageUrls: ['/shared'],
                },
            ],
        ]),
    );
    assert.equal(
        (
            await db
                .select()
                .from(notificationEmailLog)
                .where(inArray(notificationEmailLog.userId, userIds))
        ).length,
        1,
    );

    const allHours = (await notificationsDigest({ markSent: false })).filter(
        ({ userId }) => userIds.includes(userId),
    );
    assert.deepEqual(
        new Set(allHours.map(({ userId }) => userId)),
        new Set([first, second, elsewhere, noAccount]),
    );
    await notificationsDigest({ targetHour: 8 });
    const repeated = (await notificationsDigest({ targetHour: 8 })).filter(
        ({ userId }) => userIds.includes(userId),
    );
    assert.deepEqual(repeated, []);
    const logs = await db
        .select()
        .from(notificationEmailLog)
        .where(inArray(notificationEmailLog.userId, userIds));
    assert.equal(logs.length, 5);
    assert.equal(
        logs.filter(
            ({ userId, notificationId }) =>
                userId === first && notificationId === ids.shared,
        ).length,
        1,
    );
});
