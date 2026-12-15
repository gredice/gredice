import 'server-only';

import { createHash } from 'node:crypto';
import { unstable_cache } from 'next/cache';
import type pg from 'pg';
import { configuredActivityBuffer } from './activityBuffer';
import {
    createLiveActivityPool,
    recordLiveDatabaseAttempt,
} from './createLiveActivityPool';
import { domainLiveEventTypeEntries, liveEventCatalog } from './eventCatalog';
import {
    HOUR_MS,
    LIVE_WINDOW_HOURS,
    SYSTEM_EVENT_LIMIT,
} from './recentSystemActivity';
import {
    type LiveActivityCategory,
    type LiveActivityEvent,
    type LiveActivitySnapshot,
    type LiveActivitySource,
    liveActivitySources,
} from './types';

const EVENTS_PER_CATEGORY = 96;
const CACHE_SECONDS = 30;

type DomainEventRow = {
    id: number;
    type: string;
    created_at: Date;
};

type SystemEventRow = {
    id: string;
    source: string;
    type: string;
    occurred_at: Date;
    event_count: number;
};

type LiveEventRow = {
    id: string;
    source: LiveActivitySource;
    type: string;
    occurredAt: Date;
    eventCount: number;
};

let pool: pg.Pool | undefined;

function emptyCategoryTotals(): Record<LiveActivityCategory, number> {
    return {
        garden: 0,
        care: 0,
        journey: 0,
        community: 0,
        exchange: 0,
        platform: 0,
        code: 0,
    };
}

function emptySourceTotals(): Record<LiveActivitySource, number> {
    return {
        gredice: 0,
        vercel: 0,
        github: 0,
    };
}

function unavailableSnapshot(): LiveActivitySnapshot {
    return {
        capturedAt: new Date().toISOString(),
        windowStart: null,
        windowEnd: null,
        source: 'unavailable',
        events: [],
        categoryTotals: emptyCategoryTotals(),
        sourceTotals: emptySourceTotals(),
        connectedSources: [],
    };
}

function getPool() {
    const connectionString = process.env.GREDICE_LIVE_DATABASE_URL?.trim();
    if (!connectionString) {
        return null;
    }

    pool ??= createLiveActivityPool(connectionString, 'read');

    return pool;
}

function publicEventId(row: LiveEventRow) {
    return createHash('sha256')
        .update(
            `${row.source}:${row.id}:${row.type}:${row.occurredAt.toISOString()}`,
        )
        .digest('base64url')
        .slice(0, 12);
}

function visualValue(row: LiveEventRow, divisor: number) {
    const hash = createHash('sha256')
        .update(`${row.source}:${row.id}`)
        .digest();
    return (hash[0] ?? 0) % divisor;
}

function visualIntensity(row: LiveEventRow) {
    if (row.source === 'vercel') {
        return Math.min(
            3,
            Math.max(1, Math.floor(Math.log10(row.eventCount)) + 1),
        );
    }

    return visualValue(row, 3) + 1;
}

function toPublicEvent(row: LiveEventRow): LiveActivityEvent | null {
    const definition = liveEventCatalog[row.type];
    if (!definition || definition.source !== row.source) {
        return null;
    }

    return {
        id: publicEventId(row),
        source: definition.source,
        category: definition.category,
        label: definition.label,
        title: definition.title,
        detail: definition.detail,
        occurredAt: row.occurredAt.toISOString(),
        lane: visualValue(row, 12),
        intensity: visualIntensity(row),
    };
}

