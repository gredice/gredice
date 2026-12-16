import 'server-only';

import type { TableClient } from '@azure/data-tables';
import {
    type DomainPublication,
    domainCategoryLimit,
    domainPulse,
    type LiveEventRow,
    liveEventCatalog,
} from '@gredice/js/liveActivity';
import { getRow, rowRange, statusIs, transact } from './liveTables';
import { HOUR_MS, LIVE_WINDOW_HOURS } from './recentSystemActivity';
import type { LiveActivityEvent } from './types';

export const EVENTS_PER_CATEGORY = domainCategoryLimit;
const partitionKey = 'domain';
const key = (hour: number) => String(hour).padStart(10, '0');
const maxPages = 5; // garden, care, journey, community and exchange

// Claim the hour in Azure before opening a pool. An ETag fences a stalled
// publisher after takeover. Readers ignore claims and keep the last complete hour.
async function claim(
    table: TableClient,
    rowKey: string,
    now: number,
    signal: AbortSignal,
) {
    const row = await getRow(table, partitionKey, rowKey, signal);
    if (row?.complete === true) return { status: 'complete' } as const;
    if (
        row &&
        (!row.etag || typeof row.started !== 'string' || row.complete !== false)
    )
        throw new Error('Invalid domain claim.');
    if (row && Number(row.started) + 90_000 > now)
        return { status: 'busy' } as const;
    const entity = {
        partitionKey,
        rowKey,
        started: String(now),
        complete: false,
    };
    try {
        const result = row
            ? await table.updateEntity(entity, 'Replace', {
                  etag: row.etag,
                  abortSignal: signal,
              })
            : await table.createEntity(entity, { abortSignal: signal });
        if (!result.etag) throw new Error('Missing domain claim ETag.');
        return { status: 'claimed', etag: result.etag } as const;
    } catch (error) {
        if (statusIs(error, 409, 412)) return { status: 'busy' } as const;
        throw error;
    }
}

export async function checkpointDomain(
    table: TableClient,
    query: (cutoff: Date) => Promise<LiveEventRow[]>,
    now = Date.now(),
) {
    const signal = AbortSignal.timeout(40_000);
    const hour = Math.floor(now / HOUR_MS);
    const rowKey = key(hour);
    const lease = await claim(table, rowKey, now, signal);
    if (lease.status === 'busy') return { status: lease.status };
    let published = 0;
    if (lease.status === 'claimed') {
        const rows = await query(new Date(now));
        const events = rows.map(domainPulse);
        await table.updateEntity(
            {
                partitionKey,
                rowKey,
                complete: true,
                cutoff: String(now),
                ...encodePages(events),
            },
            'Replace',
            { etag: lease.etag, abortSignal: signal },
        );
        published = events.length;
    }
    const expired = await rowRange(
        table,
        partitionKey,
        '',
        key(hour - LIVE_WINDOW_HOURS),
        24,
        signal,
    );
    if (expired.length) {
        await transact(
            table,
            expired.map((row) => {
                if (!/^\d{10}$/.test(row.rowKey))
                    throw new Error('Unsafe domain key.');
                return ['delete', { partitionKey, rowKey: row.rowKey }];
            }),
            signal,
        );
    }
    return {
        status: lease.status === 'claimed' ? 'published' : 'complete',
        published,
        expired: expired.length,
    };
}

function decodeEvent(value: unknown): LiveActivityEvent {
    if (
        !value ||
        typeof value !== 'object' ||
        !('type' in value) ||
        typeof value.type !== 'string' ||
        !('id' in value) ||
        typeof value.id !== 'string' ||
        !/^[\w-]{12}$/.test(value.id) ||
        !('occurredAt' in value) ||
        typeof value.occurredAt !== 'string' ||
        new Date(value.occurredAt).toISOString() !== value.occurredAt ||
        !('lane' in value) ||
        typeof value.lane !== 'number' ||
        !Number.isInteger(value.lane) ||
        value.lane < 0 ||
        value.lane > 11 ||
        !('intensity' in value) ||
        typeof value.intensity !== 'number' ||
        ![1, 2, 3].includes(value.intensity)
    )
        throw new Error('Invalid domain event.');
    const definition = liveEventCatalog[value.type];
    if (definition?.source !== 'gredice')
        throw new Error('Unknown domain type.');
    return {
        ...definition,
        id: value.id,
        occurredAt: value.occurredAt,
        lane: value.lane,
        intensity: value.intensity,
    };
}

export async function readAzureDomain(table: TableClient, now: number) {
    const snapshot =
        process.env.STATUS_DOMAIN_READ === 'published'
            ? await readPublication(table)
            : await readDomainCheckpoint(table, now);
    return snapshot.events.filter((event) => {
        const time = Date.parse(event.occurredAt);
        return time >= now - LIVE_WINDOW_HOURS * HOUR_MS && time <= now;
    });
}

