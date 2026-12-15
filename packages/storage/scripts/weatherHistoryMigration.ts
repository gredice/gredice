import { isDeepStrictEqual } from 'node:util';
import { sql } from 'drizzle-orm';
import { publicReadDatabaseIdentity } from '../src/cache/publicReadCache';
import { weatherHistory } from '../src/schema/weatherHistorySchema';
import { storage } from '../src/storage';
import { postgresWeatherRows } from '../src/weather/postgresWeather';
import {
    type Boundary,
    extend,
    type Metadata,
    type Observation,
    type weatherTable,
} from '../src/weather/weatherTable';

type Table = ReturnType<typeof weatherTable>;

// Only these fixed diagnostics may be printed by the operator CLI.
export class MigrationCheckError extends Error {}

async function source(after: Boundary | null, limit: number) {
    const rows = await postgresWeatherRows({
        after: after ?? undefined,
        limit,
    });
    return rows.map(({ recordedAt, ...row }) => row);
}

// Every copied prefix has one durable checkpoint. Rerunning after a lost
// response starts at the last committed tuple, including microsecond ties.
export async function copyHistory(table: Table) {
    const database = publicReadDatabaseIdentity();
    if (!database) throw new MigrationCheckError('Missing PostgreSQL source');
    let count = 0;
    for (let batch = 0; batch < 10; batch++) {
        const head = await table.head();
        if (head && head.database !== database)
            throw new MigrationCheckError('Different PostgreSQL source');
        if (head?.ready) throw new MigrationCheckError('Already activated');
        const rows = await source(head?.last ?? null, 99);
        if (rows.length || !head)
            await table.commit(head, rows, false, database);
        count += rows.length;
        if (rows.length < 99) return { count, more: false };
    }
    return { count, more: true };
}

// PG real columns round to float32. Compare those fields at their actual
// storage precision, including after restoring a JS forecast value.
function comparable(row: Observation) {
    return {
        ...row,
        temperature:
            row.temperature === null ? null : Math.fround(row.temperature),
        rain: Math.fround(row.rain),
        windSpeed: Math.fround(row.windSpeed),
        rainy: Math.fround(row.rainy),
        snowy: Math.fround(row.snowy),
        cloudy: Math.fround(row.cloudy),
        foggy: Math.fround(row.foggy),
        thundery: Math.fround(row.thundery),
    };
}

// Compare every field in both directions. Keep memory bounded and stop
// on unexpected volume or an advancing writer. No destructive reconciliation.
export async function checkHistory(
    table: Table,
    mode: 'verify' | 'seal' | 'restore' | 'reopen',
) {
    const head = await table.head();
    if (
        !head ||
        head.database !== publicReadDatabaseIdentity() ||
        (mode === 'restore' && !head.ready)
    )
        throw new MigrationCheckError('Invalid migration state');
    let actual: Metadata = extend(null, []);
    const missing: Observation[] = [];
    let complete = false;
    let remaining = 0;
    for (let page = 0; page < 51; page++) {
        const [pg, azure] = await Promise.all([
            source(actual.last, 1000),
            table.query({ after: actual.last ?? undefined, limit: 1000 }),
        ]);
        if (
            pg.length > azure.length ||
            (mode !== 'restore' && pg.length !== azure.length)
        )
            throw new MigrationCheckError('Weather history lengths differ');
        if (
            pg.some(
                (row, index) =>
                    !isDeepStrictEqual(
                        comparable(row),
                        comparable(azure[index]),
                    ),
            )
        )
            throw new MigrationCheckError('Weather history values differ');
        if (missing.length && pg.length)
            throw new MigrationCheckError('PostgreSQL history is not a prefix');
        if (pg.length < azure.length) {
            const take = Math.min(
                1000 - missing.length,
                azure.length - pg.length,
            );
            missing.push(...azure.slice(pg.length, pg.length + take));
            remaining += azure.length - pg.length - take;
        }
        actual = extend(actual, azure);
        if (azure.length < 1000) {
            complete = true;
            break;
        }
    }
    const { etag, ready, database: _database, ...expected } = head;
    const { ready: _ready, ...computed } = actual;
    if (
        !complete ||
        !isDeepStrictEqual(expected, computed) ||
        (await table.head())?.etag !== etag
    )
        throw new MigrationCheckError('Weather history checkpoint mismatch');
    if (mode === 'seal' && !ready) await table.commit(head, [], true);
    if (mode === 'reopen' && ready) await table.commit(head, [], false);
    if (missing.length) await restoreSuffix(missing);
    return {
        count: actual.count,
        first: actual.first,
        last: actual.last,
        restored: missing.length,
        remaining,
        ready: mode !== 'reopen' && (ready || mode === 'seal'),
    };
}

async function restoreSuffix(rows: Observation[]) {
    await storage().transaction(async (tx) => {
        await tx.execute(sql`set local lock_timeout = '2s'`);
        await tx.execute(
            sql`lock table weather_history in share row exclusive mode`,
        );
        // Preserve the original microseconds. The normal storage transaction
        // fences PostgreSQL public cache fills before inserting these rows.
        await tx.insert(weatherHistory).values(
            rows.map(({ cursorTimestamp, ...row }) => ({
                ...row,
                recordedAt: sql`${cursorTimestamp}::timestamp`,
            })),
        );
        await tx.execute(sql`select setval(pg_get_serial_sequence('weather_history','id'),
            greatest((select last_value from weather_history_id_seq), (select max(id) from weather_history)),true)`);
    });
}
