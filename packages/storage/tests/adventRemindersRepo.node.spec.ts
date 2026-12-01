import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { and, eq } from 'drizzle-orm';
import {
    type AdventReminderSettings,
    type AdventReminderWindow,
    createEvent,
    enqueueAdventReminder,
    getAdventReminderSettings,
    getDueAdventReminderAccounts,
    isAdventReminderPushStillDue,
    knownEvents,
    revalidateQueuedWebPushDeliveryAttempt,
    saveAdventReminderSettings,
} from '../src';
import {
    accounts,
    accountUsers,
    notificationDeliveryAttempts,
    notifications,
    users,
    webPushSubscriptions,
} from '../src/schema';
import { createTestDb } from './testDb';

async function createFixture() {
    const db = createTestDb();
    const accountId = randomUUID();
    const userId = randomUUID();
    const otherMemberId = randomUUID();
    const campaignId = `calendar-${randomUUID()}`;
    await db.insert(accounts).values({ id: accountId });
    await db.insert(users).values(
        [userId, otherMemberId].map((id) => ({
            id,
            role: 'user',
            userName: `${id}@example.test`,
        })),
    );
    await db.insert(accountUsers).values(
        [userId, otherMemberId].map((memberId) => ({
            accountId,
            userId: memberId,
        })),
    );
    return { accountId, campaignId, userId, otherMemberId, db };
}

const windowFor = (campaignId: string): AdventReminderWindow => ({
    campaignId,
    day: 1,
    opensAt: new Date('2026-11-30T23:00:00Z'),
    closesAt: new Date('2026-12-01T23:00:00Z'),
});
const chosenSettings = {
    enabled: true,
    channel: 'in_app',
    minuteOfDay: 8 * 60,
    timeZone: 'America/New_York',
} satisfies AdventReminderSettings;
const optedInAt = new Date('2026-11-30T19:00:00Z');
const localDueAt = new Date('2026-12-01T13:00:00Z');
const linkUrl = '/pregled-vrta?advent=open';

async function openDoor({
    accountId,
    campaignId,
    day,
}: {
    accountId: string;
    campaignId: string;
    day: number;
}) {
    await createEvent(
        knownEvents.occasions.adventCampaignDayOpenedV1(accountId, {
            campaignId,
            day,
            openedAt: localDueAt.toISOString(),
            rewards: [{ kind: 'sunflowers', amount: 1 }],
        }),
    );
}

test('reminders start with an opt-in and honor the selected local time and Zagreb day', async () => {
    const target = await createFixture();
    const window = windowFor(target.campaignId);
    assert.equal(
        (await getAdventReminderSettings(target.accountId, target.campaignId))
            .enabled,
        false,
    );
    assert.deepEqual(
        await getDueAdventReminderAccounts(window, localDueAt, 20),
        [],
    );
    assert.deepEqual(
        await saveAdventReminderSettings(target, chosenSettings, optedInAt),
        { ok: true, settings: chosenSettings },
    );
    assert.deepEqual(
        await getDueAdventReminderAccounts(
            window,
            new Date('2026-12-01T12:59:59Z'),
            20,
        ),
        [],
    );
    assert.deepEqual(
        await getDueAdventReminderAccounts(window, localDueAt, 20),
        [target.accountId],
    );
    assert.deepEqual(
        await getDueAdventReminderAccounts(window, window.closesAt, 20),
        [],
    );
    assert.deepEqual(
        await getDueAdventReminderAccounts(
            windowFor(`${target.campaignId}-other`),
            localDueAt,
            20,
        ),
        [],
    );

    const results = await Promise.all(
        [0, 1, 2].map(() =>
            enqueueAdventReminder({
                accountId: target.accountId,
                window,
                linkUrl,
                clock: () => localDueAt,
            }),
        ),
    );
    assert.equal(results.filter(Boolean).length, 1);
    assert.deepEqual(
        await getDueAdventReminderAccounts(window, localDueAt, 20),
        [],
    );
    const [notification] = await target.db
        .select()
        .from(notifications)
        .where(eq(notifications.accountId, target.accountId));
    assert.equal(notification?.linkUrl, linkUrl);
    assert.equal(notification?.userId, target.userId);
    assert.ok(notification);
    const attempts = await target.db
        .select()
        .from(notificationDeliveryAttempts)
        .where(
            eq(notificationDeliveryAttempts.notificationId, notification.id),
        );
    assert.deepEqual(
        attempts.map(({ channel }) => channel),
        ['in_app'],
    );
});

