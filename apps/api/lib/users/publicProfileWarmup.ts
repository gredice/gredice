import { publicIdToUserId, userIdToPublicId } from '@gredice/js/publicId';
import {
    publicReadDatabaseIdentity,
    redisFailFastClient,
} from '@gredice/storage';
import { readPublicProfile } from './readPublicProfile';

const daySeconds = 86_400;
const dailyLimit = 128;
const profileLimit = 8;

function demandStore() {
    const database = publicReadDatabaseIdentity();
    const redis = redisFailFastClient('gredice', { timeoutMs: 500 });
    if (!database || !redis) return;
    const prefix = `public-profile-demand:v1:${process.env.VERCEL_ENV || 'local'}:${database}`;
    const day = Math.floor(Date.now() / (daySeconds * 1000));
    return {
        redis,
        days: [`${prefix}:${day}`, `${prefix}:${day - 1}`],
        expiresAt: (day + 2) * daySeconds,
        lease: `${prefix}:warm`,
    };
}

// Fixed UTC buckets bound retention even for continuously popular profiles.
// Store only a canonical public ID and count, never anything about the viewer.
const increment = `
redis.call('ZINCRBY', KEYS[1], 1, ARGV[1])
redis.call('ZREMRANGEBYRANK', KEYS[1], 0, -tonumber(ARGV[2]) - 1)
return redis.call('EXPIREAT', KEYS[1], ARGV[3])
`;

export async function recordPublicProfileDemand(publicId: string) {
    try {
        const store = demandStore();
        if (!store) return;
        await store.redis.eval(
            increment,
            [store.days[0]],
            [publicId, dailyLimit, store.expiresAt],
        );
    } catch {
        // Demand is a best-effort hint. Never retry or fall back to SQL.
    }
}

function popularProfiles(buckets: unknown[][]) {
    const counts = new Map<string, number>();
    for (const scores of buckets) {
        // WITHSCORES can be alternating values (RESP2) or pairs (RESP3).
        const bucket = scores.flat();
        for (let i = 0; i < bucket.length; i += 2) {
            const id = bucket[i];
            const count = Number(bucket[i + 1]);
            if (
                typeof id !== 'string' ||
                !Number.isSafeInteger(count) ||
                count < 1
            )
                continue;
            const userId = publicIdToUserId(id);
            if (!userId || userIdToPublicId(userId) !== id) continue;
            counts.set(userId, (counts.get(userId) ?? 0) + count);
        }
    }
    return [...counts]
        .filter(([, count]) => count >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, profileLimit);
}

/** Only after successful hourly cleanup, while the database is already active. */
export async function warmPopularPublicProfiles(cleanupFinishedAt: number) {
    const deadline = Math.min(
        cleanupFinishedAt + 20_000,
        performance.now() + 8_000,
    );
    if (performance.now() >= deadline) return;
    const store = demandStore();
    if (!store) return;
    const { redis, days, lease } = store;
    const buckets = await Promise.all(
        days.map((day) =>
            redis.zrange(day, 0, dailyLimit - 1, {
                rev: true,
                withScores: true,
            }),
        ),
    );
    const warm = {
        deadline,
        // One short lease for the entire pass, left to expire across retries.
        claim: async () =>
            (await redis.set(lease, '1', { nx: true, ex: 60 })) === 'OK',
    };
    const candidates = popularProfiles(buckets);
    if (!candidates.length) return;
    const counts = {
        candidates: candidates.length,
        hits: 0,
        origin: 0,
        missing: 0,
    };
    for (const [userId] of candidates) {
        if (performance.now() >= deadline) break;
        const { profile, source } = await readPublicProfile(userId, warm);
        if (profile === undefined) break;
        if (profile === null) {
            counts.missing++;
            if (performance.now() >= deadline) break;
            // A deleted user or lost membership should not cost SQL every hour.
            await Promise.all(
                days.map((day) => redis.zrem(day, userIdToPublicId(userId))),
            );
        } else if (source === 'origin') {
            counts.origin++;
        } else {
            counts.hits++;
        }
    }
    console.info('Public profile cache warmup', counts);
}
