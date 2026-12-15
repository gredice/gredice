import 'server-only';

import { cursorCodec, cursorPage } from '@gredice/js/pagination';
import { and, asc, gte, lte, max, min } from 'drizzle-orm';
import { z } from 'zod';
import { publicReadCached } from '../cache/publicReadCache';
import {
    type InsertWeatherHistory,
    weatherHistory,
} from '../schema/weatherHistorySchema';
import { storage } from '../storage';
import { recordWeatherAccess } from '../weather/attribution';
import { postgresWeatherRows } from '../weather/postgresWeather';
import type { azureWeather } from '../weather/weatherTable';

function azureEnabled() {
    const source = process.env.WEATHER_HISTORY_SOURCE?.trim();
    if (!source || source === 'postgres') return false;
    if (source === 'azure') return true;
    throw new Error('Invalid weather history source');
}

// Never expose SDK requests/tokens or silently fall back to a stale PG copy.
// Azure reads bypass the PG cache entirely; its fences cover PG writes only.
async function azure<T>(
    operation: 'insert' | 'range' | 'page' | 'bounds',
    run: (table: typeof azureWeather) => Promise<T>,
) {
    recordWeatherAccess(operation, 'azure');
    try {
        return await run(
            (await import('../weather/weatherTable')).azureWeather,
        );
    } catch (error) {
        console.error('Weather table unavailable', {
            errorName: error instanceof Error ? error.name : 'Unknown',
            status:
                error instanceof Error &&
                'statusCode' in error &&
                typeof error.statusCode === 'number'
                    ? error.statusCode
                    : undefined,
        });
        throw new Error('Weather history unavailable');
    }
}

export async function insertWeatherHistory(
    data: InsertWeatherHistory,
    now = new Date(),
) {
    if (azureEnabled())
        return azure('insert', (table) => table.append(data, now));
    recordWeatherAccess('insert');
    const result = await storage()
        .insert(weatherHistory)
        .values(data)
        .returning({ id: weatherHistory.id });

    return result[0] ?? null;
}

export async function getWeatherHistory(from?: Date, to?: Date) {
    if (azureEnabled()) {
        const rows = await azure('range', (table) => table.rows({ from, to }));
        return rows.map(({ cursorTimestamp, ...row }) => row);
    }
    recordWeatherAccess('range');
    const conditions = [];
    if (from) conditions.push(gte(weatherHistory.recordedAt, from));
    if (to) conditions.push(lte(weatherHistory.recordedAt, to));

    return storage().query.weatherHistory.findMany({
        where: conditions.length > 0 ? and(...conditions) : undefined,
        orderBy: [asc(weatherHistory.recordedAt), asc(weatherHistory.id)],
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
            recordedAt: z.iso.datetime({ precision: 6 }),
            id: z.int().positive().max(2147483647),
        }),
    );
    const boundary = cursor === undefined ? undefined : codec.decode(cursor);
    const options = { from, to, after: boundary, limit: limit + 1 };
    function pageOf(rows: Awaited<ReturnType<typeof postgresWeatherRows>>) {
        const page = cursorPage(rows, limit, (row) =>
            codec.encode({ recordedAt: row.cursorTimestamp, id: row.id }),
        );
        return {
            items: page.items.map(({ cursorTimestamp, ...row }) => row),
            nextCursor: page.nextCursor,
        };
    }
    if (azureEnabled())
        return pageOf(await azure('page', (table) => table.rows(options)));
    return publicReadCached(JSON.stringify([
        'weather-history-page:v1',
        from?.toISOString(),
        to?.toISOString(),
        limit,
        boundary,
    ]), async () => {
        recordWeatherAccess('page');
        return pageOf(await postgresWeatherRows(options));
    }, ['weather_history']);
}

export async function getWeatherHistoryBounds(): Promise<{
    from: Date | null;
    to: Date | null;
}> {
    if (azureEnabled()) return azure('bounds', (table) => table.bounds());
    return publicReadCached('weather-history-bounds:v1', async () => {
        recordWeatherAccess('bounds');
        const [range] = await storage()
            .select({
                from: min(weatherHistory.recordedAt),
                to: max(weatherHistory.recordedAt),
            })
            .from(weatherHistory);
        return range ?? { from: null, to: null };
    }, ['weather_history']);
}