test('opening, a late opt-in, or a shared-account opt-out prevents queued reminders', async () => {
    const target = await createFixture();
    const window = windowFor(target.campaignId);
    await saveAdventReminderSettings(target, chosenSettings, optedInAt);
    await saveAdventReminderSettings(
        { ...target, userId: target.otherMemberId },
        { ...chosenSettings, enabled: false },
        new Date('2026-12-01T12:00:00Z'),
    );
    assert.deepEqual(
        await getDueAdventReminderAccounts(window, localDueAt, 20),
        [],
    );
    await saveAdventReminderSettings(
        target,
        chosenSettings,
        new Date('2026-12-01T13:01:00Z'),
    );
    assert.deepEqual(
        await getDueAdventReminderAccounts(
            window,
            new Date('2026-12-01T13:02:00Z'),
            20,
        ),
        [],
    );
    await saveAdventReminderSettings(target, chosenSettings, optedInAt);
    await openDoor({ ...target, day: 1 });
    assert.deepEqual(
        await getDueAdventReminderAccounts(window, localDueAt, 20),
        [],
    );
    assert.equal(
        await enqueueAdventReminder({
            accountId: target.accountId,
            window,
            linkUrl,
            clock: () => localDueAt,
        }),
        false,
    );
});

test('browser push requires a device, queues only the selected channel and drops a stale attempt', async () => {
    const target = await createFixture();
    const settings = {
        ...chosenSettings,
        channel: 'push',
    } satisfies AdventReminderSettings;
    const window = windowFor(target.campaignId);
    assert.deepEqual(
        await saveAdventReminderSettings(target, settings, optedInAt),
        { ok: false, code: 'ADVENT_REMINDER_PUSH_UNAVAILABLE' },
    );
    const subscriptionId = randomUUID();
    await target.db.insert(webPushSubscriptions).values({
        id: subscriptionId,
        accountId: target.accountId,
        userId: target.userId,
        endpoint: `https://push.example.test/${target.userId}`,
        p256dh: 'mock-key',
        auth: 'mock-auth',
        permissionState: 'granted',
    });
    assert.equal(
        (await saveAdventReminderSettings(target, settings, optedInAt)).ok,
        true,
    );
    assert.equal(
        await enqueueAdventReminder({
            accountId: target.accountId,
            window,
            linkUrl,
            clock: () => localDueAt,
        }),
        true,
    );
    const attempts = await target.db
        .select()
        .from(notificationDeliveryAttempts)
        .where(eq(notificationDeliveryAttempts.accountId, target.accountId));
    assert.deepEqual(
        attempts.map(({ channel }) => channel),
        ['push', 'push'],
    );
    const attempt = attempts.find(
        ({ provider }) => provider === 'web_push_queue',
    );
    assert.ok(attempt);
    assert.equal(
        await isAdventReminderPushStillDue({
            ...target,
            window,
            queuedAt: localDueAt,
        }),
        true,
    );
    const sameSettingsSavedLater = await saveAdventReminderSettings(
        target,
        { ...settings, timeZone: 'US/Eastern' },
        new Date('2026-12-01T13:02:00Z'),
    );
    assert.deepEqual(sameSettingsSavedLater, { ok: true, settings });
    assert.equal(
        await isAdventReminderPushStillDue({
            ...target,
            window,
            queuedAt: localDueAt,
        }),
        true,
    );
    await target.db
        .update(webPushSubscriptions)
        .set({ enabled: false })
        .where(eq(webPushSubscriptions.id, subscriptionId));
    assert.deepEqual(
        await saveAdventReminderSettings(
            target,
            settings,
            new Date('2026-12-01T13:03:00Z'),
        ),
        { ok: false, code: 'ADVENT_REMINDER_PUSH_UNAVAILABLE' },
    );
    await target.db
        .update(webPushSubscriptions)
        .set({ enabled: true })
        .where(eq(webPushSubscriptions.id, subscriptionId));
    await openDoor({ ...target, day: 1 });
    assert.equal(
        await isAdventReminderPushStillDue({
            ...target,
            window,
            queuedAt: localDueAt,
        }),
        false,
    );
    const result = await revalidateQueuedWebPushDeliveryAttempt({
        attemptId: attempt.id,
        now: localDueAt,
        isAdventReminderEligible: (_notification, _time, db) =>
            isAdventReminderPushStillDue(
                { ...target, window, queuedAt: localDueAt },
                db,
            ),
    });
    assert.deepEqual(result, {
        reason: 'advent_reminder_no_longer_due',
        status: 'dropped',
    });
    const [updated] = await target.db
        .select()
        .from(notificationDeliveryAttempts)
        .where(
            and(
                eq(notificationDeliveryAttempts.id, attempt.id),
                eq(notificationDeliveryAttempts.status, 'dropped'),
            ),
        );
    assert.ok(updated);
});
