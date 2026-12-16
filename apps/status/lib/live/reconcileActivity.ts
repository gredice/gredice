import 'server-only';

import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { TableClient, TransactionAction } from '@azure/data-tables';
import { configuredActivityBuffer } from './activityBuffer';
import { FLUSH_BATCH_SIZE } from './activityDelivery';
import { readDomainCheckpoint } from './azureDomainActivity';
import {
    expiryKey,
    historyHours,
    hourKey,
    hours,
    markerActions,
    partitionKey,
    replayMs,
} from './azureSystemActivity';
import { createLiveActivityPool } from './createLiveActivityPool';
import { liveEventCatalog } from './eventCatalog';
import { queryDomainEvents } from './getLiveActivitySnapshot';
import { liveTables, rowRange, transact } from './liveTables';
import { toPublicEvent } from './publicEvent';
import { HOUR_MS, systemActivityId } from './recentSystemActivity';

const maxMarkers = 100_000;
const maxBuckets = 30_000;
const validId = /^[-\w]{43}$/;

async function legacy(now: number) {
    const url = process.env.GREDICE_LIVE_INGEST_DATABASE_URL?.trim();
    if (!url) throw new Error('Missing migration reader.');
    const pool = createLiveActivityPool(url, 'ingest');
    try {
        const { rows: markers } = await pool.query<{
            id: string;
            time: number;
        }>(
            `
            select id, ceil(extract(epoch from received_at)*1000)::float8 as time
            from status_live_ingest_deliveries where received_at >= $1
            order by received_at, id limit $2`,
            [new Date(now - replayMs), maxMarkers + 1],
        );
        const { rows: events } = await pool.query<{
            id: string;
            source: string;
            type: string;
            occurred_at: Date;
            event_count: number;
        }>(
            `select id, source, type, occurred_at, event_count from status_live_events
            where occurred_at >= $1 order by occurred_at limit $2`,
            [new Date(now - historyHours * HOUR_MS), maxBuckets + 1],
        );
        if (markers.length > maxMarkers || events.length > maxBuckets)
            throw new Error('Migration scan limit exceeded.');
        return { markers, events };
    } finally {
        await pool.end();
    }
}

async function indexedMarkers(table: TableClient, signal: AbortSignal) {
    const [markers, indexes] = await Promise.all([
        rowRange(table, partitionKey, 'd', 'e', maxMarkers + 1, signal),
        rowRange(table, partitionKey, 'x', 'y', maxMarkers + 1, signal),
    ]);
    if (markers.length > maxMarkers || indexes.length > maxMarkers)
        throw new Error('Azure scan limit exceeded.');
    const indexed = new Map<string, number>();
    for (const row of indexes) {
        const time = Number(row.rowKey.slice(1, 14));
        if (
            typeof row.ids !== 'string' ||
            !Number.isSafeInteger(time) ||
            expiryKey(time, row.ids) !== row.rowKey
        )
            throw new Error('Invalid marker expiry.');
        const ids = row.ids.split(',');
        if (ids.length > FLUSH_BATCH_SIZE)
            throw new Error('Invalid marker count.');
        for (const id of ids) {
            if (!validId.test(id) || indexed.has(id))
                throw new Error('Invalid indexed delivery.');
            indexed.set(id, time);
        }
    }
    if (
        indexed.size !== markers.length ||
        markers.some((row) => !indexed.has(row.rowKey.slice(1)))
    )
        throw new Error('Orphaned marker or expiry.');
    return indexed;
}

async function compareDomain(table: TableClient, now: number) {
    const snapshot = await readDomainCheckpoint(table, now);
    if (
        snapshot.hour !== Math.floor(now / HOUR_MS) ||
        Math.floor(snapshot.cutoff / HOUR_MS) !== snapshot.hour ||
        snapshot.cutoff > now
    )
        return { matched: false };
    const expected = (await queryDomainEvents(new Date(snapshot.cutoff))).map(
        toPublicEvent,
    );
    return {
        matched: isDeepStrictEqual(expected, snapshot.events),
        events: snapshot.events.length,
        cutoff: snapshot.cutoff,
    };
}

