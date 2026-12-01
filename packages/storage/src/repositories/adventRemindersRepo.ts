import {
    and,
    asc,
    desc,
    eq,
    exists,
    inArray,
    lte,
    notExists,
    or,
    sql,
} from 'drizzle-orm';
import {
    type AdventReminderSettings,
    adventReminderCategory,
    adventReminderSettingsSchema,
} from '../adventReminderContract';
import {
    accountUsers,
    events,
    notifications,
    notificationUserChannelPreferences,
    users,
    webPushSubscriptions,
} from '../schema';
import { storage } from '../storage';
import {
    type AccountDeletionFenceTransaction,
    AccountDeletionInProgressError,
    AccountNotFoundError,
    accountDeletionStartedEventType,
    withAccountDeletionFenceTransaction,
} from './accountDeletionFenceRepo';
import { knownEventTypes } from './events';
import {
    createNotificationWithOutcome,
    deliverablePushSubscriptionWhere,
} from './notificationsRepo';

const preferences = notificationUserChannelPreferences;
const supportedChannels = ['in_app', 'push'] as const;
const defaultSettings = {
    enabled: false,
    channel: 'in_app',
    minuteOfDay: 18 * 60,
    timeZone: 'Europe/Zagreb',
} satisfies AdventReminderSettings;

type Database = ReturnType<typeof storage> | AccountDeletionFenceTransaction;

type ReminderTarget = {
    accountId: string;
    campaignId: string;
    userId: string;
};

export type AdventReminderWindow = {
    campaignId: string;
    day: number;
    opensAt: Date;
    closesAt: Date;
};

function scopePreference(accountId: string, campaignId: string) {
    return and(
        eq(preferences.accountId, accountId),
        eq(preferences.scope, 'account'),
        eq(preferences.category, adventReminderCategory(campaignId)),
        inArray(preferences.channel, supportedChannels),
    );
}

export async function getAdventReminderSettings(
    accountId: string,
    campaignId: string,
) {
    const preference =
        await storage().query.notificationUserChannelPreferences.findFirst({
            where: scopePreference(accountId, campaignId),
            orderBy: [
                desc(preferences.enabled),
                desc(preferences.updatedAt),
                desc(preferences.id),
            ],
        });
    const settings = adventReminderSettingsSchema.safeParse(
        preference && {
            enabled: preference.enabled,
            channel: preference.channel,
            minuteOfDay: preference.deliveryWindowStartMinute,
            timeZone: preference.timezone,
        },
    );
    return settings.success ? settings.data : defaultSettings;
}

export async function hasAdventReminderPushDevice(
    { accountId, userId }: Omit<ReminderTarget, 'campaignId'>,
    db: Database = storage(),
) {
    const subscription = await db.query.webPushSubscriptions.findFirst({
        columns: { id: true },
        where: deliverablePushSubscriptionWhere({ accountId, userId }),
    });
    return Boolean(subscription);
}

