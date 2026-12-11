import { publicReadCached } from '@gredice/storage';
import type { ApiContext } from './apiRoute';

export async function readCachedPublicResponse<T>(
    context: ApiContext,
    key: string,
    read: () => Promise<T>,
    tables: readonly string[],
) {
    let source = 'hit';
    const result = await publicReadCached(
        key,
        () => {
            source = 'origin';
            return read();
        },
        tables,
    );
    context.header('Server-Timing', `public-cache;desc="${source}"`, {
        append: true,
    });
    return result;
}
