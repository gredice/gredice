import 'server-only';

import { toPublicEvent } from '@gredice/js/liveActivity';
import { unstable_cache } from 'next/cache';
import { configuredActivityBuffer } from './activityBuffer';
import { readAzureDomain } from './azureDomainActivity';
import { readAzureSystem } from './azureSystemActivity';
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

function reportSourceFailure(source: LiveActivitySource, reason: unknown) {
    console.warn('Unable to load one live activity source.', {
        errorName: reason instanceof Error ? reason.name : 'UnknownError',
        source,
    });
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
    ['status-live-azure-v1', 'published'],
    { revalidate: CACHE_SECONDS },
);

export async function getLiveActivitySnapshot() {
    const now = Date.now();
    const [checkpoint, recent] = await Promise.allSettled([
        getAzureCheckpoint(),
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
