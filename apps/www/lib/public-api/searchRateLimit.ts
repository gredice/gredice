import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import {
    redisCacheKeyForEnvironment,
    redisFailFastClient,
} from '@gredice/storage';
import { ipAddress } from '@vercel/functions';
import {
    searchRateLimitPolicy,
    searchRateLimitRequests,
    searchRateLimitWindowSeconds,
} from './publicApi.ts';

const windowMs = searchRateLimitWindowSeconds * 1_000;
const counterTimeoutMs = 500;
const incrementWindow = `
    local count = redis.call('INCR', KEYS[1])
    if count == 1 then
        redis.call('EXPIRE', KEYS[1], ARGV[1])
    end
    return count
`;

let lastWarningAt = Number.NEGATIVE_INFINITY;

function warnUnavailable(reason: string) {
    if (process.env.VERCEL_ENV !== 'production') return;
    const now = Date.now();
    if (now - lastWarningAt < windowMs) return;
    lastWarningAt = now;
    console.warn('Public directory search rate limit unavailable', { reason });
}

export async function searchRateLimitHeaders(request: Request) {
    const headers = new Headers();
    const address =
        request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
        ipAddress(request);
    if (!address || !isIP(address)) {
        warnUnavailable('missing-client-ip');
        return headers;
    }

    try {
        const client = redisFailFastClient('gredice', {
            timeoutMs: counterTimeoutMs,
        });
        if (!client) {
            warnUnavailable('missing-redis');
            return headers;
        }

        const bucket = Math.floor(Date.now() / windowMs);
        const addressHash = createHash('sha256').update(address).digest('hex');
        const key = redisCacheKeyForEnvironment(
            `www:directory-search:rate:v1:${addressHash}:${bucket}`,
        );
        const count = await client.eval<[number], number>(
            incrementWindow,
            [key],
            [searchRateLimitWindowSeconds + 1],
        );
        if (!Number.isSafeInteger(count) || count < 1) {
            warnUnavailable('invalid-redis-count');
            return headers;
        }
        const retryAfter = Math.max(
            1,
            Math.ceil(((bucket + 1) * windowMs - Date.now()) / 1_000),
        );
        const remaining = Math.max(0, searchRateLimitRequests - count);
        headers.set('RateLimit-Policy', searchRateLimitPolicy);
        headers.set(
            'RateLimit',
            `directory-search;a=${remaining};w=${retryAfter}`,
        );
        if (count > searchRateLimitRequests) {
            headers.set('Retry-After', retryAfter.toString());
        }
    } catch {
        warnUnavailable('redis-error');
    }

    return headers;
}