async function compare(
    now: number,
    boundary: number,
    apply: boolean,
    signal: AbortSignal,
) {
    const reader = liveTables('reader');
    const last = Math.floor(now / HOUR_MS);
    const [sql, indexed, history] = await Promise.all([
        legacy(now),
        indexedMarkers(reader.system, signal),
        hours(reader.system, last - historyHours, last, signal),
    ]);

    // Preserve each original persistence batch's seven-day horizon, rounding
    // sub-millisecond timestamps up. Never reinsert an already indexed ID.
    const missing = new Map<number, string[]>();
    let markerConflicts = 0;
    for (const { id, time } of sql.markers) {
        if (!validId.test(id) || !Number.isSafeInteger(time) || time > now)
            throw new Error('Invalid legacy marker.');
        const expiryBase = indexed.get(id);
        if (expiryBase === undefined && time < boundary) {
            const group = missing.get(time) ?? [];
            group.push(id);
            missing.set(time, group);
        } else if (expiryBase === undefined || expiryBase < time)
            markerConflicts++;
        indexed.delete(id);
    }
    for (const time of indexed.values())
        if (time >= now - replayMs) markerConflicts++;

    // Count every nonzero Azure bucket so an extra bucket also blocks parity.
    let unmatched = 0;
    for (const [hour, { counts }] of history) {
        for (const minutes of counts.values()) {
            for (const [minute, count] of minutes.entries()) {
                if (
                    count &&
                    hour * HOUR_MS + minute * 60000 >=
                        now - historyHours * HOUR_MS
                )
                    unmatched++;
            }
        }
    }
    const changed = new Map<number, Map<string, number[]>>();
    const totals = { github: 0, vercel: 0 };
    let deficits = 0;
    let conflicts = 0;
    for (const { id, source, type, occurred_at, event_count } of sql.events) {
        const time = occurred_at.getTime();
        if (
            (source !== 'github' && source !== 'vercel') ||
            liveEventCatalog[type]?.source !== source ||
            time % 60000 !== 0 ||
            time > now ||
            event_count < 1 ||
            id !== systemActivityId(source, type, occurred_at.toISOString())
        )
            throw new Error('Invalid legacy bucket.');
        totals[source] += event_count;
        const hour = Math.floor(time / HOUR_MS);
        const minute = Math.floor(time / 60000) % 60;
        const counts =
            changed.get(hour) ??
            history.get(hour)?.counts ??
            new Map<string, number[]>();
        const minutes = counts.get(type) ?? Array<number>(60).fill(0);
        const current = minutes[minute];
        if (current) unmatched--;
        if (current === event_count) continue;
        if (current > event_count || time >= boundary) {
            conflicts++;
            continue;
        }
        deficits++;
        minutes[minute] = event_count;
        counts.set(type, minutes);
        changed.set(hour, counts);
    }
    const summary = {
        markers: sql.markers.length,
        buckets: sql.events.length,
        totals,
        missing: Array.from(missing.values()).reduce(
            (n, ids) => n + ids.length,
            0,
        ),
        deficits,
        markerConflicts,
        conflicts,
        unmatched,
    };
    if (markerConflicts || conflicts || unmatched)
        return { status: 'conflict', ...summary };
    if (!missing.size && !changed.size) {
        const domain = await compareDomain(reader.domain, now);
        return {
            status: domain.matched ? 'matched' : 'domain-mismatch',
            domain,
            ...summary,
        };
    }
    if (!apply) return { status: 'incomplete', ...summary };
    const writer = liveTables('writer').system;
    // A replay between passes must never increment a restored hour. Finish
    // all create-only marker batches first, including across bounded runs.
    let inserted = 0;
    let batches = 0;
    for (const [time, ids] of missing) {
        for (let i = 0; i < ids.length; i += FLUSH_BATCH_SIZE) {
            if (batches >= 200 || Date.now() - now >= 35000)
                return { status: 'bounded', inserted, ...summary };
            const batch = ids.slice(i, i + FLUSH_BATCH_SIZE);
            await transact(writer, markerActions(batch, time), signal);
            batches++;
            inserted += batch.length;
        }
    }
    // Absolute replacement under the observed ETag also preserves the
    // mirrored part of a split hour. A lost response is safe to rescan.
    const actions: TransactionAction[] = [];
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
    if (actions.length) await transact(writer, actions, signal);
    return { status: 'recheck', inserted, ...summary };
}

export async function reconcileActivity(boundary: number, apply: boolean) {
    const buffer = configuredActivityBuffer();
    if (!buffer) throw new Error('Missing migration buffer.');
    const token = randomUUID();
    const signal = AbortSignal.timeout(45000);
    if (!(await buffer.acquireEmpty(token))) return { status: 'busy' };
    try {
        const result = await compare(Date.now(), boundary, apply, signal);
        signal.throwIfAborted();
        return result;
    } finally {
        await buffer.release(token);
    }
}
