import {
    and,
    count,
    countDistinct,
    eq,
    gte,
    isNull,
    lt,
    lte,
    or,
    sql,
} from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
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
    period: number | { from: Date; to: Date } = 7,
    range?: ActivityRange,
) {
    const now = range?.now ?? new Date();
    const { from, to } =
        typeof period === 'number'
            ? {
                  from: new Date(now.getTime() - period * 24 * 60 * 60 * 1000),
                  to: now,
              }
            : period;

    function totals(createdAt: AnyPgColumn) {
        return {
            count: count(),
            before: count(sql`case when ${lt(createdAt, from)} then 1 end`),
            created: count(
                sql`case when ${and(gte(createdAt, from), lte(createdAt, to))} then 1 end`,
            ),
        };
    }

    const [
        usersCount,
        accountsCount,
        farmsCount,
        gardensCount,
        blocksCount,
        eventsCount,
        raisedBedsCount,
        transactionsCount,
        deliveryRequestsCount,
        activeUsers,
    ] = await Promise.all([
        storage().select(totals(users.createdAt)).from(users),
        storage().select(totals(accounts.createdAt)).from(accounts),
        storage().select(totals(farms.createdAt)).from(farms),
        storage().select(totals(gardens.createdAt)).from(gardens),
        storage().select(totals(gardenBlocks.createdAt)).from(gardenBlocks),
        storage().select(totals(events.createdAt)).from(events),
        storage()
            .select(totals(raisedBeds.createdAt))
            .from(raisedBeds)
            .leftJoin(gardens, eq(raisedBeds.gardenId, gardens.id))
            .where(
                and(
                    eq(raisedBeds.isDeleted, false),
                    or(
                        isNull(raisedBeds.gardenId),
                        eq(gardens.isSandbox, false),
                    ),
                ),
            ),
        storage()
            .select(totals(transactions.createdAt))
            .from(transactions)
            .where(eq(transactions.isDeleted, false)),
        storage()
            .select(totals(deliveryRequests.createdAt))
            .from(deliveryRequests),
        getActiveUsers(now, range),
    ]);

    return {
        users: usersCount[0].count,
        usersBefore: usersCount[0].before,
        accounts: accountsCount[0].count,
        accountsBefore: accountsCount[0].before,
        farms: farmsCount[0].count,
        farmsBefore: farmsCount[0].before,
        gardens: gardensCount[0].count,
        gardensBefore: gardensCount[0].before,
        blocks: blocksCount[0].count,
        blocksBefore: blocksCount[0].before,
        events: eventsCount[0].count,
        eventsBefore: eventsCount[0].before,
        raisedBeds: raisedBedsCount[0].count,
        raisedBedsBefore: raisedBedsCount[0].before,
        transactions: transactionsCount[0].count,
        transactionsBefore: transactionsCount[0].before,
        deliveryRequests: deliveryRequestsCount[0].count,
        deliveryRequestsBefore: deliveryRequestsCount[0].before,
        created: {
            users: usersCount[0].created,
            accounts: accountsCount[0].created,
            farms: farmsCount[0].created,
            gardens: gardensCount[0].created,
            blocks: blocksCount[0].created,
            events: eventsCount[0].created,
            raisedBeds: raisedBedsCount[0].created,
            transactions: transactionsCount[0].created,
            deliveryRequests: deliveryRequestsCount[0].created,
        },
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
