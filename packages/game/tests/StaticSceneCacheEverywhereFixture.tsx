import { type ComponentProps, useMemo } from 'react';
import { GameFlagsContext } from '../src/GameFlagsContext';
import { StaticSceneCacheFixture } from './StaticSceneCacheFixture';

/** The cached islands, where the cache may do without timer queries. */
export function StaticSceneCacheEverywhereFixture({
    allowed,
    ...fixture
}: ComponentProps<typeof StaticSceneCacheFixture> & { allowed: boolean }) {
    const flags = useMemo(
        () => ({ enableGardenStaticCacheEverywhereFlag: allowed }),
        [allowed],
    );
    return (
        <GameFlagsContext.Provider value={flags}>
            <StaticSceneCacheFixture {...fixture} />
        </GameFlagsContext.Provider>
    );
}
