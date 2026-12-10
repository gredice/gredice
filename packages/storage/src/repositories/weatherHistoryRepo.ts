import 'server-only';

import { cursorCodec, cursorPage } from '@gredice/js/pagination';
import { and, asc, gte, lte, max, min, sql } from 'drizzle-orm';
import { z } from 'zod';
import { type InsertWeatherHistory, storage, weatherHistory } from '..';
import { publicReadCached } from '../cache/publicReadCache';

export async function insertWeatherHistory(data: InsertWeatherHistory) {
    const result = await storage()
        .insert(weatherHistory)
        .values(data)
        .returning({ id: weatherHistory.id });

    return result[0] ?? null;
}

export async function getWeatherHistory(from?: Date, to?: Date) {
    const conditions = [];
    if (from) conditions.push(gte(weatherHistory.recordedAt, from));
    if (to) conditions.push(lte(weatherHistory.recordedAt, to));

    return storage().query.weatherHistory.findMany({
        where: conditions.length > 0 ? and(...conditions) : undefined,
        orderBy: asc(weatherHistory.recordedAt),
    });
}

export async function getWeatherHistoryPage({
    from,
    to,
    limit,
    cursor,
}: {
    from?: Date;
    to?: Date;
    limit: number;
    cursor?: string;
}) {
    const codec = cursorCodec(
        JSON.stringify([
            'weather-history',
            from?.toISOString() ?? null,
            to?.toISOString() ?? null,
        ]),
        z.object({
            recordedAt: z.iso.datetime(),
            id: z.number().int().positive(),
        }),
    );
    const boundary = cursor === undefined ? undefined : codec.decode(cursor);
    return publicReadCached(JSON.stringify([
        'weather-history-page:v1',
        from?.toISOString(),
        to?.toISOString(),
        limit,
        boundary,
    ]), async () => {
        const rows = await storage().query.weatherHistory.findMany({
            where: and(
                from ? gte(weatherHistory.recordedAt, from) : undefined,
                to ? lte(weatherHistory.recordedAt, to) : undefined,
                boundary
                    ? sql`(${weatherHistory.recordedAt}, ${weatherHistory.id}) > (${boundary.recordedAt}::timestamp, ${boundary.id})`
                    : undefined,
            ),
            extras: {
                cursorTimestamp:
                    sql<string>`to_char(${weatherHistory.recordedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                        'cursor_timestamp',
                    ),
            },
            orderBy: [asc(weatherHistory.recordedAt), asc(weatherHistory.id)],
            limit: limit + 1,
        });
        const page = cursorPage(rows, limit, (row) =>
            codec.encode({ recordedAt: row.cursorTimestamp, id: row.id }),
        );
        return {
            items: page.items.map(({ cursorTimestamp, ...row }) => row),
            nextCursor: page.nextCursor,
        };
    }, ['weather_history']);
}

/**
 * Returns the earliest and latest `recordedAt` timestamps available in the
 * weather history, or `null` values when no history has been recorded yet.
 */
export async function getWeatherHistoryBounds(): Promise<{
    from: Date | null;
    to: Date | null;
}> {
    return publicReadCached('weather-history-bounds:v1', async () => {
        const [range] = await storage()
            .select({
                from: min(weatherHistory.recordedAt),
                to: max(weatherHistory.recordedAt),
            })
            .from(weatherHistory);
        return range ?? { from: null, to: null };
    }, ['weather_history']);
}