export async function saveAdventReminderSettings(
    { accountId, campaignId, userId }: ReminderTarget,
    input: AdventReminderSettings,
    now = new Date(),
) {
    const settings = adventReminderSettingsSchema.parse(input);
    // Use the canonical value understood by the application and Postgres.
    const timeZone = new Intl.DateTimeFormat('hr-HR', {
        timeZone: settings.timeZone,
    }).resolvedOptions().timeZone;
    return withAccountDeletionFenceTransaction(accountId, async (db) => {
        const [membership] = await db
            .select({ id: accountUsers.id })
            .from(accountUsers)
            .innerJoin(users, eq(users.id, accountUsers.userId))
            .where(
                and(
                    eq(accountUsers.accountId, accountId),
                    eq(accountUsers.userId, userId),
                    eq(users.isTemporary, false),
                ),
            )
            .limit(1);
        if (!membership) throw new AccountNotFoundError(accountId);

        const [zone] = await db
            .select({ name: sql<string>`name` })
            .from(sql`pg_timezone_names`)
            .where(sql`name = ${timeZone}`)
            .limit(1);
        if (!zone)
            return {
                ok: false,
                code: 'ADVENT_REMINDER_TIMEZONE_UNAVAILABLE',
            } as const;
        if (
            settings.enabled &&
            settings.channel === 'push' &&
            !(await hasAdventReminderPushDevice({ accountId, userId }, db))
        ) {
            return {
                ok: false,
                code: 'ADVENT_REMINDER_PUSH_UNAVAILABLE',
            } as const;
        }

        if (settings.enabled) {
            const unchanged =
                await db.query.notificationUserChannelPreferences.findFirst({
                    columns: { id: true },
                    where: and(
                        scopePreference(accountId, campaignId),
                        eq(preferences.enabled, true),
                        eq(preferences.userId, userId),
                        eq(preferences.channel, settings.channel),
                        eq(
                            preferences.deliveryWindowStartMinute,
                            settings.minuteOfDay,
                        ),
                        eq(preferences.timezone, timeZone),
                    ),
                });
            if (unchanged)
                return {
                    ok: true,
                    settings: { ...settings, timeZone },
                } as const;
        }

        await db
            .update(preferences)
            .set({ enabled: false, updatedAt: sql`${preferences.updatedAt}` })
            .where(
                and(
                    scopePreference(accountId, campaignId),
                    eq(preferences.enabled, true),
                ),
            );
        const values = {
            enabled: settings.enabled,
            deliveryWindowStartMinute: settings.minuteOfDay,
            timezone: timeZone,
            updatedAt: now,
        };
        await db
            .insert(preferences)
            .values({
                ...values,
                accountId,
                userId,
                channel: settings.channel,
                category: adventReminderCategory(campaignId),
                scope: 'account',
            })
            .onConflictDoUpdate({
                target: [
                    preferences.userId,
                    preferences.accountId,
                    preferences.category,
                    preferences.channel,
                ],
                targetWhere: sql`${preferences.scope} = 'account'`,
                set: values,
            });
        return { ok: true, settings: { ...settings, timeZone } } as const;
    });
}

function openedDay(
    db: Database,
    accountId: typeof preferences.accountId | string,
    { campaignId, day }: AdventReminderWindow,
) {
    return db
        .select({ id: events.id })
        .from(events)
        .where(
            and(
                eq(events.aggregateId, accountId),
                eq(
                    events.type,
                    knownEventTypes.occasions.adventCampaignDayOpened,
                ),
                sql`${events.data}->>'campaignId' = ${campaignId}`,
                sql`${events.data}->>'day' = ${String(day)}`,
            ),
        );
}

function queuedReminder(db: Database, window: AdventReminderWindow) {
    return db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
            and(
                eq(
                    notifications.category,
                    adventReminderCategory(window.campaignId),
                ),
                eq(notifications.accountId, preferences.accountId),
                sql`${notifications.metadata}->>'adventDay' = ${String(window.day)}`,
            ),
        );
}

async function findDueReminders(
    db: Database,
    window: AdventReminderWindow,
    now: Date,
    { accountId, limit }: { accountId?: string; limit: number },
) {
    if (now < window.opensAt || now >= window.closesAt) return [];

    const opensAt = sql`${window.opensAt.toISOString()}::timestamptz`;
    // First occurrence of the chosen local time within the Zagreb door's 24-hour window.
    const localFirst = sql`date_trunc('day', timezone(${preferences.timezone}, ${opensAt})) + make_interval(mins => ${preferences.deliveryWindowStartMinute})`;
    const first = sql`timezone(${preferences.timezone}, ${localFirst})`;
    const due = sql`case when ${first} >= ${opensAt} then ${first} else timezone(${preferences.timezone}, ${localFirst} + interval '1 day') end`;
    return db
        .select({
            accountId: preferences.accountId,
            userId: preferences.userId,
            channel: preferences.channel,
        })
        .from(preferences)
        .innerJoin(users, eq(users.id, preferences.userId))
        .where(
            and(
                eq(preferences.scope, 'account'),
                eq(
                    preferences.category,
                    adventReminderCategory(window.campaignId),
                ),
                eq(preferences.enabled, true),
                inArray(preferences.channel, supportedChannels),
                eq(users.isTemporary, false),
                accountId ? eq(preferences.accountId, accountId) : undefined,
                sql`exists (select 1 from ${accountUsers} where ${accountUsers.accountId} = ${preferences.accountId} and ${accountUsers.userId} = ${preferences.userId})`,
                sql`exists (select 1 from pg_timezone_names where name = ${preferences.timezone})`,
                sql`${due} <= ${now.toISOString()}::timestamptz`,
                sql`${due} >= timezone('UTC', ${preferences.updatedAt})`,
                notExists(openedDay(db, preferences.accountId, window)),
                notExists(queuedReminder(db, window)),
                or(
                    eq(preferences.channel, 'in_app'),
                    exists(
                        db
                            .select({ id: webPushSubscriptions.id })
                            .from(webPushSubscriptions)
                            .where(
                                and(
                                    deliverablePushSubscriptionWhere(),
                                    eq(
                                        webPushSubscriptions.accountId,
                                        preferences.accountId,
                                    ),
                                    eq(
                                        webPushSubscriptions.userId,
                                        preferences.userId,
                                    ),
                                ),
                            ),
                    ),
                ),
                notExists(
                    db
                        .select({ id: events.id })
                        .from(events)
                        .where(
                            and(
                                eq(events.aggregateId, preferences.accountId),
                                eq(
                                    events.type,
                                    accountDeletionStartedEventType,
                                ),
                            ),
                        ),
                ),
            ),
        )
        .orderBy(asc(preferences.accountId))
        .limit(limit);
}

