import 'server-only';

import {
    domainLiveEventTypeEntries,
    type LiveEventRow,
    toPublicEvent,
} from '@gredice/js/liveActivity';
import { unstable_cache } from 'next/cache';
import type pg from 'pg';
import { configuredActivityBuffer } from './activityBuffer';
import { EVENTS_PER_CATEGORY, readAzureDomain } from './azureDomainActivity';
import { readAzureSystem } from './azureSystemActivity';
import {
    createLiveActivityPool,
    recordLiveDatabaseAttempt,
} from './createLiveActivityPool';
import { liveStorage } from './liveStorage';
import { liveTables } from './liveTables';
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

export async function queryDomainEvents(
    cutoff = new Date(),
): Promise<LiveEventRow[]> {
    const database = getPool();
    if (!database) throw new Error('Missing live domain reader.');
    const sourceTypes = domainLiveEventTypeEntries.map((entry) => entry.type);
    const sourceCategories = domainLiveEventTypeEntries.map(
        (entry) => entry.category,
    );
    recordLiveDatabaseAttempt('domain');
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
                where events.created_at >= $5::timestamptz - ($1 * interval '1 hour')
                    and events.created_at <= $5::timestamptz
            )
            select id, type, created_at
            from ranked_events
            where category_rank <= $4
            order by created_at asc, id asc
        `,
        [
            LIVE_WINDOW_HOURS,
            sourceTypes,
            sourceCategories,
            EVENTS_PER_CATEGORY,
            cutoff,
        ],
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
    recordLiveDatabaseAttempt('system');
    const result = await database.query<SystemEventRow>(
        `
            select id, source, type, occurred_at, event_count
            from (
                select id, source, type, occurred_at, event_count
                from status_live_events
                where occurred_at >= now() - ($1 * interval '1 hour')
                    and occurred_at <= now()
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

    const [domainResult, systemResult] = await Promise.allSettled([
        queryDomainEvents(),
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

const getAzureCheckpoint = unstable_cache(
    async () => {
        const { system, domain } = liveTables('reader');
        const now = Date.now();
        const [snapshot, pulses] = await Promise.allSettled([
            readAzureDomain(domain, now),
            readAzureSystem(system, now),
        ]);
        const sources: LiveActivitySource[] = [];
        const events: LiveActivityEvent[] = [];
        if (snapshot.status === 'fulfilled') {
            sources.push('gredice');
            events.push(...snapshot.value);
        } else reportSourceFailure('gredice', snapshot.reason);
        if (pulses.status === 'fulfilled') {
            sources.push(...configuredSystemSources());
            for (const pulse of pulses.value) {
                const event = toPublicEvent(pulse);
                if (event) events.push(event);
            }
        } else reportSourceFailure('vercel', pulses.reason);
        return buildSnapshot(sources, events);
    },
    [
        'status-live-azure-v1',
        process.env.STATUS_DOMAIN_READ === 'published' ? 'published' : 'hourly',
    ],
    { revalidate: CACHE_SECONDS },
);

async function getBufferedSnapshot(azure: boolean) {
    const now = Date.now();
    const [checkpoint, recent] = await Promise.allSettled([
        azure ? getAzureCheckpoint() : getActivityCheckpoint(),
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
    try {
        const storage = liveStorage();
        return storage.buffered
            ? getBufferedSnapshot(storage.readAzure)
            : getCachedLiveActivitySnapshot();
    } catch {
        return unavailableSnapshot();
    }
}