async function queryDomainEvents(database: pg.Pool): Promise<LiveEventRow[]> {
    const sourceTypes = domainLiveEventTypeEntries.map((entry) => entry.type);
    const sourceCategories = domainLiveEventTypeEntries.map(
        (entry) => entry.category,
    );
    const result = await database.query<DomainEventRow>(
        `
            with typed_events(type, category) as (
                select * from unnest($2::text[], $3::text[])
            ),
            ranked_events as (
                select
                    events.id,
                    events.type,
                    events.created_at,
                    row_number() over (
                        partition by typed_events.category
                        order by events.created_at desc, events.id desc
                    ) as category_rank
                from events
                inner join typed_events on typed_events.type = events.type
                where events.created_at >= now() - ($1 * interval '1 hour')
            )
            select id, type, created_at
            from ranked_events
            where category_rank <= $4
            order by created_at asc, id asc
        `,
        [LIVE_WINDOW_HOURS, sourceTypes, sourceCategories, EVENTS_PER_CATEGORY],
    );

    return result.rows.map((row) => ({
        id: String(row.id),
        source: 'gredice',
        type: row.type,
        occurredAt: row.created_at,
        eventCount: 1,
    }));
}

function isSystemSource(source: string): source is 'vercel' | 'github' {
    return source === 'vercel' || source === 'github';
}

function configuredSystemSources(): Array<'vercel' | 'github'> {
    const sources: Array<'vercel' | 'github'> = [];

    if (process.env.GREDICE_LIVE_VERCEL_DRAIN_SECRET?.trim()) {
        sources.push('vercel');
    }

    if (process.env.GREDICE_LIVE_GITHUB_WEBHOOK_SECRET?.trim()) {
        sources.push('github');
    }

    return sources;
}

async function querySystemEvents(database: pg.Pool): Promise<LiveEventRow[]> {
    const result = await database.query<SystemEventRow>(
        `
            select id, source, type, occurred_at, event_count
            from (
                select id, source, type, occurred_at, event_count
                from status_live_events
                where occurred_at >= now() - ($1 * interval '1 hour')
                order by occurred_at desc, id desc
                limit $2
            ) as recent_system_events
            order by occurred_at asc, id asc
        `,
        [LIVE_WINDOW_HOURS, SYSTEM_EVENT_LIMIT],
    );

    return result.rows.flatMap((row) =>
        isSystemSource(row.source)
            ? [
                  {
                      id: row.id,
                      source: row.source,
                      type: row.type,
                      occurredAt: row.occurred_at,
                      eventCount: row.event_count,
                  },
              ]
            : [],
    );
}

function reportSourceFailure(source: LiveActivitySource, reason: unknown) {
    console.warn('Unable to load one live activity source.', {
        errorName: reason instanceof Error ? reason.name : 'UnknownError',
        source,
    });
}

async function queryLiveActivitySnapshot(): Promise<LiveActivitySnapshot> {
    const database = getPool();
    if (!database) {
        return unavailableSnapshot();
    }

    recordLiveDatabaseAttempt('snapshot');
    const [domainResult, systemResult] = await Promise.allSettled([
        queryDomainEvents(database),
        querySystemEvents(database),
    ]);
    const connectedSources: LiveActivitySource[] = [];
    const rows: LiveEventRow[] = [];

    if (domainResult.status === 'fulfilled') {
        connectedSources.push('gredice');
        rows.push(...domainResult.value);
    } else {
        reportSourceFailure('gredice', domainResult.reason);
    }

    if (systemResult.status === 'fulfilled') {
        connectedSources.push(...configuredSystemSources());
        rows.push(...systemResult.value);
    } else {
        reportSourceFailure('vercel', systemResult.reason);
        reportSourceFailure('github', systemResult.reason);
    }

    const events = rows
        .map(toPublicEvent)
        .filter((event): event is LiveActivityEvent => event !== null);
    return buildSnapshot(connectedSources, events);
}

