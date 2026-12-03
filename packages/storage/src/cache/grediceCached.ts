import { bustRedisCached, redisCached, redisCachedInfo } from './redisCache';

export const grediceCacheKeys = {
    forecastBjelovar: 'forecastBjelovar',
    weatherAlertsCroatia: 'weatherAlertsCroatia',
    airSensorOpgIb: 'airSensorOpgIb',
    publicGardenSitemapSources: 'publicGardenSitemapSources:v1',
    featuredPublicGardenIds: 'publicGardens:featuredIds:v1',
    publicGardenActivePlantCounts: 'publicGardens:activePlantCounts:v1',
    publicPlantStatistics: 'publicPlantStatistics:v1',
    publicOutletOffers: (includeSoldOut: boolean) =>
        `publicOutletOffers:v1:${includeSoldOut ? 'all' : 'available'}`,
};

export const publicOutletOffersCacheTtlSeconds = 15;

export async function grediceCached<T>(
    key: string,
    fn: () => Promise<T>,
    ttl: number = 60,
) {
    return redisCached(key, fn, { ttl, namespace: 'gredice' });
}

export async function grediceCachedInfo() {
    return redisCachedInfo('gredice');
}

export async function bustGrediceCached(key: string) {
    await bustRedisCached(key, 'gredice');
}

export async function bustFeaturedPublicGardenCache() {
    await Promise.all([
        bustGrediceCached(grediceCacheKeys.featuredPublicGardenIds),
        bustGrediceCached(grediceCacheKeys.publicGardenActivePlantCounts),
    ]);
}

export async function bustPublicOutletOffersCache() {
    await Promise.all([
        bustGrediceCached(grediceCacheKeys.publicOutletOffers(false)),
        bustGrediceCached(grediceCacheKeys.publicOutletOffers(true)),
    ]);
}
