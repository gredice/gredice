import 'server-only';

import { createHash } from 'node:crypto';
import type { TableClient, TransactionAction } from '@azure/data-tables';
import { liveEventCatalog } from '@gredice/js/liveActivity';
import {
    type ActivityDelivery,
    decodeActivityDelivery,
    FLUSH_BATCH_SIZE,
} from './activityDelivery';
import { getRow, rowRange, statusIs, transact } from './liveTables';
import {
    HOUR_MS,
    LIVE_WINDOW_HOURS,
    systemActivityId,
} from './recentSystemActivity';

export const partitionKey = 'system';
export const historyHours = 24;
export const replayMs = 7 * 24 * HOUR_MS;
const maxCount = 2_147_483_647;
const minuteMs = 60_000;
export const hourKey = (hour: number) => `h${String(hour).padStart(10, '0')}`;
const marker = (id: string) => ({ partitionKey, rowKey: `d${id}` });
export const expiryKey = (time: number, ids: string) =>
    `x${time}-${createHash('sha256').update(ids).digest('base64url')}`;

// At most 60 signed-32-bit counts per allowlisted type. Even a completely
// saturated hour fits a single string property. Never trust stored display text.
function parseHour(raw: unknown) {
    if (typeof raw !== 'string') throw new Error('Invalid activity hour.');
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data))
        throw new Error('Invalid activity hour.');
    const counts = new Map<string, number[]>();
    for (const [type, values] of Object.entries(data)) {
        const source = liveEventCatalog[type]?.source;
        if (
            (source !== 'vercel' && source !== 'github') ||
            !Array.isArray(values) ||
            values.length !== 60 ||
            !values.every(
                (n: unknown) =>
                    typeof n === 'number' &&
                    Number.isInteger(n) &&
                    n >= 0 &&
                    n <= maxCount,
            )
        )
            throw new Error('Invalid activity counts.');
        counts.set(type, values);
    }
    return counts;
}

export async function hours(
    table: TableClient,
    first: number,
    last: number,
    signal: AbortSignal,
) {
    const rows = await rowRange(
        table,
        partitionKey,
        hourKey(first),
        hourKey(last + 1),
        last - first + 1,
        signal,
    );
    return new Map(
        rows.map((row) => {
            const hour = Number(row.rowKey.slice(1));
            if (!Number.isInteger(hour) || hourKey(hour) !== row.rowKey)
                throw new Error('Invalid activity hour key.');
            return [hour, { etag: row.etag, counts: parseHour(row.counts) }];
        }),
    );
}

export async function readAzureSystem(table: TableClient, now: number) {
    const last = Math.floor(now / HOUR_MS);
    const history = await hours(
        table,
        last - LIVE_WINDOW_HOURS,
        last,
        AbortSignal.timeout(6000),
    );
    const events = [];
    for (const [hour, { counts }] of history) {
        for (const [type, values] of counts) {
            const source = liveEventCatalog[type].source;
            for (const [minute, eventCount] of values.entries()) {
                const time = hour * HOUR_MS + minute * minuteMs;
                if (
                    !eventCount ||
                    time < now - LIVE_WINDOW_HOURS * HOUR_MS ||
                    time > now
                )
                    continue;
                const occurredAt = new Date(time);
                events.push({
                    id: systemActivityId(
                        source,
                        type,
                        occurredAt.toISOString(),
                    ),
                    source,
                    type,
                    occurredAt,
                    eventCount,
                });
            }
        }
    }
    return events;
}

export function markerActions(keys: string[], now: number) {
    const ids = keys.join(',');
    const actions: TransactionAction[] = keys.map((id) => [
        'create',
        marker(id),
    ]);
    actions.push([
        'create',
        { partitionKey, rowKey: expiryKey(now, ids), ids },
    ]);
    return actions;
}

