import 'server-only';

import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { cache } from 'react';

export function classifyAdminRequest(requestHeaders: Pick<Headers, 'get'>) {
    return {
        rsc: requestHeaders.get('rsc') === '1',
        routerPrefetch: requestHeaders.get('next-router-prefetch') === '1',
        segmentPrefetch:
            requestHeaders.get('next-router-segment-prefetch') !== null,
        browserPrefetch:
            requestHeaders.get('purpose') === 'prefetch' ||
            requestHeaders.get('sec-purpose')?.includes('prefetch') === true,
    };
}

// Keep only the opaque Vercel request ID, never arbitrary client headers.
export function vercelRequestId(value: string | null) {
    return value?.match(
        /^(?:[a-z]{3}\d::){1,2}([a-z0-9]{5}-\d{13}-[a-f0-9]{12})$/,
    )?.[1];
}

export const getRequestAttribution = cache(async () => {
    const requestHeaders = await headers();
    const id =
        process.env.VERCEL === '1'
            ? vercelRequestId(requestHeaders.get('x-vercel-id'))
            : undefined;
    return {
        requestId: id ?? randomUUID(),
        ...classifyAdminRequest(requestHeaders),
    };
});

export async function recordAdminRead(
    reader: string,
    durationMs: number,
    failed: boolean,
) {
    if (process.env.ADMIN_REQUEST_ATTRIBUTION !== '1') return;

    try {
        console.info(
            'admin-request-read',
            JSON.stringify({
                ...(await getRequestAttribution()),
                reader,
                durationMs: Math.round(durationMs),
                failed,
            }),
        );
    } catch {
        // Attribution must not change navigation or retry behavior.
    }
}
