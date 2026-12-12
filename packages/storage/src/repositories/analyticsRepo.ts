import { and, count, eq, gte, isNull, lt, lte, or, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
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

type ActiveUserRow = {
    userId: string;
    activityDate: Date | string;
};

type ActiveUsersMetrics = {
    daily: number;
    weekly: number;
    monthly: number;
};

function calculateActiveUsersMetrics(
    rows: ActiveUserRow[],
    now: Date,
    lastMonthThreshold: Date,
): ActiveUsersMetrics {
    const lastDayThreshold = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const lastWeekThreshold = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthlyThreshold = new Date(lastMonthThreshold);

    const dailyActiveUsers = new Set<string>();
    const weeklyActiveUsers = new Set<string>();
    const monthlyActiveUsers = new Set<string>();

    for (const row of rows) {
        const activityDate = new Date(row.activityDate);

        if (activityDate >= lastDayThreshold) {
            dailyActiveUsers.add(row.userId);
        }
        if (activityDate >= lastWeekThreshold) {
            weeklyActiveUsers.add(row.userId);
        }
        if (activityDate >= monthlyThreshold) {
            monthlyActiveUsers.add(row.userId);
        }
    }

    return {
        daily: dailyActiveUsers.size,
        weekly: weeklyActiveUsers.size,
        monthly: monthlyActiveUsers.size,
    };
}

export async function getAnalyticsTotals(
    period: number | { from: Date; to: Date } = 7,
) {
    const now = new Date();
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
    const lastMonthThreshold = new Date(
        now.getTime() - 30 * 24 * 60 * 60 * 1000,
    );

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
        activeUsersRows,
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
        storage()
            .select({
                userId: accountUsers.userId,
                activityDate: sql<Date>`max(${events.createdAt})`,
            })
            .from(accountUsers)
            .innerJoin(events, eq(events.aggregateId, accountUsers.accountId))
            .where(
                and(
                    eq(events.type, knownEventTypes.accounts.earnSunflowers),
                    gte(events.createdAt, lastMonthThreshold),
                    sql`${events.data}->>'reason' like 'daily:%'`,
                ),
            )
            .groupBy(accountUsers.userId),
    ]);

    const activeUsers = calculateActiveUsersMetrics(
        activeUsersRows as ActiveUserRow[],
        now,
        lastMonthThreshold,
    );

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