async function commit(
    table: TableClient,
    batch: ActivityDelivery[],
    now: number,
    signal: AbortSignal,
) {
    const pulses = batch.flatMap((delivery) =>
        delivery.events.filter((event) => {
            const time = Date.parse(event.occurredAt);
            if (
                time % minuteMs !== 0 ||
                event.id !==
                    systemActivityId(event.source, event.type, event.occurredAt)
            )
                throw new Error('Invalid activity minute.');
            return (
                time >= now - historyHours * HOUR_MS &&
                time <= Math.min(now, Date.parse(delivery.receivedAt))
            );
        }),
    );
    const keys = pulses.map((event) =>
        Math.floor(Date.parse(event.occurredAt) / HOUR_MS),
    );
    const history = keys.length
        ? await hours(table, Math.min(...keys), Math.max(...keys), signal)
        : new Map<number, { etag: string; counts: Map<string, number[]> }>();
    const changed = new Map<number, Map<string, number[]>>();
    for (const pulse of pulses) {
        const time = Date.parse(pulse.occurredAt);
        const hour = Math.floor(time / HOUR_MS);
        const counts =
            changed.get(hour) ??
            history.get(hour)?.counts ??
            new Map<string, number[]>();
        const minutes = counts.get(pulse.type) ?? Array<number>(60).fill(0);
        const minute = Math.floor(time / minuteMs) % 60;
        minutes[minute] = Math.min(
            maxCount,
            minutes[minute] + pulse.eventCount,
        );
        counts.set(pulse.type, minutes);
        changed.set(hour, counts);
    }

    // One partition, <=50 marker inserts + one expiry index + <=25 hours.
    // Marker conflicts or stale count ETags roll back the entire change set.
    const actions = markerActions(
        batch.map(({ id }) => id),
        now,
    );
    for (const [hour, counts] of changed) {
        const entity = {
            partitionKey,
            rowKey: hourKey(hour),
            counts: JSON.stringify(Object.fromEntries(counts)),
        };
        const etag = history.get(hour)?.etag;
        actions.push(
            etag ? ['update', entity, 'Replace', { etag }] : ['create', entity],
        );
    }
    await transact(table, actions, signal);
    return {
        deliveries: batch.length,
        buckets: new Set(pulses.map((event) => event.id)).size,
    };
}

export async function storeAzureBatch(
    table: TableClient,
    deliveries: ActivityDelivery[],
    now = Date.now(),
) {
    if (deliveries.length > FLUSH_BATCH_SIZE)
        throw new Error('Activity batch too large.');
    const signal = AbortSignal.timeout(12_000);
    let batch = [
        ...new Map(
            deliveries.map((item) => [
                item.id,
                decodeActivityDelivery(JSON.stringify(item)),
            ]),
        ).values(),
    ];
    for (let attempt = 0; attempt < 4; attempt++) {
        if (!batch.length) return { deliveries: 0, buckets: 0 };
        try {
            return await commit(table, batch, now, signal);
        } catch (error) {
            if (!statusIs(error, 409, 412) || attempt === 3) throw error;
            // Normal writes require no per-delivery reads. Resolve ambiguous
            // commits and concurrent partial overlap using durable point keys.
            if (statusIs(error, 409)) {
                const existing = await Promise.all(
                    batch.map(({ id }) =>
                        getRow(table, partitionKey, marker(id).rowKey, signal),
                    ),
                );
                batch = batch.filter((_, index) => !existing[index]);
            }
        }
    }
    throw new Error('Activity contention.');
}

export async function pruneAzureSystem(table: TableClient, now = Date.now()) {
    const signal = AbortSignal.timeout(40_000);
    const cutoff = Math.floor(now / HOUR_MS) - historyHours;
    const [expired, indexes] = await Promise.all([
        rowRange(table, partitionKey, 'h', hourKey(cutoff), 48, signal),
        rowRange(table, partitionKey, 'x', `x${now - replayMs}`, 200, signal),
    ]);
    const actions: TransactionAction[] = [];
    for (const row of expired) {
        if (!/^h\d{10}$/.test(row.rowKey)) throw new Error('Unsafe hour key.');
        actions.push(['delete', { partitionKey, rowKey: row.rowKey }]);
    }
    let deliveries = 0;
    for (const row of indexes) {
        const time = Number(row.rowKey.slice(1, 14));
        if (
            typeof row.ids !== 'string' ||
            !Number.isSafeInteger(time) ||
            time >= now - replayMs ||
            row.rowKey !== expiryKey(time, row.ids)
        )
            throw new Error('Unsafe expiry index.');
        const ids = row.ids.split(',');
        if (
            ids.length > FLUSH_BATCH_SIZE ||
            ids.some((id) => !/^[-\w]{43}$/.test(id))
        )
            throw new Error('Unsafe marker key.');
        // Keep the entire index and its markers in the same delete transaction.
        // A second cleanup cannot delete a reused ID once its old index is gone.
        if (actions.length + ids.length + 1 > 100) {
            await transact(table, actions, signal);
            actions.length = 0;
        }
        actions.push(['delete', { partitionKey, rowKey: row.rowKey }]);
        for (const id of ids) actions.push(['delete', marker(id)]);
        deliveries += ids.length;
    }
    if (actions.length) await transact(table, actions, signal);
    return {
        deliveries,
        hours: expired.length,
        bounded: expired.length === 48 || indexes.length === 200,
    };
}
