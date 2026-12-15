import 'server-only';

import { TableClient, type TransactionAction } from '@azure/data-tables';
import { getVercelOidcToken } from '@vercel/oidc';
import { z } from 'zod';
import type {
    InsertWeatherHistory,
    SelectWeatherHistory,
} from '../schema/weatherHistorySchema';

const partitionKey = 'history-v1';
const headKey = 'head';
const timestamp = z.iso.datetime({ precision: 6 });
const id = z.int().positive().max(2147483647);
const real = z
    .number()
    .refine(
        (value) =>
            Number.isFinite(Math.fround(value)) &&
            (value === 0 || Math.fround(value) !== 0),
    );
const observation = z.object({
    id,
    cursorTimestamp: timestamp,
    symbol: z.int32().nullable(),
    temperature: real.nullable(),
    rain: real,
    windDirection: z.string().nullable(),
    windSpeed: real,
    rainy: real,
    snowy: real,
    cloudy: real,
    foggy: real,
    thundery: real,
});
export type Observation = z.infer<typeof observation>;
export type Boundary = { recordedAt: string; id: number };
const metadata = z.object({
    count: z.int().nonnegative(),
    maxId: id.or(z.literal(0)),
    first: timestamp.nullable(),
    last: z.object({ recordedAt: timestamp, id }).nullable(),
    ready: z.boolean(),
});
export type Metadata = z.infer<typeof metadata>;
const origin = z.string().regex(/^[a-f0-9]{64}$/);
export type Head = Metadata & { etag: string; database: string };

export function extend(
    previous: Metadata | null,
    rows: Observation[],
): Metadata {
    const next: Metadata = previous
        ? { ...previous }
        : {
              count: 0,
              maxId: 0,
              first: null,
              last: null,
              ready: false,
          };
    for (const row of rows) {
        const last = { recordedAt: row.cursorTimestamp, id: row.id };
        if (next.last && key(last) <= key(next.last))
            throw new Error('Weather history is not strictly increasing');
        next.last = last;
        next.first ??= row.cursorTimestamp;
        next.maxId = Math.max(next.maxId, row.id);
        next.count++;
    }
    return metadata.parse(next);
}

// PostgreSQL timestamps are precise to microseconds. Never round a cursor
// through JS Date. Fixed-width IDs disambiguate equal timestamps.
function precise(date: Date) {
    return date.toISOString().replace('Z', '000Z');
}

function key(boundary: Boundary) {
    return `r${timestamp.parse(boundary.recordedAt)}-${id.parse(boundary.id).toString().padStart(10, '0')}`;
}

function asHistoryRow(row: Observation) {
    return {
        ...row,
        recordedAt: new Date(row.cursorTimestamp),
    } satisfies SelectWeatherHistory & { cursorTimestamp: string };
}

