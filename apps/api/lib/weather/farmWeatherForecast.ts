import {
    redisCacheKeyForEnvironment,
    redisFailFastClient,
} from '@gredice/storage';
import {
    fetchBjelovarForecastWithTransport,
    getProductionWeatherVerificationToken,
    isForecastIssueRecent,
} from './forecast';
import { findClosestForecastEntry } from './weatherNowContract';

const BACKUP_TTL_SECONDS = 2 * 60 * 60;
const MAX_ENTRY_DISTANCE_MS = 90 * 60 * 1000;

type ForecastSnapshot = Awaited<
    ReturnType<typeof fetchBjelovarForecastWithTransport>
>['snapshot'];
type ForecastBackup = ForecastSnapshot & { fetchedAtMs: number };

export async function getFarmWeatherForecastEntry(now: Date) {
    const nowMs = now.getTime();
    const cache = redisFailFastClient('gredice', { timeoutMs: 1_000 });
    const key = redisCacheKeyForEnvironment('farmWeatherForecastBackup:v1');

    try {
        const { snapshot, transport } =
            await fetchBjelovarForecastWithTransport(now);
        const entry = findClosestForecastEntry(
            snapshot.forecast,
            nowMs,
            MAX_ENTRY_DISTANCE_MS,
        );
        if (!entry)
            throw new Error('DHMZ forecast has no entry near this hour');

        if (getProductionWeatherVerificationToken()) {
            console.info(
                'Bjelovar forecast transport selected for farm weather cron',
                { transport },
            );
        }

        if (
            cache &&
            snapshot.issuedAtMs !== null &&
            snapshot.issuedAtMs <= nowMs
        ) {
            const backup: ForecastBackup = { ...snapshot, fetchedAtMs: nowMs };
            await cache
                .set(key, backup, { ex: BACKUP_TTL_SECONDS })
                .catch((error) => {
                    console.warn(
                        'Failed to store farm weather forecast backup',
                        { error },
                    );
                });
        }
        return { entry, source: 'dhmz' } as const;
    } catch (error) {
        try {
            const backup = await cache?.get<ForecastBackup>(key);
            if (
                backup?.issuedAtMs != null &&
                backup.issuedAtMs <= nowMs &&
                isForecastIssueRecent(backup.issuedAtMs, nowMs) &&
                backup.fetchedAtMs <= nowMs &&
                nowMs - backup.fetchedAtMs < BACKUP_TTL_SECONDS * 1000
            ) {
                const entry = findClosestForecastEntry(
                    backup.forecast,
                    nowMs,
                    MAX_ENTRY_DISTANCE_MS,
                );
                if (entry) {
                    console.warn(
                        'Using last verified forecast for farm weather',
                        {
                            error,
                            fetchedAt: new Date(
                                backup.fetchedAtMs,
                            ).toISOString(),
                        },
                    );
                    return { entry, source: 'backup' } as const;
                }
            }
        } catch (cacheError) {
            console.warn('Failed to read farm weather forecast backup', {
                error: cacheError,
            });
        }
        throw error;
    }
}