export async function getDueAdventReminderAccounts(
    window: AdventReminderWindow,
    now: Date,
    limit: number,
) {
    const due = await findDueReminders(storage(), window, now, { limit });
    return due.flatMap(({ accountId }) => (accountId ? [accountId] : []));
}

export async function enqueueAdventReminder({
    accountId,
    window,
    linkUrl,
    clock = () => new Date(),
}: {
    accountId: string;
    window: AdventReminderWindow;
    linkUrl: string;
    clock?: () => Date;
}) {
    try {
        return await withAccountDeletionFenceTransaction(
            accountId,
            async (db) => {
                const now = clock();
                // Revalidate after taking the same account lock as an Advent opening or preference update.
                const [due] = await findDueReminders(db, window, now, {
                    accountId,
                    limit: 1,
                });
                if (
                    !due ||
                    (due.channel !== 'push' && due.channel !== 'in_app')
                )
                    return false;
                const result = await createNotificationWithOutcome(
                    {
                        accountId,
                        userId: due.userId,
                        category: adventReminderCategory(window.campaignId),
                        type: 'advent_reminder',
                        campaignId: window.campaignId,
                        primaryChannel: due.channel,
                        header: 'Adventski kalendar',
                        content:
                            'Današnje vratašce još te čeka u Zimskom vrtu.',
                        linkUrl,
                        safeLinkUrl: linkUrl,
                        timestamp: now,
                        ttlSeconds: Math.max(
                            1,
                            Math.floor(
                                (window.closesAt.getTime() - now.getTime()) /
                                    1000,
                            ),
                        ),
                        metadata: { adventDay: window.day },
                    },
                    {
                        db,
                        now,
                        idempotencyKey: `advent-reminder:${window.campaignId}:${accountId}:${window.day}`,
                    },
                );
                return result.outcome === 'created';
            },
        );
    } catch (error) {
        if (
            error instanceof AccountDeletionInProgressError ||
            error instanceof AccountNotFoundError
        )
            return false;
        throw error;
    }
}

export async function isAdventReminderPushStillDue(
    {
        accountId,
        userId,
        window,
        queuedAt,
    }: {
        accountId: string;
        userId: string;
        window: AdventReminderWindow;
        queuedAt: Date;
    },
    db: Database = storage(),
) {
    // A changed recipient, channel or opt-out stops a pending push before delivery.
    const [row] = await db
        .select({ id: preferences.id })
        .from(preferences)
        .where(
            and(
                scopePreference(accountId, window.campaignId),
                eq(preferences.userId, userId),
                eq(preferences.channel, 'push'),
                eq(preferences.enabled, true),
                lte(preferences.updatedAt, queuedAt),
                notExists(openedDay(db, accountId, window)),
            ),
        )
        .limit(1);
    return Boolean(row);
}
