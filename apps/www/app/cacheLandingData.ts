import 'server-only';

import { publicCatalogTables, publicReadCached } from '@gredice/storage';

export function cacheLandingDirectoryData<Args extends unknown[], Result>(
    key: string,
    load: (...args: Args) => Promise<Result>,
) {
    return (...args: Args) =>
        publicReadCached(
            JSON.stringify(['landing-directory', key, args]),
            () => load(...args),
            publicCatalogTables,
        );
}
