import { and, count, countDistinct, eq, gte, lt, lte, sql } from 'drizzle-orm';
import { getTimeZoneDateKey } from '../helpers/timezoneUtils';
import {
    accounts,
    accountUsers,
    deliveryRequests,
    events,
    farms,
    gardenBlocks,
    gardens,
    raisedBeds,
    transactions,
    users,
} from '../schema';
import { storage } from '../storage';
import { knownEventTypes } from './events/knownEventTypes';

type ActivityRange = {
    dateKeys: string[];
    timeZone: string;
    now: Date;
};

async function getActiveUsers(now: Date, range?: ActivityRange) {
    const timeZone = range?.timeZone ?? 'UTC';
    const today = getTimeZoneDateKey(now, timeZone);
    const first = range?.dateKeys[0] ?? today;
    const last = range?.dateKeys.at(-1) ?? today;

    // Sample completed days just before the next local midnight. Convert that
    // boundary to UTC before subtracting fixed rolling windows, even across DST.
    // Always include the live snapshot for the card, even for historical ranges.
    const snapshots = sql`(
        select day, ((day + interval '1 day') at time zone ${timeZone}) at time zone 'UTC' as cutoff
        from generate_series(
            ${first}::timestamp,
            least(${last}::timestamp, ${today}::timestamp - interval '1 day'),
            interval '1 day'
        ) as days(day)
        union all
        select ${today}::timestamp, ${now.toISOString()}::timestamp
    ) as snapshots`;
    const points = await storage()
        .select({
            date: sql<string>`to_char(snapshots.day, 'YYYY-MM-DD')`,
            daily: sql<number>`count(distinct ${accountUsers.userId}) filter (where ${events.createdAt} >= snapshots.cutoff - interval '24 hours')::integer`,
            weekly: sql<number>`count(distinct ${accountUsers.userId}) filter (where ${events.createdAt} >= snapshots.cutoff - interval '7 days')::integer`,
            monthly: countDistinct(accountUsers.userId),
        })
        .from(snapshots)
        .leftJoin(
            events,
            and(
                eq(events.type, knownEventTypes.accounts.earnSunflowers),
                sql`${events.data}->>'reason' like 'daily:%'`,
                sql`${events.createdAt} >= snapshots.cutoff - interval '30 days'`,
                sql`${events.createdAt} < snapshots.cutoff`,
            ),
        )
        .leftJoin(accountUsers, eq(accountUsers.accountId, events.aggregateId))
        .groupBy(sql`snapshots.day`)
        .orderBy(sql`snapshots.day`);

    const { daily, weekly, monthly } = points[points.length - 1];
    return {
        daily,
        weekly,
        monthly,
        history: points.filter(({ date }) => date >= first && date <= last),
    };
}

export async function getAnalyticsTotals(
    days: number = 7,
    range?: ActivityRange,
) {
    const now = range?.now ?? new Date();
    const beforeDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    const [
        usersCount,
        usersBeforeCount,
        accountsCount,
        accountsBeforeCount,
        farmsCount,
        farmsBeforeCount,
        gardensCount,
        gardensBeforeCount,
        blocksCount,
        blocksBeforeCount,
        eventsCount,
        eventsBeforeCount,
        raisedBedsCount,
        raisedBedsBeforeCount,
        transactionsCount,
        transactionsBeforeCount,
        deliveryRequestsCount,
        deliveryRequestsBeforeCount,
        activeUsers,
    ] = await Promise.all([
        storage().select({ count: count() }).from(users),
        storage()
            .select({ count: count() })
            .from(users)
            .where(lt(users.createdAt, beforeDate)),
        storage().select({ count: count() }).from(accounts),
        storage()
            .select({ count: count() })
            .from(accounts)
            .where(lt(accounts.createdAt, beforeDate)),
        storage().select({ count: count() }).from(farms),
        storage()
            .select({ count: count() })
            .from(farms)
            .where(lt(farms.createdAt, beforeDate)),
        storage().select({ count: count() }).from(gardens),
        storage()
            .select({ count: count() })
            .from(gardens)
            .where(lt(gardens.createdAt, beforeDate)),
        storage().select({ count: count() }).from(gardenBlocks),
        storage()
            .select({ count: count() })
            .from(gardenBlocks)
            .where(lt(gardenBlocks.createdAt, beforeDate)),
        storage().select({ count: count() }).from(events),
        storage()
            .select({ count: count() })
            .from(events)
            .where(lt(events.createdAt, beforeDate)),
        storage().select({ count: count() }).from(raisedBeds),
        storage()
            .select({ count: count() })
            .from(raisedBeds)
            .where(lt(raisedBeds.createdAt, beforeDate)),
        storage().select({ count: count() }).from(transactions),
        storage()
            .select({ count: count() })
            .from(transactions)
            .where(lt(transactions.createdAt, beforeDate)),
        storage().select({ count: count() }).from(deliveryRequests),
        storage()
            .select({ count: count() })
            .from(deliveryRequests)
            .where(lt(deliveryRequests.createdAt, beforeDate)),
        getActiveUsers(now, range),
    ]);

    return {
        users: usersCount[0].count,
        usersBefore: usersBeforeCount[0].count,
        accounts: accountsCount[0].count,
        accountsBefore: accountsBeforeCount[0].count,
        farms: farmsCount[0].count,
        farmsBefore: farmsBeforeCount[0].count,
        gardens: gardensCount[0].count,
        gardensBefore: gardensBeforeCount[0].count,
        blocks: blocksCount[0].count,
        blocksBefore: blocksBeforeCount[0].count,
        events: eventsCount[0].count,
        eventsBefore: eventsBeforeCount[0].count,
        raisedBeds: raisedBedsCount[0].count,
        raisedBedsBefore: raisedBedsBeforeCount[0].count,
        transactions: transactionsCount[0].count,
        transactionsBefore: transactionsBeforeCount[0].count,
        deliveryRequests: deliveryRequestsCount[0].count,
        deliveryRequestsBefore: deliveryRequestsBeforeCount[0].count,
        activeUsers,
    };
}

export async function getUserRegistrationsByWeekday(
    from: Date,
    to: Date,
    timeZone?: string,
) {
    // EXTRACT(DOW) returns 0 for Sunday through 6 for Saturday, matching JS Date.getDay() indexing
    const weekdayExpression = timeZone
        ? sql<number>`EXTRACT(DOW FROM (${users.createdAt} AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone})::integer`
        : sql<number>`EXTRACT(DOW FROM ${users.createdAt})::integer`;
    const rows = await storage()
        .select({
            dayOfWeek: weekdayExpression,
            registrations: count(),
        })
        .from(users)
        .where(and(gte(users.createdAt, from), lte(users.createdAt, to)))
        .groupBy(sql`1`);

    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
    for (const row of rows) {
        weekdayCounts[row.dayOfWeek] = row.registrations;
    }

    return weekdayCounts;
}

/** Daily registration counts in the requested reporting timezone. */
export async function getUserRegistrationsDaily(
    from: Date,
    to: Date,
    timeZone: string,
) {
    return storage()
        .select({
            date: sql<string>`to_char((${users.createdAt} AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')`,
            count: count(),
        })
        .from(users)
        .where(and(gte(users.createdAt, from), lte(users.createdAt, to)))
        .groupBy(sql`1`)
        .orderBy(sql`1`);
}
