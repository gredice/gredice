import { createHash, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { SettingsKeys, settings } from '../schema/settingsSchema';
import type { storage } from '../storage';
import { installPublicLegacyWriterGuard } from './publicLegacyWriterGuard';
import type { PreviewWriteScope } from './publicPreviewScopes';
import {
    describeMiss,
    directoryFamily,
    type ObservedPayload,
    observePayload,
    type PublicReadMiss,
    type PublicReadOrigin,
    recordPublicReadHit,
    runPublicRead,
} from './publicReadDiagnostics';
import { publicReadCacheActivationLock } from './publicReadMaintenance';
import {
    isSharedPublicProjection,
    publicProfileId,
    publicReadDependencies,
} from './publicReadProjections';
import { trackedPublicTables } from './publicReadTables';
import { profileBucket, type UserWriteScope } from './publicUserScopes';
import { redisFailFastClient } from './redisCache';
import {
    decodeRedisCacheValue,
    encodeRedisCacheValue,
    type RedisCacheEnvelope,
} from './redisCacheCodec';

const daySeconds = 86_400;
const redisLimit = 512 * 1024;
// One compressed, published catalogue per module. A caller always rechecks
// both Redis versions, even for this overflow slot. Never retain live objects.
let overflow:
    | {
          payload: string;
          revision: string;
          witnessRevision: string;
          expires: number;
          data: RedisCacheEnvelope;
      }
    | undefined;
export const publicProfileDataTtlSeconds = 7 * daySeconds;
const stores = ['gredice', 'plants'] as const;
function client(name: (typeof stores)[number]) {
    if (
        process.env.TEST_ENV === '1' &&
        process.env.GREDICE_TEST_PUBLIC_CACHE !== '1'
    )
        return null;
    return redisFailFastClient(name, { timeoutMs: 2000 });
}

/** Shared by deployments that read and write the same physical database. */
export function publicReadDatabaseIdentity() {
    const connection = process.env.POSTGRES_URL;
    if (!connection) return null;
    const url = new URL(connection);
    const database =
        url.hostname.replace(/-pooler\./, '.') +
        ':' +
        (url.port || '5432') +
        url.pathname;
    return createHash('sha256').update(database).digest('hex');
}

// Loss of either control hash disables all versioned reads, even if a cached
// payload has survived eviction. Redis Cluster routes all keys to one slot.
function controlKey() {
    const database = publicReadDatabaseIdentity();
    return database ? `public-read:v2:{${database}}` : null;
}

// Bump for incompatible codec/Redis payload changes. Never split the control
// hash by format: writers must invalidate old builds and rollbacks too.
const payloadFormat = 1;

// Missing deployment metadata must not turn every unknown build into the
// same "local" build. Limit those hits to this module instance.
let localBuild: string | undefined;
function buildIdentity(deployment?: string, commit?: string) {
    if (deployment || commit) return [deployment, commit];
    localBuild ??= randomUUID();
    return localBuild;
}

function payloadKey(control: string, key: string, deps: string, ttl: number) {
    const environment = process.env.VERCEL_ENV || 'local';
    const deployment = process.env.VERCEL_DEPLOYMENT_ID;
    const commit = process.env.VERCEL_GIT_COMMIT_SHA;
    // WWW static builds can have the Vercel marker without Git metadata.
    const shared =
        environment === 'production' &&
        (deployment || commit || process.env.VERCEL === '1') &&
        isSharedPublicProjection(key, deps);
    const scope = shared ? 'shared' : buildIdentity(deployment, commit);
    function forTtl(seconds: number) {
        const hash = createHash('sha256')
            .update(JSON.stringify([environment, scope, key, deps, seconds]))
            .digest('hex');
        return `${control}:payload:v${payloadFormat}:${hash}`;
    }
    const payload = forTtl(ttl);
    const family = key.startsWith('profile:')
        ? 'profile'
        : key === 'users:public-leaderboard:v1'
          ? 'leaderboard'
          : directoryFamily(key)
            ? 'directory'
            : undefined;
    if (environment !== 'production' || !family) return { payload };
    const observed: ObservedPayload = {
        family,
        // Include database and format in the fingerprint without retaining keys.
        digest: createHash('sha256').update(payload).digest('hex'),
        scope: shared
            ? 'shared'
            : deployment || commit
              ? 'deployment'
              : 'instance',
    };
    return {
        payload,
        observed,
        oneDay:
            family === 'profile' &&
            shared &&
            ttl === publicProfileDataTtlSeconds
                ? forTtl(daySeconds)
                : undefined,
    };
}

// rev:users and rev:garden_previews stay opaque and unique for legacy readers and
// aggregates. Scoped revisions carry forward the last broad revision in
// the same field. A legacy writer replaces it with a fresh UUID, which
// automatically invalidates every profile, even between two scoped writes.
const broadRevision = `
local function broad(revision)
    return string.match(revision, '^p2:([^:]+):[^:]+$') or revision
end
`;

const version =
    broadRevision +
    `
local function version()
    local fields = {'epoch'}
    local profileIndex, previewIndex, bucket, scopePreviews
    for _, t in ipairs(cjson.decode(ARGV[1])) do
        if string.sub(t, 1, 6) == 'users:' then
            scopePreviews = string.sub(t, 1, 9) == 'users:v3:'
            bucket = string.sub(t, scopePreviews and 10 or 7)
            profileIndex, t = #fields + 2, 'users'
        elseif t == 'garden_previews' then
            previewIndex = #fields + 2
        end
        table.insert(fields, 'pending:' .. t)
        table.insert(fields, 'rev:' .. t)
    end
    local last = #fields
    if bucket then table.insert(fields, 'profile:' .. bucket) end
    if scopePreviews then table.insert(fields, 'preview:' .. bucket) end
    local values = redis.call('HMGET', KEYS[1], unpack(fields))
    if not values[1] then return nil end
    local revisions = {values[1]}
    for i = 2, last, 2 do
        if values[i] then return false end
        local revision = values[i + 1] or '-'
        if profileIndex == i + 1 then
            revision = broad(revision) .. '.' .. (values[last + 1] or '-')
        elseif scopePreviews and previewIndex == i + 1 then
            revision = broad(revision) .. '.' .. (values[last + 2] or '-')
        end
        table.insert(revisions, revision)
    end
    return table.concat(revisions, '/')
end
`;

// EVAL with a write, never EVAL_RO/replica GET. A read-only replica must
// redirect to the primary or reject the probe, which falls back to Postgres.
// Trim the Lua indentation once to keep even the diagnostic probes compact.
const probeVersion =
    version.replace(/^ +/gmu, '') +
    `
redis.call('HSETNX', KEYS[1], 'format', '1')
local v = version()
if v == nil then return {'paused'} end
if not v then return {} end
if not KEYS[2] then return {v} end
local payload = redis.call('HMGET', KEYS[2], 'version', 'witness', 'data')
`;
// Only for the profile and leaderboard. Bit zero denotes the epoch, followed
// by the sorted dependencies. Never transfer an old revision vector or data
// on a mismatch. Even the legacy profile fits in four hexadecimal digits.
const identifyChanges = `
if payload[1] and payload[1] ~= v then
    local old = string.gmatch(payload[1], '[^/]+')
    local mask,bit = 0,1
    for part in string.gmatch(v,'[^/]+') do
        if bit > 32768 then return {v,'stale'} end
        if part ~= old() then mask = mask + bit end
        bit = bit * 2
    end
    return {v,string.format('s%x',mask)}
end
`.replace(/^ +/gmu, '');
const probeResult = `
if payload[1] then return {v, payload[2], payload[3]} end
return {v}
`;
const probe =
    probeVersion +
    "if payload[1] and payload[1] ~= v then return {v, 'stale'} end\n" +
    probeResult;
const leaderboardProbe = probeVersion + identifyChanges + probeResult;
// The optional third key shares the control hash slot. Check only its
// metadata on a cold lookup. Never fetch its data or use it for a hit.
const profileProbe =
    probeVersion +
    identifyChanges +
    `
if payload[1] then
    local ttl = redis.pcall('PTTL', KEYS[2])
    if type(ttl) ~= 'number' then ttl = -1 end
    return {v, payload[2], payload[3], ttl}
end
if KEYS[3] then
    local old = redis.pcall('HMGET', KEYS[3], 'version', 'witness')
    if old[1] == v and old[2] and redis.pcall('HEXISTS', KEYS[3], 'data') == 1 then
        return {v, 'oneDay', old[2]}
    end
end
return {v}
`;
const fill =
    version +
    `
if version() ~= ARGV[2] then return 0 end
redis.call('HSET', KEYS[2], 'version', ARGV[2], 'witness', ARGV[3], 'data', ARGV[4])
return redis.call('EXPIRE', KEYS[2], ARGV[5])
`;

/** One per call. This describes the lookup, independent of any later fill. */
export type PublicReadCacheObservation = {
    outcome: 'hit' | 'miss' | 'fallback';
};

export async function publicReadCached<T>(
    key: string,
    read: () => Promise<T>,
    tables: readonly string[],
    ttlSeconds = daySeconds,
    whilePaused = read,
    observation?: PublicReadCacheObservation,
): Promise<T> {
    if (observation) observation.outcome = 'fallback';
    const redis = client('gredice');
    const witness = client('plants');
    const control = controlKey();
    if (!control || (!redis && !witness))
        return runPublicRead(key, 'unavailable', whilePaused);
    if (!redis || !witness) return runPublicRead(key, 'unavailable', read);
    if (
        !tables.length ||
        !Number.isFinite(ttlSeconds) ||
        ttlSeconds < 1 ||
        tables.some((table) => !trackedPublicTables.has(table))
    )
        return runPublicRead(key, 'bypass', read);
    const deps = publicReadDependencies(tables);
    const profileId = publicProfileId(key, deps);
    // Only the reviewed v3 data projection can opt into longer retention.
    // The effective TTL separates these payloads from previous builds.
    const scopedProfile = profileId && key.startsWith('profile:v3:');
    const ttl = Math.min(
        scopedProfile ? publicProfileDataTtlSeconds : daySeconds,
        Math.floor(ttlSeconds),
    );
    const { payload, observed, oneDay } = payloadKey(control, key, deps, ttl);
    const profile = observed?.family === 'profile';
    const directory = observed?.family === 'directory';
    const catalogue =
        directory &&
        observed.scope === 'shared' &&
        key.startsWith('entities:formatted:');
    const scopes = profileId
        ? publicReadDependencies(
              tables.map((table) =>
                  table === 'users'
                      ? `users:${scopedProfile ? 'v3:' : ''}${profileBucket(profileId)}`
                      : table,
              ),
          )
        : deps;
    let revision: string | undefined;
    let witnessRevision: string | undefined;
    let origin: PublicReadOrigin = 'unavailable';
    let miss: PublicReadMiss | undefined;
    try {
        const [result, secondary] = await Promise.all([
            redis.eval<string[], unknown[]>(
                profile
                    ? profileProbe
                    : observed?.family === 'leaderboard'
                      ? leaderboardProbe
                      : probe,
                oneDay ? [control, payload, oneDay] : [control, payload],
                [scopes],
            ),
            witness.eval<string[], unknown[]>(probe, [control], [scopes]),
        ]);
        if (result[0] === 'paused' && secondary[0] === 'paused')
            return runPublicRead(key, 'paused', whilePaused);
        if (
            typeof result[0] === 'string' &&
            typeof secondary[0] === 'string' &&
            result[0].includes('/') &&
            secondary[0].includes('/') &&
            result[0].split('/')[0] === secondary[0].split('/')[0]
        ) {
            revision = result[0];
            witnessRevision = secondary[0];
            if (
                (result.length === 3 || (profile && result.length === 4)) &&
                result[1] === witnessRevision
            ) {
                const decoded = decodeRedisCacheValue(
                    typeof result[2] === 'string'
                        ? JSON.parse(result[2])
                        : result[2],
                );
                if (decoded.hit) {
                    if (observation) observation.outcome = 'hit';
                    if (profile) observePayload(observed, result[3]);
                    if (directory) observePayload(observed, 'hit');
                    recordPublicReadHit(key);
                    return decoded.value as T;
                }
            } else {
                // Both witnesses are current, but the payload is absent or stale.
                origin =
                    result.length === 1 ||
                    (oneDay && result.length === 3 && result[1] === 'oneDay')
                        ? 'cold'
                        : 'stale';
                // Only an empty lookup can use the overflow slot. Reject stale
                // Redis records and require both versions on every hit.
                if (
                    catalogue &&
                    result.length === 1 &&
                    secondary.length === 1 &&
                    overflow?.payload === payload &&
                    overflow.revision === revision &&
                    overflow.witnessRevision === witnessRevision &&
                    Date.now() < overflow.expires
                ) {
                    const decoded = decodeRedisCacheValue(overflow.data);
                    if (decoded.hit) {
                        if (observation) observation.outcome = 'hit';
                        recordPublicReadHit(key);
                        return decoded.value as T;
                    }
                }
                if (observed)
                    miss = describeMiss(
                        observed,
                        origin,
                        result,
                        witnessRevision,
                        tables,
                    );
                if (observation) observation.outcome = 'miss';
            }
        }
    } catch {
        /* Missing either witness makes the live read authoritative. */
    }
    if (!revision || !witnessRevision) return runPublicRead(key, origin, read);
    const current = revision;
    const currentWitness = witnessRevision;
    const loadAndFill = async () => {
        const value = await read();
        if (value === undefined || value === null) return value;
        try {
            const {
                cacheValue: data,
                encoding,
                storedBytes,
            } = encodeRedisCacheValue(value, {
                maxStoredBytes: catalogue ? 2 * redisLimit : redisLimit,
                compressAboveBytes: directory ? 64 * 1024 : undefined,
            });
            if (!data || storedBytes === null || storedBytes > redisLimit) {
                if (directory && miss) {
                    miss.fill = 'overflow';
                    if (
                        catalogue &&
                        origin === 'cold' &&
                        data &&
                        encoding === 'brotli'
                    ) {
                        overflow = {
                            payload,
                            revision: current,
                            witnessRevision: currentWitness,
                            expires: Date.now() + ttl * 1000,
                            data,
                        };
                        miss.fill = 'local';
                    }
                }
                return value;
            }
            // Align new plant counts with hourly maintenance. Keep the
            // full day in the payload key so all readers find the fill.
            const expirySeconds =
                key === 'statistics:plants:v1' &&
                ttlSeconds === daySeconds &&
                isSharedPublicProjection(key, deps)
                    ? daySeconds - Math.ceil((Date.now() % 3_600_000) / 1000)
                    : ttl;
            const filled = await redis.eval(
                fill,
                [control, payload],
                [
                    scopes,
                    current,
                    currentWitness,
                    JSON.stringify(data),
                    expirySeconds,
                ],
            );
            if (observed && observed.family !== 'leaderboard' && filled === 1)
                observePayload(observed, expirySeconds * 1000);
            if (directory && miss)
                miss.fill = filled === 1 ? 'stored' : 'raced';
        } catch {
            if (directory && miss) miss.fill = 'failed';
            /* The successful live result is still usable. */
        }
        return value;
    };
    return runPublicRead(key, origin, loadAndFill, miss);
}

const begin = `
local epochs = {}
for _, field in ipairs({'epoch','staged','previous'}) do
    local epoch = redis.call('HGET',KEYS[1],field)
    if epoch and epoch ~= '' then table.insert(epochs,epoch) end
end
if #epochs == 0 then return epochs end
for _, t in ipairs(cjson.decode(ARGV[1])) do
    if redis.call('HSETNX', KEYS[1], 'writer:' .. t .. ':' .. ARGV[2], 1) == 1 then
        redis.call('HINCRBY', KEYS[1], 'pending:' .. t, 1)
        -- Scoped writes keep every reader (including old builds) fenced
        -- until the affected rows and commit are known.
        if t ~= ARGV[3] then
            redis.call('HSET', KEYS[1], 'rev:' .. t, ARGV[2])
        end
    end
end
return epochs
`;
const finish =
    broadRevision +
    `
-- Advance both revisions before removing the pending mark. Never restore
-- a snapshot from begin: intervening writers may have changed either one.
local function advance(t, prefix, buckets)
    if redis.call('HEXISTS', KEYS[1], 'writer:' .. t .. ':' .. ARGV[2]) == 0 then return end
    local field = 'rev:' .. t
    if buckets == 'all' then
        redis.call('HSET', KEYS[1], field, ARGV[2])
    elseif #buckets > 0 then
        local previous = redis.call('HGET', KEYS[1], field) or '-'
        redis.call('HSET', KEYS[1], field, 'p2:' .. broad(previous) .. ':' .. ARGV[2])
        for _, bucket in ipairs(buckets) do
            redis.call('HSET', KEYS[1], prefix .. bucket, ARGV[2])
        end
    end
end
if ARGV[3] then
    local scopes = cjson.decode(ARGV[3])
    if scopes.user then advance('users', 'profile:', {scopes.user}) end
    if scopes.previews then advance('garden_previews', 'preview:', scopes.previews) end
end
for _, t in ipairs(cjson.decode(ARGV[1])) do
    if redis.call('HDEL', KEYS[1], 'writer:' .. t .. ':' .. ARGV[2]) == 1 then
        if redis.call('HINCRBY', KEYS[1], 'pending:' .. t, -1) == 0 then
            redis.call('HDEL', KEYS[1], 'pending:' .. t)
        end
    end
end
return 1
`;

export function publicWriteFence() {
    const id = randomUUID();
    let userBucket: string | undefined;
    let preview: PreviewWriteScope | undefined;
    const fenced = new Set<string>();
    const pending = new Map<string, Promise<string[]>>();
    async function epochs(tables: string[]) {
        const acquired = await Promise.all(
            tables.map((table) => pending.get(table)),
        );
        return (acquired[0] ?? []).filter((epoch) =>
            acquired.every((values) => values?.includes(epoch)),
        );
    }
    return {
        epochs,
        async before(
            tables: string[],
            userScope?: UserWriteScope,
            previewScope?: PreviewWriteScope,
        ) {
            const control = controlKey();
            if (!control) return false;
            const missing = tables.filter((t) => !pending.has(t));
            // A second preview statement (including a nested savepoint)
            // makes the whole transaction broad, regardless of completion order.
            if (preview && tables.includes('garden_previews')) preview = {};
            if (missing.length) {
                if (userScope) userBucket = userScope.bucket;
                if (previewScope && missing.includes('garden_previews'))
                    preview = previewScope;
                const deferred = userScope
                    ? 'users'
                    : previewScope
                      ? 'garden_previews'
                      : undefined;
                const marks = stores.map(async (store) => {
                    const redis = client(store);
                    if (!redis) return [];
                    try {
                        const epochs = await redis.eval<string[], string[]>(
                            begin,
                            [control],
                            [
                                JSON.stringify(missing),
                                id,
                                ...(deferred ? [deferred] : []),
                            ],
                        );
                        return epochs;
                    } catch {
                        return [];
                    }
                });
                // Reads require both revisions. A single witnessed pre-write
                // invalidation is enough, even when parallel writers use different stores.
                const marked = Promise.all(marks).then((results) => {
                    // With disjoint witnesses a probe can straddle the preview
                    // mark on one store and a new membership on the other.
                    // Require both preview marks before narrowing the member set.
                    if (
                        previewScope &&
                        results.some((epochs) => !epochs.length)
                    )
                        preview = {};
                    return [...new Set(results.flat())];
                });
                for (const t of missing) {
                    pending.set(t, marked);
                    fenced.add(t);
                }
            }
            return (await epochs(tables)).length > 0;
        },
        async finish(commit?: { value: unknown }) {
            if (!fenced.size) return;
            const result = commit?.value;
            const zeroRows =
                userBucket &&
                typeof result === 'object' &&
                result !== null &&
                'rowCount' in result &&
                result.rowCount === 0;
            const bucket = commit && !zeroRows ? userBucket : undefined;
            const previews =
                commit && preview ? (preview.buckets ?? 'all') : undefined;
            const scopes =
                bucket || previews
                    ? JSON.stringify({ user: bucket, previews })
                    : undefined;
            const control = controlKey();
            if (!control) return;
            await Promise.all(
                stores.map(async (store) => {
                    const redis = client(store);
                    if (!redis) return;
                    try {
                        await redis.eval(
                            finish,
                            [control],
                            [
                                JSON.stringify([...fenced]),
                                id,
                                ...(scopes ? [scopes] : []),
                            ],
                        );
                    } catch {
                        // Unknown completion of this command cannot make a partial
                        // fill current. Its bounded set of tables keeps reading live.
                        console.warn(
                            'Public cache writer fence cleanup unavailable',
                            { store },
                        );
                    }
                }),
            );
        },
    };
}

const activationSetting = SettingsKeys.PublicReadCache;
type Database = ReturnType<typeof storage>;

/** The caller holds the shared activation lock in the mutating transaction. */
export async function allowUnfencedPublicWrite(tx: Database) {
    const [active] = await tx
        .select({ key: settings.key })
        .from(settings)
        .where(eq(settings.key, activationSetting));
    if (active)
        throw new Error(
            'Public write cannot proceed without its active cache fence.',
        );
}

// Reserve an administration revision in each store while holding the database
// lock. A timed-out REST request can arrive after a later pause/enable, or
// after control-hash eviction. Only the current revision and incarnation can
// change activation. PostgreSQL restore and transaction ID wrap do not matter.
const reserveControl = `
redis.call('HSETNX', KEYS[1], 'incarnation',ARGV[1])
local revision = redis.call('HINCRBY',KEYS[1],'admin',1)
return {redis.call('HGET',KEYS[1],'incarnation'), tostring(revision)}
`;
const changeControl = `
if redis.call('HGET', KEYS[1], 'incarnation') ~= ARGV[1] or
    redis.call('HGET', KEYS[1], 'admin') ~= ARGV[2] then return 0 end
if ARGV[3] == 'recover' and redis.call('HEXISTS',KEYS[1],'epoch') == 1 then
    return redis.error_reply('Pause before recovery')
end
if ARGV[3] == 'recover' then redis.call('DEL',KEYS[1]) end
redis.call('HSET', KEYS[1], 'incarnation',ARGV[1], 'admin',ARGV[2])
if ARGV[3] == 'stage' then
    redis.call('HSET',KEYS[1],'staged',ARGV[4],'previous',ARGV[5])
elseif ARGV[3] == 'enable' then
    redis.call('HSET',KEYS[1],'epoch',ARGV[4])
    redis.call('HDEL',KEYS[1],'staged','previous')
else redis.call('HDEL',KEYS[1],'epoch','staged','previous') end
return 1
`;

async function changeWitness(
    redis: ReturnType<typeof client>,
    control: string,
    action: 'stage' | 'enable' | 'pause' | 'recover',
    epoch = '',
    previous = '',
) {
    if (!redis) throw new Error('Redis witness unavailable.');
    const [incarnation, revision] = await redis.eval<
        string[],
        [string, string]
    >(reserveControl, [control], [randomUUID()]);
    if (
        (await redis.eval(
            changeControl,
            [control],
            [incarnation, revision, action, epoch, previous],
        )) !== 1
    )
        throw new Error('Public cache control changed during administration.');
}

export async function managePublicReadCache(
    action: 'status' | 'enable' | 'pause' | 'recover',
) {
    const control = controlKey();
    if (!control)
        throw new Error(
            'Public cache management requires database configuration.',
        );
    const witnesses = stores.map((name) => ({ name, redis: client(name) }));
    if (action !== 'status' && witnesses.some(({ redis }) => !redis))
        throw new Error(
            'Configure both Gredice and Plants Redis witnesses before cache management.',
        );
    if (
        action === 'enable' &&
        process.env.GREDICE_SILO_KV_REST_API_URL?.replace(/\/+$/, '') ===
            process.env.PLANTS_SILO_KV_REST_API_URL?.replace(/\/+$/, '')
    )
        throw new Error(
            'Public cache witnesses must use two independent stores.',
        );
    const { storage } = await import('../storage');
    const lock = async (tx: Database) => {
        const [result] = await tx
            .select({
                locked: sql<boolean>`pg_try_advisory_xact_lock(${publicReadCacheActivationLock}::bigint)`,
            })
            .from(sql`(values (1)) as singleton(n)`);
        if (!result?.locked)
            throw new Error(
                'Public cache maintenance is busy. Retry when the active writer has finished.',
            );
    };
    if (action === 'enable') {
        const primary = client('gredice');
        const secondary = client('plants');
        if (!primary || !secondary)
            throw new Error('Both cache witnesses are required.');
        // Verify distinct backing stores even when two REST endpoint URLs alias
        // the same database. This short-lived random probe has no user data.
        const identityProbe = `${control}:identity:${randomUUID()}`;
        await primary.set(identityProbe, '1', { ex: 60 });
        try {
            const duplicate = await secondary.eval(
                "redis.call('HSETNX',KEYS[1],'format','1') return redis.call('EXISTS',KEYS[2])",
                [control, identityProbe],
                [],
            );
            if (duplicate === 1)
                throw new Error(
                    'Public cache witnesses point to the same Redis database.',
                );
        } finally {
            await primary.del(identityProbe);
        }
        const epoch = randomUUID();
        // Commit fail-closed writer protection before any readers can see the
        // epoch. Concurrent management operations use the same advisory lock.
        await storage().transaction(async (tx) => {
            await lock(tx);
            const [existing] = await tx
                .select({ value: settings.value })
                .from(settings)
                .where(eq(settings.key, activationSetting));
            const previous =
                existing && 'publicReadCacheEpoch' in existing.value
                    ? existing.value.publicReadCacheEpoch
                    : '';
            // Prepare writes in both stores first. If activation stops after
            // the SQL commit, either witness can still authorize business writes.
            // Keep the previous DB epoch usable if this transaction rolls back.
            const staged = await Promise.allSettled(
                witnesses.map(({ redis }) =>
                    changeWitness(redis, control, 'stage', epoch, previous),
                ),
            );
            if (staged.some((r) => r.status === 'rejected'))
                throw new Error(
                    'Public cache needs two reachable witnesses before activating writer protection.',
                );
            await installPublicLegacyWriterGuard(tx, epoch);
            await tx
                .insert(settings)
                .values({
                    key: activationSetting,
                    value: { publicReadCacheEpoch: epoch },
                })
                .onConflictDoUpdate({
                    target: settings.key,
                    set: { value: { publicReadCacheEpoch: epoch } },
                });
        });
        await storage().transaction(async (tx) => {
            await lock(tx);
            const [state] = await tx
                .select({ value: settings.value })
                .from(settings)
                .where(eq(settings.key, activationSetting));
            if (
                !state ||
                !('publicReadCacheEpoch' in state.value) ||
                state.value.publicReadCacheEpoch !== epoch
            )
                throw new Error('Public cache activation was superseded.');
            const results = await Promise.allSettled(
                witnesses.map(({ redis }) =>
                    changeWitness(redis, control, action, epoch),
                ),
            );
            if (results.some((r) => r.status === 'rejected'))
                throw new Error(
                    'Public cache activation requires both witnesses. Writer protection remains active.',
                );
        });
    } else if (action === 'pause' || action === 'recover') {
        await storage().transaction(async (tx) => {
            await lock(tx);
            if (action === 'recover') {
                const [active] = await tx
                    .select({ key: settings.key })
                    .from(settings)
                    .where(eq(settings.key, activationSetting));
                if (active)
                    throw new Error(
                        'Pause writer protection before recovering public cache fences.',
                    );
            }
            const results = await Promise.allSettled(
                witnesses.map(({ redis }) =>
                    changeWitness(redis, control, action),
                ),
            );
            // One paused witness stops every cache hit. Clearing orphan fences
            // is exceptional and must finish in both stores.
            if (
                results.every((r) => r.status === 'rejected') ||
                (action === 'recover' &&
                    results.some((r) => r.status === 'rejected'))
            )
                throw new Error(
                    'Public cache management could not reach the required witnesses.',
                );
            await installPublicLegacyWriterGuard(tx, null);
            await tx
                .delete(settings)
                .where(eq(settings.key, activationSetting));
        });
    }
    const [dbState] = await storage()
        .select({ value: settings.value })
        .from(settings)
        .where(eq(settings.key, activationSetting));
    const epoch =
        dbState && 'publicReadCacheEpoch' in dbState.value
            ? dbState.value.publicReadCacheEpoch
            : undefined;
    const state = await Promise.all(
        witnesses.map(async ({ name, redis }) => {
            if (redis) {
                try {
                    const values = await redis.eval<[], (string | number)[]>(
                        `
                    redis.call('HSETNX', KEYS[1], 'format', '1')
                    local result = {redis.call('HGET',KEYS[1],'epoch') or '-', redis.call('HGET',KEYS[1],'staged') or '-', redis.call('HGET',KEYS[1],'previous') or '-'}
                    for _, field in ipairs(redis.call('HKEYS',KEYS[1])) do
                        if string.sub(field,1,8) == 'pending:' then
                            table.insert(result,string.sub(field,9))
                            table.insert(result,tonumber(redis.call('HGET',KEYS[1],field)))
                        end
                    end
                    return result`,
                        [control],
                        [],
                    );
                    const pendingWriters = Object.fromEntries(
                        Array.from(
                            { length: (values.length - 3) / 2 },
                            (_, i) => [values[i * 2 + 3], values[i * 2 + 4]],
                        ),
                    );
                    return {
                        name,
                        reachable: true,
                        hasEpoch: values[0] !== '-',
                        canFenceCurrent:
                            epoch !== undefined &&
                            values.slice(0, 3).includes(epoch),
                        current: epoch !== undefined && values[0] === epoch,
                        pendingWriters,
                    };
                } catch {
                    /* Include partial availability in the operational readback. */
                }
            }
            return {
                name,
                reachable: false,
                hasEpoch: null,
                canFenceCurrent: false,
                current: false,
                pendingWriters: null,
            };
        }),
    );
    return {
        enabled: state.every((s) => s.current),
        writerProtection: Boolean(dbState),
        witnesses: state,
    };
}
