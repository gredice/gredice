import { publicReadCached } from '@gredice/storage';

// Only coordinate overlapping profile requests within this process. Store
// completion signals, never results. Even a waiter must check both witnesses
// itself because membership or visibility could have changed during the fill.
const pending = new Map<string, Promise<void>>();

export async function readProfileProjection<T>(
    key: string,
    load: () => Promise<T>,
    tables: readonly string[],
    ttlSeconds?: number,
) {
    const read = () => publicReadCached(key, load, tables, ttlSeconds);
    const active = pending.get(key);
    if (active) {
        await active;
        return read();
    }

    // Register before the probe so even a delayed miss sees the first fill.
    const { promise, resolve } = Promise.withResolvers<void>();
    pending.set(key, promise);
    // A stalled leader must not block later requests indefinitely.
    const release = () => {
        if (pending.get(key) === promise) pending.delete(key);
        resolve();
    };
    const timeout = setTimeout(release, 2_000).unref();
    try {
        return await read();
    } finally {
        clearTimeout(timeout);
        release();
    }
}
