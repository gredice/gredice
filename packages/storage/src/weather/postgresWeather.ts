import 'server-only';

import { and, asc, gte, lte, sql } from 'drizzle-orm';
import { weatherHistory } from '../schema/weatherHistorySchema';
import { storage } from '../storage';
import type { Boundary } from './weatherTable';

export function postgresWeatherRows({
    from,
    to,
    after,
    limit,
}: {
    from?: Date;
    to?: Date;
    after?: Boundary;
    limit: number;
}) {
    return storage().query.weatherHistory.findMany({
        where: and(
            from ? gte(weatherHistory.recordedAt, from) : undefined,
            to ? lte(weatherHistory.recordedAt, to) : undefined,
            after
                ? sql`(${weatherHistory.recordedAt}, ${weatherHistory.id}) > (${after.recordedAt}::timestamp, ${after.id})`
                : undefined,
        ),
        extras: {
            cursorTimestamp:
                sql<string>`to_char(${weatherHistory.recordedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`.as(
                    'cursor_timestamp',
                ),
        },
        orderBy: [asc(weatherHistory.recordedAt), asc(weatherHistory.id)],
        limit,
    });
}