export async function readDomainCheckpoint(table: TableClient, now: number) {
    const hour = Math.floor(now / HOUR_MS);
    const rows = await rowRange(
        table,
        partitionKey,
        key(hour - LIVE_WINDOW_HOURS),
        key(hour + 1),
        LIVE_WINDOW_HOURS + 1,
        AbortSignal.timeout(6000),
    );
    const row = rows.findLast((row) => row.complete === true);
    if (!row || !/^\d{10}$/.test(row.rowKey))
        throw new Error('No current domain snapshot.');
    return {
        events: decodePages(row),
        hour: Number(row.rowKey),
        cutoff: Number(row.cutoff),
    };
}

function decodePages(row: Record<string, unknown>) {
    if (
        typeof row.pages !== 'number' ||
        !Number.isInteger(row.pages) ||
        row.pages < 0 ||
        row.pages > maxPages
    )
        throw new Error('No current domain snapshot.');
    const events: LiveActivityEvent[] = [];
    for (let i = 0; i < row.pages; i++) {
        const raw = row[`page${i}`];
        if (typeof raw !== 'string') throw new Error('Missing domain page.');
        const page: unknown = JSON.parse(raw);
        if (!Array.isArray(page) || page.length > EVENTS_PER_CATEGORY)
            throw new Error('Invalid domain page.');
        for (const value of page) {
            events.push(decodeEvent(value));
        }
    }
    return events;
}

function encodePages(events: DomainPublication['events']) {
    // Split string properties, not entities. One replace publishes the
    // complete snapshot, including an authoritative empty window.
    const pages = Math.ceil(events.length / EVENTS_PER_CATEGORY);
    if (pages > maxPages) throw new Error('Oversized domain checkpoint.');
    const data: Record<string, string> = {};
    for (let i = 0; i < pages; i++) {
        data[`page${i}`] = JSON.stringify(
            events.slice(
                i * EVENTS_PER_CATEGORY,
                (i + 1) * EVENTS_PER_CATEGORY,
            ),
        );
    }
    return { pages, ...data };
}

// A nonnumeric key is outside both the legacy query and its retention range.
const currentKey = 'published';
function validVersion(value: unknown): value is string {
    return typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value);
}

export async function readPublication(table: TableClient) {
    const row = await getRow(
        table,
        partitionKey,
        currentKey,
        AbortSignal.timeout(6000),
    );
    if (
        !row ||
        !validVersion(row.version) ||
        !Number.isSafeInteger(Number(row.cutoff))
    )
        throw new Error('Missing publication.');
    return {
        version: row.version,
        cutoff: Number(row.cutoff),
        events: decodePages(row),
    };
}

export function parsePublication(body: string, now: number): DomainPublication {
    const value: unknown = JSON.parse(body);
    if (
        !value ||
        typeof value !== 'object' ||
        Object.keys(value).length !== 3 ||
        !('version' in value) ||
        !validVersion(value.version) ||
        !('cutoff' in value) ||
        typeof value.cutoff !== 'number' ||
        !Number.isSafeInteger(value.cutoff) ||
        value.cutoff > now + 15000 ||
        value.cutoff < now - 90000 ||
        !('events' in value) ||
        !Array.isArray(value.events) ||
        value.events.length > maxPages * EVENTS_PER_CATEGORY
    )
        throw new Error('Invalid publication.');
    const { cutoff, version } = value;
    const counts = new Map<string, number>();
    const ids = new Set<string>();
    const events = value.events.map((raw: unknown) => {
        const event = decodeEvent(raw);
        const time = Date.parse(event.occurredAt);
        const count = (counts.get(event.category) ?? 0) + 1;
        if (
            !raw ||
            typeof raw !== 'object' ||
            Object.keys(raw).length !== 5 ||
            !('type' in raw) ||
            typeof raw.type !== 'string' ||
            time > cutoff ||
            time < cutoff - LIVE_WINDOW_HOURS * HOUR_MS ||
            ids.has(event.id) ||
            count > EVENTS_PER_CATEGORY
        )
            throw new Error('Invalid pulse.');
        counts.set(event.category, count);
        ids.add(event.id);
        const { id, occurredAt, lane, intensity } = event;
        return { id, type: raw.type, occurredAt, lane, intensity };
    });
    return { version, cutoff, events };
}

export async function publishDomain(
    table: TableClient,
    publication: DomainPublication,
) {
    const signal = AbortSignal.timeout(10000);
    const { version, cutoff, events } = publication;
    const entity = {
        partitionKey,
        rowKey: currentKey,
        version,
        cutoff: String(cutoff),
        ...encodePages(events),
    };
    const row = await getRow(table, partitionKey, currentKey, signal);
    if (!row) {
        await table.createEntity(entity, { abortSignal: signal });
        return true;
    }
    if (!row.etag || !validVersion(row.version))
        throw new Error('Invalid domain version.');
    if (BigInt(row.version) >= BigInt(version)) {
        return (
            row.version === version &&
            Object.entries(entity).every(([key, value]) => row[key] === value)
        );
    }
    await table.updateEntity(entity, 'Replace', {
        etag: row.etag,
        abortSignal: signal,
    });
    return true;
}
