import { AsyncLocalStorage } from 'node:async_hooks';
import type {
    PgPreparedQuery,
    PreparedQueryConfig,
} from 'drizzle-orm/pg-core/session';

// Only these literals leave the classifier. Never retain a caller's key, even
// for unknown projections, or parse a potentially large JSON key.
function category(key: string) {
    if (key.startsWith('profile:')) return 'profile';
    if (key.startsWith('profile-labels:')) return 'profileLabels';
    if (key.startsWith('users:public-leaderboard:')) return 'leaderboard';
    if (key.startsWith('statistics:plants:')) return 'plantStats';
    if (key.startsWith('garden:')) return 'gardens';
    if (key.startsWith('cms:news-')) return 'news';
    if (key.startsWith('cms:')) return 'cms';
    if (
        key.startsWith('["directory-page",') ||
        key.startsWith('directory-page:')
    )
        return 'directoryPage';
    if (
        /^(?:entities:formatted:|directory-|published-plant-sort-visuals:|www:directory-|\["(?:directory-search|landing-directory)",)/u.test(
            key,
        )
    )
        return 'directory';
    if (/^(?:delivery-slots|pickup-locations:)/u.test(key)) return 'delivery';
    if (
        /^(?:cjenik:|published-price-list|price-history:|anchor-price-inputs:)/u.test(
            key,
        )
    )
        return 'prices';
    if (key.startsWith('community-contributors:')) return 'contributors';
    if (key.startsWith('outlet-public-inventory:')) return 'outlet';
    if (key.startsWith('harvest-trace:')) return 'harvest';
    if (key.startsWith('weather') || key.startsWith('["weather-history-'))
        return 'weather';
    return 'other';
}

export type PublicReadOrigin =
    | 'cold'
    | 'stale'
    | 'unavailable'
    | 'paused'
    | 'bypass';
const activeRead = new AsyncLocalStorage<{ queries: number }>();

// Drizzle has no result cache on storage(). Observe successful executions,
// never preparations or the SQL/parameters. Resolve the scope at execution
// time so reusing a prepared query cannot charge its original caller.
export function trackPublicReadExecution(
    prepared: PgPreparedQuery<PreparedQueryConfig>,
    reusable: boolean,
) {
    try {
        if (!reusable && !activeRead.getStore()) return;
        const execute = prepared.execute.bind(prepared);
        prepared.execute = async (...params) => {
            const result = await execute(...params);
            try {
                const scope = activeRead.getStore();
                if (scope) scope.queries++;
            } catch {
                // Keep the original result even if context lookup fails.
            }
            return result;
        };
    } catch {
        // A driver that disallows wrapping must still execute normally.
    }
}

export type ProfilePayload = {
    scope: 'shared' | 'deployment' | 'instance';
    digest: string;
};

// Keep only SHA-256 payload key digests in this module. Never evict
// and then mistake a forgotten lookup for a first observation.
const profileDeadlines = new Map<string, number | null>();
const maxProfiles = 512;

export function observeProfilePayload(
    { digest }: ProfilePayload,
    ttlMs?: unknown,
) {
    try {
        const previous = profileDeadlines.get(digest);
        if (previous === undefined && profileDeadlines.size >= maxProfiles)
            return 'unknown';
        const now = Date.now();
        // A miss consumes the last deadline. Only a hit with a Redis TTL or
        // a confirmed fill can establish another one.
        profileDeadlines.set(
            digest,
            typeof ttlMs === 'number' && ttlMs >= 0 ? now + ttlMs : null,
        );
        if (previous === undefined) return 'firstSeen';
        if (previous !== null && previous <= now) return 'ttlElapsed';
    } catch {
        // Observation cannot affect acceptance of a payload or a live read.
    }
    return 'unknown';
}

export type ProfileMiss = {
    scope: ProfilePayload['scope'];
    signal:
        | ReturnType<typeof observeProfilePayload>
        | 'oneDayCurrent'
        | 'primaryChanged'
        | 'witnessChanged';
};

function emptyCounts() {
    return { reads: 0, withQueries: 0, completedQueries: 0 };
}
type Counts = ReturnType<typeof emptyCounts>;
function increment(row: Counts, queries: number) {
    row.reads++;
    if (queries) row.withQueries++;
    row.completedQueries += queries;
}

const counts = new Map<string, Counts & { signals?: Record<string, Counts> }>();
const intervalMs = 60_000;
let nextReport = 0;
let nextQueryReport = 0;
let pending = 0;

function record(
    key: string,
    outcome: PublicReadOrigin | 'hit',
    queries: number,
    miss?: ProfileMiss,
) {
    try {
        const bucket = `${category(key)}.${outcome}`;
        let row = counts.get(bucket);
        if (!row) {
            row = emptyCounts();
            counts.set(bucket, row);
        }
        increment(row, queries);
        if (miss) {
            row.signals ??= {};
            const label = `${miss.scope}.${miss.signal}`;
            row.signals[label] ??= emptyCounts();
            increment(row.signals[label], queries);
        }
        pending++;

        // Flush on demand. A hit-only burst cannot spend the budget for
        // verified SQL. No timer, external sink or per-request log on hits.
        if (outcome === 'hit' && pending < 100) return;
        const now = Date.now();
        if (now < nextReport && (!queries || now < nextQueryReport)) return;
        nextReport = now + intervalMs;
        if (queries) nextQueryReport = nextReport;
        const report = Object.fromEntries(counts);
        counts.clear();
        pending = 0;
        console.log('storage.publicRead', JSON.stringify(report));
    } catch {
        // Diagnostics must never turn a hit into a miss or mask a failure.
    }
}

export function recordPublicReadHit(key: string) {
    if (process.env.VERCEL_ENV === 'production') record(key, 'hit', 0);
}

export function runPublicRead<T>(
    key: string,
    outcome: PublicReadOrigin,
    read: () => Promise<T>,
    miss?: ProfileMiss,
) {
    if (process.env.VERCEL_ENV !== 'production') return read();
    const scope = { queries: 0 };
    try {
        // Await inside run, including lazy Drizzle thenables. Nested reads
        // replace the parent scope until they settle.
        return activeRead.run(scope, async () => {
            try {
                return await read();
            } finally {
                record(key, outcome, scope.queries, miss);
            }
        });
    } catch {
        // Only synchronous scope setup can throw here. The async function
        // above always returns a promise, including when read itself throws.
        return read();
    }
}
