import { grediceCached, grediceCacheKeys } from '@gredice/storage';
import { fetchBjelovarForecastSnapshot } from './forecast';

export async function getCachedBjelovarForecast() {
    const hourMs = 3_600_000;
    const hour = Math.floor(Date.now() / hourMs);
    let snapshot = await grediceCached(
        `${grediceCacheKeys.forecastBjelovar}:snapshot:v1:${hour}`,
        fetchBjelovarForecastSnapshot,
        hourMs / 1000,
    );
    // A provider can publish a feed near its age limit. Recheck on cache
    // hits so the cache cannot extend its validity past the last entry.
    if (snapshot.validUntilMs <= Date.now())
        snapshot = await fetchBjelovarForecastSnapshot();
    return {
        forecast: snapshot.forecast,
        expiresAt: Math.min((hour + 1) * hourMs, snapshot.validUntilMs),
    };
}
