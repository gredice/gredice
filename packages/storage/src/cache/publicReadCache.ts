import { createHash, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { SettingsKeys, settings } from '../schema/settingsSchema';
import type { storage } from '../storage';
import { trackedPublicTables } from './publicReadTables';
import { redisFailFastClient } from './redisCache';
import {
    decodeRedisCacheValue,
    encodeRedisCacheValue,
} from './redisCacheCodec';

const daySeconds = 86_400;
const client = () =>
    process.env.TEST_ENV === '1' &&
    process.env.GREDICE_TEST_PUBLIC_CACHE !== '1'
        ? null
        : redisFailFastClient('gredice', { timeoutMs: 2000 });

// One hash owns activation, revisions and open-writer markers. Loss of the
// control hash disables all reads, even if an old payload survives eviction.
function controlKey() {
    const connection = process.env.POSTGRES_URL;
    if (!connection) return null;
    const url = new URL(connection);
    const database =
        url.hostname.replace(/-pooler\./, '.') +
        ':' +
        (url.port || '5432') +
        url.pathname;
    return (
        'public-read:v1:{' +
        createHash('sha256').update(database).digest('hex') +
        '}'
    );
}

const version = `
local function version()
    local epoch = redis.call('HGET', KEYS[1], 'epoch')
    if not epoch then return false end
    local revisions = {epoch}
    for _, t in ipairs(cjson.decode(ARGV[1])) do
        if redis.call('HEXISTS', KEYS[1], 'pending:' .. t) == 1 then return false end
        table.insert(revisions, redis.call('HGET', KEYS[1], 'rev:' .. t) or '-')
    end
    return table.concat(revisions, '/')
end
`;

const probe =
    version +
    `
-- EVAL with a write, never EVAL_RO/replica GET. A read-only replica must
-- redirect to the primary or reject the probe, which falls back to Postgres.
redis.call('HSETNX', KEYS[1], 'format', '1')
if not redis.call('HGET', KEYS[1], 'epoch') then return {'paused'} end
local v = version()
if not v then return {} end
if redis.call('HGET', KEYS[2], 'version') == v then
    return {v, redis.call('HGET', KEYS[2], 'data')}
end
return {v}
`;
const fill =
    version +
    `
if version() ~= ARGV[2] then return 0 end
redis.call('HSET', KEYS[2], 'version', ARGV[2], 'data', ARGV[3])
return redis.call('EXPIRE', KEYS[2], ARGV[4])
`;

export async function publicReadCached<T>(
    key: string,
    read: () => Promise<T>,
    tables: readonly string[],
    ttlSeconds = daySeconds,
    whilePaused = read,
): Promise<T> {
    const redis = client();
    const control = controlKey();
    if (!redis || !control) return whilePaused();
    if (
        !tables.length ||
        !Number.isFinite(ttlSeconds) ||
        ttlSeconds < 1 ||
        tables.some((table) => !trackedPublicTables.has(table))
    )
        return read();
    const deps = JSON.stringify([...new Set(tables)].sort());
    // Even if Preview points at production data it never supplies a production
    // payload. The shared write fence still follows the physical database.
    const build =
        process.env.VERCEL_GIT_COMMIT_SHA ||
        process.env.VERCEL_DEPLOYMENT_ID ||
        'local';
    const payload =
        control +
        ':' +
        createHash('sha256')
            .update(
                JSON.stringify([
                    process.env.VERCEL_ENV || 'local',
                    build,
                    key,
                    deps,
                ]),
            )
            .digest('hex');
    let revision: string | undefined;
    try {
        const result = await redis.eval<string[], unknown[]>(
            probe,
            [control, payload],
            [deps],
        );
        if (result[0] === 'paused') return whilePaused();
        if (typeof result[0] === 'string') revision = result[0];
        if (revision && result.length === 2) {
            const decoded = decodeRedisCacheValue(
                typeof result[1] === 'string'
                    ? JSON.parse(result[1])
                    : result[1],
            );
            if (decoded.hit) return decoded.value as T;
        }
    } catch {
        /* Redis failure always falls back to the authoritative read. */
    }
    const value = await read();
    if (revision && value !== undefined && value !== null) {
        try {
            const data = encodeRedisCacheValue(value, {
                maxStoredBytes: 512 * 1024,
            }).cacheValue;
            if (data)
                await redis.eval(
                    fill,
                    [control, payload],
                    [
                        deps,
                        revision,
                        JSON.stringify(data),
                        Math.min(daySeconds, Math.floor(ttlSeconds)),
                    ],
                );
        } catch {
            /* The successful live result is still usable. */
        }
    }
    return value;
}

const begin = `
if not redis.call('HGET', KEYS[1], 'epoch') then return 0 end
for _, t in ipairs(cjson.decode(ARGV[1])) do
    if redis.call('HSETNX', KEYS[1], 'writer:' .. t .. ':' .. ARGV[2], 1) == 1 then
        redis.call('HINCRBY', KEYS[1], 'pending:' .. t, 1)
        redis.call('HSET', KEYS[1], 'rev:' .. t, ARGV[2])
    end
end
return 1
`;
const finish = `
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
    const fenced = new Set<string>();
    const pending = new Map<string, Promise<boolean>>();
    return {
        async before(tables: string[]) {
            const redis = client();
            const control = controlKey();
            if (!redis || !control) return false;
            const missing = tables.filter((t) => !pending.has(t));
            if (missing.length) {
                const marked = redis
                    .eval(begin, [control], [JSON.stringify(missing), id])
                    .then((result) => result === 1)
                    .catch(() => false);
                for (const t of missing) {
                    pending.set(t, marked);
                    fenced.add(t);
                }
            }
            return (await Promise.all(tables.map((t) => pending.get(t)))).every(
                Boolean,
            );
        },
        async finish() {
            if (!fenced.size) return;
            try {
                const redis = client();
                const control = controlKey();
                if (redis && control)
                    await redis.eval(
                        finish,
                        [control],
                        [JSON.stringify([...fenced]), id],
                    );
            } catch {
                // Commit has already completed. The durable marker makes future
                // reads use PostgreSQL until an operator recovers the cache.
                console.warn('Public cache writer fence still needs recovery');
            }
        },
    };
}

const activationSetting = SettingsKeys.PublicReadCache;
const activationLock = 1_731_194_263;
type Database = ReturnType<typeof storage>;

/** Called only inside the mutating transaction when Redis could not fence it.
 * The lock prevents activation until this transaction commits or aborts. */
export async function allowUnfencedPublicWrite(tx: Database) {
    await tx.execute(
        sql`select pg_advisory_xact_lock_shared(${activationLock}::bigint)`,
    );
    const [active] = await tx
        .select({ key: settings.key })
        .from(settings)
        .where(eq(settings.key, activationSetting));
    if (active)
        throw new Error(
            'Public write cannot proceed without its active cache fence.',
        );
}

export async function managePublicReadCache(
    action: 'status' | 'enable' | 'pause' | 'recover',
) {
    const redis = client();
    const control = controlKey();
    if (!redis || !control)
        throw new Error(
            'Public cache management requires database and Gredice Redis configuration.',
        );
    const { storage } = await import('../storage');
    const lock = (tx: Database) =>
        tx.execute(
            sql`select pg_advisory_xact_lock(${activationLock}::bigint)`,
        );
    if (action === 'enable') {
        const epoch = randomUUID();
        // Commit fail-closed writer protection before any readers can see the
        // epoch. Concurrent management operations use the same advisory lock.
        await storage().transaction(async (tx) => {
            await lock(tx);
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
            await redis.hset(control, { epoch });
        });
    } else if (action === 'pause' || action === 'recover') {
        await storage().transaction(async (tx) => {
            await lock(tx);
            if (action === 'recover') {
                // All writers must have drained. A blank control hash disables
                // reads; any later enable uses a fresh generation.
                await redis.eval(
                    "if redis.call('HEXISTS',KEYS[1],'epoch') == 1 then return redis.error_reply('Pause before recovery') end return redis.call('DEL',KEYS[1])",
                    [control],
                    [],
                );
            } else {
                await redis.hdel(control, 'epoch');
            }
            await tx
                .delete(settings)
                .where(eq(settings.key, activationSetting));
        });
    }
    const [dbState] = await storage()
        .select({ key: settings.key })
        .from(settings)
        .where(eq(settings.key, activationSetting));
    const pending = await redis.eval<[], (string | number)[]>(
        `
        local rows = {}
        for _, name in ipairs(redis.call('HKEYS', KEYS[1])) do
            if string.sub(name,1,8) == 'pending:' then
                table.insert(rows, string.sub(name,9))
                table.insert(rows, tonumber(redis.call('HGET', KEYS[1],name)))
            end
        end
        return rows`,
        [control],
        [],
    );
    const pendingWriters = Object.fromEntries(
        Array.from({ length: pending.length / 2 }, (_, i) => [
            pending[i * 2],
            pending[i * 2 + 1],
        ]),
    );
    return {
        enabled: (await redis.hexists(control, 'epoch')) === 1,
        writerProtection: Boolean(dbState),
        pendingWriters,
    };
}
