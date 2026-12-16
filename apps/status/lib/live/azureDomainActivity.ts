import 'server-only';

import type { TableClient } from '@azure/data-tables';
import {
    type DomainPublication,
    domainCategoryLimit,
    liveEventCatalog,
} from '@gredice/js/liveActivity';
import { getRow } from './liveTables';
import { HOUR_MS, LIVE_WINDOW_HOURS } from './recentSystemActivity';
import type { LiveActivityEvent } from './types';

const EVENTS_PER_CATEGORY = domainCategoryLimit;
const partitionKey = 'domain';
const maxPages = 5; // garden, care, journey, community and exchange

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
    const snapshot = await readPublication(table);
    return snapshot.events.filter((event) => {
        const time = Date.parse(event.occurredAt);
        return time >= now - LIVE_WINDOW_HOURS * HOUR_MS && time <= now;
    });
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
