import { warmPublishedNews } from '../repositories/cmsPagesRepo';
import { warmPublishedDirectoryPages } from '../repositories/entitiesRepo';
import { warmDeliveryCalendar } from '../repositories/timeSlotsRepo';
import {
    type PublicReadCacheObservation,
    publicReadCached,
    publicReadDatabaseIdentity,
} from './publicReadCache';
import { redisFailFastClient } from './redisCache';
import { warmPublicPlantStatistics } from './warmPublicPlantStatistics';

export type WarmPublicContent = <T>(
    key: string,
    read: () => Promise<T>,
    tables: readonly string[],
) => Promise<T | undefined>;

/** Only called after hourly maintenance has already used the database. */
export async function warmPublicContentCache() {
    const database = publicReadDatabaseIdentity();
    if (!database) return;

    // Admit work serially for at most eight seconds. Await an in-progress
    // getter even when the budget expires, without starting another one.
    const deadline = performance.now() + 8_000;
    let acquired: boolean | undefined;
    const warm: WarmPublicContent = async (key, read, tables) => {
        if (acquired === false || performance.now() >= deadline) return;
        const lookup: PublicReadCacheObservation = { outcome: 'fallback' };
        return publicReadCached(
            key,
            async () => {
                if (lookup.outcome !== 'miss' || performance.now() >= deadline)
                    return;
                // Claim once on the first confirmed miss. Leave the short
                // lease to expire so overlapping deliveries can't both fill.
                if (acquired === undefined) {
                    const redis = redisFailFastClient('gredice', {
                        timeoutMs: 2000,
                    });
                    const lease = `public-content-warm:${process.env.VERCEL_ENV || 'local'}:${database}`;
                    acquired =
                        (await redis?.set(lease, '1', { nx: true, ex: 60 })) ===
                        'OK';
                }
                if (acquired && performance.now() < deadline) return read();
            },
            tables,
            undefined,
            undefined,
            lookup,
        );
    };

    await warmPublicPlantStatistics(warm);
    await warmPublishedNews(warm);
    await warmPublishedDirectoryPages(warm);
    await warmDeliveryCalendar(warm);
}