function buildSnapshot(
    connectedSources: LiveActivitySource[],
    events: LiveActivityEvent[],
): LiveActivitySnapshot {
    if (connectedSources.length === 0) return unavailableSnapshot();
    events.sort(
        (first, second) =>
            first.occurredAt.localeCompare(second.occurredAt) ||
            first.id.localeCompare(second.id),
    );
    const categoryTotals = emptyCategoryTotals();
    const sourceTotals = emptySourceTotals();

    for (const event of events) {
        categoryTotals[event.category] += 1;
        sourceTotals[event.source] += 1;
    }

    const firstEvent = events[0];
    const lastEvent = events.at(-1);
    const allSourcesConnected = liveActivitySources.every((source) =>
        connectedSources.includes(source),
    );

    return {
        capturedAt: new Date().toISOString(),
        windowStart: firstEvent?.occurredAt ?? null,
        windowEnd: lastEvent?.occurredAt ?? null,
        source: allSourcesConnected ? 'combined-events' : 'domain-events',
        events,
        categoryTotals,
        sourceTotals,
        connectedSources,
    };
}

// Key by UTC hour so the maintenance job and the public feed share one
// PostgreSQL read even when the most recent request arrived late in the hour.
export function getActivityCheckpoint(hour = Math.floor(Date.now() / HOUR_MS)) {
    return unstable_cache(
        queryLiveActivitySnapshot,
        ['status-live-checkpoint-v1', String(hour)],
        { revalidate: 3600 },
    )();
}

export function mergeRecentActivity(
    checkpoint: LiveActivitySnapshot,
    recent: LiveActivityEvent[],
    sources: LiveActivitySource[],
    now: number,
) {
    const since = now - LIVE_WINDOW_HOURS * HOUR_MS;
    const domain: LiveActivityEvent[] = [];
    const system = new Map<string, LiveActivityEvent>();
    for (const event of checkpoint.events) {
        const time = Date.parse(event.occurredAt);
        if (time < since || time > now) continue;
        if (event.source === 'gredice') domain.push(event);
        else system.set(event.id, event);
    }
    for (const event of recent) {
        const time = Date.parse(event.occurredAt);
        if (time < since || time > now) continue;
        // Both stores describe the same minute bucket, including through a
        // commit/ACK retry or rollout. Count the bucket once in the feed.
        const existing = system.get(event.id);
        if (!existing || event.intensity > existing.intensity)
            system.set(event.id, event);
    }
    const newest = Array.from(system.values())
        .sort(
            (a, b) =>
                b.occurredAt.localeCompare(a.occurredAt) ||
                b.id.localeCompare(a.id),
        )
        .slice(0, SYSTEM_EVENT_LIMIT);
    return buildSnapshot(
        Array.from(new Set([...checkpoint.connectedSources, ...sources])),
        [...domain, ...newest],
    );
}

// Keep the two caches independent: Next bypasses a nested unstable_cache.
const getRecentActivity = unstable_cache(
    async () => {
        const buffer = configuredActivityBuffer();
        if (!buffer) throw new Error('Missing activity buffer.');
        return (await buffer.recent())
            .map(toPublicEvent)
            .filter((event): event is LiveActivityEvent => event !== null);
    },
    ['status-live-recent-v1'],
    { revalidate: CACHE_SECONDS },
);

async function getBufferedSnapshot() {
    const now = Date.now();
    const [checkpoint, recent] = await Promise.allSettled([
        getActivityCheckpoint(),
        getRecentActivity(),
    ]);
    if (checkpoint.status === 'rejected')
        reportSourceFailure('gredice', checkpoint.reason);
    if (recent.status === 'rejected')
        reportSourceFailure('vercel', recent.reason);
    return mergeRecentActivity(
        checkpoint.status === 'fulfilled'
            ? checkpoint.value
            : unavailableSnapshot(),
        recent.status === 'fulfilled' ? recent.value : [],
        recent.status === 'fulfilled' ? configuredSystemSources() : [],
        now,
    );
}

const getCachedLiveActivitySnapshot = unstable_cache(
    queryLiveActivitySnapshot,
    ['status-live-activity-v4'],
    { revalidate: CACHE_SECONDS },
);

export async function getLiveActivitySnapshot() {
    return process.env.GREDICE_LIVE_INGEST_MODE?.trim() === 'buffered'
        ? getBufferedSnapshot()
        : getCachedLiveActivitySnapshot();
}
