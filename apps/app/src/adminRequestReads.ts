import 'server-only';

import { cache } from 'react';
import { recordAdminRead } from './adminRequestAttribution';

/** Shares a server read only within the current React render request. */
export function adminRequestRead<Result>(
    name: string,
    load: () => Promise<Result>,
    record = recordAdminRead,
) {
    return cache(async () => {
        const start = performance.now();
        let failed = true;
        try {
            const result = await load();
            failed = false;
            return result;
        } finally {
            await record(name, performance.now() - start, failed);
        }
    });
}

/**
 * Reads a number shown next to a link. The page works without it, so a failed
 * read is logged and becomes `null` instead of failing the whole page.
 */
export function adminRequestCount(name: string, load: () => Promise<number>) {
    const read = adminRequestRead(name, load);
    return cache(async () => {
        try {
            return await read();
        } catch (error) {
            console.error('Admin count failed:', name, error);
            return null;
        }
    });
}