export function weatherTable(client: TableClient) {
    async function head(): Promise<Head | null> {
        try {
            const entity = await client.getEntity(partitionKey, headKey, {
                abortSignal: AbortSignal.timeout(6000),
            });
            if (!entity.etag || typeof entity.payload !== 'string')
                throw new Error('Invalid weather history head');
            const value = metadata
                .extend({ database: origin })
                .parse(JSON.parse(entity.payload));
            if (
                value.count === 0
                    ? value.last || value.first || value.maxId
                    : !value.last ||
                      !value.first ||
                      value.first > value.last.recordedAt ||
                      value.maxId < value.last.id
            )
                throw new Error('Inconsistent weather history head');
            return { ...value, etag: entity.etag };
        } catch (error) {
            if (
                error instanceof Error &&
                'statusCode' in error &&
                error.statusCode === 404
            )
                return null;
            throw error;
        }
    }

    async function readyHead() {
        const value = await head();
        if (!value?.ready) throw new Error('Weather history not verified');
        return value;
    }

    async function commit(
        previous: Head | null,
        rows: Observation[],
        ready: boolean,
        database = previous?.database,
    ) {
        if (rows.length > 99)
            throw new Error('Weather history batch too large');
        const actions: TransactionAction[] = rows.map((row) => [
            'create',
            {
                partitionKey,
                rowKey: key({ recordedAt: row.cursorTimestamp, id: row.id }),
                payload: JSON.stringify(observation.parse(row)),
            },
        ]);
        const entity = {
            partitionKey,
            rowKey: headKey,
            payload: JSON.stringify({
                ...extend(previous, rows),
                ready,
                database: origin.parse(database),
            }),
        };
        // One change set publishes the observations, ID allocation and bounds.
        actions.push(
            previous
                ? ['update', entity, 'Replace', { etag: previous.etag }]
                : ['create', entity],
        );
        const result = await client.submitTransaction(actions, {
            abortSignal: AbortSignal.timeout(10000),
        });
        if (
            result.subResponses.length !== actions.length ||
            result.subResponses.some((r) => r.status < 200 || r.status >= 300)
        )
            throw new Error('Unconfirmed weather history transaction');
    }

    async function query({
        from,
        to,
        after,
        limit,
        through,
    }: {
        from?: Date;
        to?: Date;
        after?: Boundary;
        limit?: number;
        through?: Boundary;
    }) {
        const lower = from ? `r${precise(from)}-` : 'r';
        const upper = to ? `r${precise(to)}-9999999999` : 's';
        const end = through && key(through) < upper ? key(through) : upper;
        const start = after ? key(after) : '';
        if (lower > end || start >= end) return [];
        const filter = `PartitionKey eq '${partitionKey}' and RowKey ${start >= lower ? `gt '${start}'` : `ge '${lower}'`} and RowKey le '${end}'`;
        const pages = client
            .listEntities({
                queryOptions: { filter },
                abortSignal: AbortSignal.timeout(20000),
            })
            .byPage({ maxPageSize: Math.min(1000, limit ?? 1000) });
        const result: Observation[] = [];
        let prior = start;
        for await (const page of pages) {
            for (const entity of page) {
                if (typeof entity.payload !== 'string')
                    throw new Error('Missing weather observation');
                const row = observation.parse(JSON.parse(entity.payload));
                const current = key({
                    recordedAt: row.cursorTimestamp,
                    id: row.id,
                });
                if (
                    entity.partitionKey !== partitionKey ||
                    entity.rowKey !== current ||
                    current <= prior ||
                    current < lower ||
                    current > end
                )
                    throw new Error('Inconsistent weather observation');
                prior = current;
                result.push(row);
                if (result.length === limit) return result;
            }
        }
        return result;
    }

    async function append(data: InsertWeatherHistory, now: Date) {
        const previous = await readyHead();
        const recordedAt = precise(now);
        const hour = recordedAt.slice(0, 13);
        const lastHour = previous.last?.recordedAt.slice(0, 13);
        if (previous.last && lastHour === hour) return { id: previous.last.id };
        if (lastHour && lastHour > hour)
            throw new Error('Out-of-order weather hour');
        const row = observation.parse({
            ...data,
            id: previous.maxId + 1,
            cursorTimestamp: recordedAt,
            symbol: data.symbol ?? null,
            temperature: data.temperature ?? null,
            rain: data.rain ?? 0,
            windDirection: data.windDirection ?? null,
            windSpeed: data.windSpeed ?? 0,
            rainy: data.rainy ?? 0,
            snowy: data.snowy ?? 0,
            cloudy: data.cloudy ?? 0,
            foggy: data.foggy ?? 0,
            thundery: data.thundery ?? 0,
        });
        try {
            await commit(previous, [row], true);
        } catch (error) {
            // A concurrent cron or lost ACK can leave a committed hour.
            const current = await readyHead();
            if (current.last?.recordedAt.slice(0, 13) !== hour) throw error;
            return { id: current.last.id };
        }
        return { id: row.id };
    }
    return { head, readyHead, commit, query, append };
}

export function weatherClient(
    getToken: () => Promise<{ token: string; expiresOnTimestamp: number }>,
) {
    return new TableClient(
        'https://grediceweather.table.core.windows.net',
        'WeatherHistory',
        { getToken },
        { retryOptions: { maxRetries: 1 } },
    );
}

async function exchange(role: 'reader' | 'writer') {
    const tenant = process.env.WEATHER_AZURE_TENANT_ID?.trim();
    const client =
        role === 'reader'
            ? process.env.WEATHER_AZURE_READER_ID?.trim()
            : process.env.WEATHER_AZURE_WRITER_ID?.trim();
    if (!tenant || !client) throw new Error('Missing weather identity');
    const response = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
        {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
            cache: 'no-store',
            body: new URLSearchParams({
                client_id: client,
                scope: 'https://storage.azure.com/.default',
                grant_type: 'client_credentials',
                client_assertion_type:
                    'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
                client_assertion: await getVercelOidcToken(),
            }),
        },
    );
    if (!response.ok) throw new Error('Weather identity exchange failed');
    const result = z
        .object({
            access_token: z.string().min(1),
            expires_in: z.number().positive(),
        })
        .parse(await response.json());
    return {
        token: result.access_token,
        expiresOnTimestamp: Date.now() + result.expires_in * 1000,
    };
}

const readers = weatherTable(weatherClient(() => exchange('reader')));
const writers = weatherTable(weatherClient(() => exchange('writer')));
export const azureWeather = {
    append: writers.append,
    async bounds() {
        const { first, last } = await readers.readyHead();
        return {
            from: first ? new Date(first) : null,
            to: last && new Date(last.recordedAt),
        };
    },
    async rows(options: Parameters<typeof readers.query>[0]) {
        const { last } = await readers.readyHead();
        if (!last) return [];
        return (await readers.query({ ...options, through: last })).map(
            asHistoryRow,
        );
    },
};
