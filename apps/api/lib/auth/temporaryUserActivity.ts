import { randomUUID } from 'node:crypto';
import {
    redisCacheKeyForEnvironment,
    redisFailFastClient,
    temporaryActivityTouchIntervalMs,
    touchTemporaryUserActivity,
} from '@gredice/storage';

const touchLeaseSeconds = 30;
const touchIntervalSeconds = temporaryActivityTouchIntervalMs / 1000;
const finishTouch = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
if ARGV[2] == '0' then return redis.call('DEL', KEYS[1]) end
return redis.call('EXPIRE', KEYS[1], ARGV[2])
`;

export async function touchTemporaryUserActivityBestEffort(
    userId: string,
    { force, lastActiveAt }: { force?: boolean; lastActiveAt?: Date } = {},
) {
    if (!force && lastActiveAt) {
        const lastActive = lastActiveAt.getTime();
        if (
            lastActive === 0 ||
            lastActive >= Date.now() - temporaryActivityTouchIntervalMs
        ) {
            return;
        }
    }

    const key = redisCacheKeyForEnvironment(`auth:guest-activity:v1:${userId}`);
    const token = randomUUID();
    let lease: ReturnType<typeof redisFailFastClient> = null;
    if (!force) {
        try {
            const redis = redisFailFastClient('gredice', { timeoutMs: 500 });
            if (redis) {
                const claimed = await redis.set(key, token, {
                    nx: true,
                    ex: touchLeaseSeconds,
                });
                if (claimed === null) return;
                lease = redis;
            }
        } catch {
            // PostgreSQL still enforces the throttle during a Redis outage.
        }
    }

    let updated = false;
    try {
        updated = await touchTemporaryUserActivity(userId, { force });
    } catch (error) {
        console.warn('Unable to update temporary user activity', {
            errorName: error instanceof Error ? error.name : 'Unknown',
        });
    } finally {
        if (lease) {
            try {
                await lease.eval(
                    finishTouch,
                    [key],
                    [token, updated ? touchIntervalSeconds : 0],
                );
            } catch {
                // The short lease expires if its completion cannot be recorded.
            }
        }
    }
}
