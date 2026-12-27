import type { del, ListCommandOptions } from '@vercel/blob';
import { macOSDynamicWallpaperBlobPrefix } from './macOSDynamicWallpaperBlobs';

const expirationMs = 2 * 60 * 60 * 1_000;
const listPageSize = 500;
const maximumScannedBlobs = 5_000;
const maximumDurationMs = 40_000;
const deleteBatchSize = 100;

export type TemporaryWallpaperBlob = {
    pathname: string;
    uploadedAt: Date;
};

type BlobOperations = {
    list(options: ListCommandOptions): Promise<{
        blobs: TemporaryWallpaperBlob[];
        cursor?: string;
        hasMore: boolean;
    }>;
    del: typeof del;
};

export function expiredMacOSDynamicWallpaperBlobPathnames({
    blobs,
    cutoff,
}: {
    blobs: ReadonlyArray<TemporaryWallpaperBlob>;
    cutoff: Date;
}) {
    return blobs
        .filter(
            (blob) =>
                blob.pathname.startsWith(macOSDynamicWallpaperBlobPrefix) &&
                blob.uploadedAt.getTime() <= cutoff.getTime(),
        )
        .map((blob) => blob.pathname);
}

async function runBeforeDeadline<T>(
    deadline: number,
    operation: (abortSignal: AbortSignal) => Promise<T>,
) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) return null;

    const controller = new AbortController();
    const timeout = Promise.withResolvers<null>();
    const timer = setTimeout(() => {
        // Stop waiting even if the SDK is between retries or ignores the abort.
        timeout.resolve(null);
        controller.abort();
    }, remainingMs);
    try {
        return await Promise.race([
            operation(controller.signal),
            timeout.promise,
        ]);
    } finally {
        clearTimeout(timer);
    }
}

export async function handleWallpaperBlobCleanupCron(
    request: Request,
    { list, del }: BlobOperations,
) {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (
        !cronSecret ||
        request.headers.get('authorization') !== `Bearer ${cronSecret}`
    ) {
        return new Response('Unauthorized', { status: 401 });
    }

    const startedAt = Date.now();
    const deadline = startedAt + maximumDurationMs;
    const cutoff = new Date(startedAt - expirationMs);
    const expiredPathnames: string[] = [];
    let scanned = 0;
    let cursor: string | undefined;
    let stoppedDuring: 'list' | 'delete' | undefined;

    do {
        const page = await runBeforeDeadline(deadline, (abortSignal) =>
            list({
                abortSignal,
                prefix: macOSDynamicWallpaperBlobPrefix,
                limit: Math.min(listPageSize, maximumScannedBlobs - scanned),
                ...(cursor ? { cursor } : {}),
            }),
        );
        if (page === null) {
            stoppedDuring = 'list';
            break;
        }
        scanned += page.blobs.length;
        expiredPathnames.push(
            ...expiredMacOSDynamicWallpaperBlobPathnames({
                blobs: page.blobs,
                cutoff,
            }),
        );
        cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor && scanned < maximumScannedBlobs);

    let deleted = 0;
    let failed = 0;
    for (
        let index = 0;
        index < expiredPathnames.length;
        index += deleteBatchSize
    ) {
        if (stoppedDuring) break;
        const batch = expiredPathnames.slice(index, index + deleteBatchSize);
        try {
            const result = await runBeforeDeadline(deadline, (abortSignal) =>
                del(batch, { abortSignal }),
            );
            if (result === null) {
                stoppedDuring = 'delete';
                break;
            }
            deleted += batch.length;
        } catch (error) {
            failed += batch.length;
            console.error('Failed to delete expired wallpaper blobs', {
                batchSize: batch.length,
                error,
            });
        }
    }

    const durationMs = Date.now() - startedAt;
    if (stoppedDuring) {
        console.warn('Wallpaper Blob cleanup reached its time budget', {
            operation: stoppedDuring,
            durationMs,
            scanned,
            expired: expiredPathnames.length,
            deleted,
            failed,
        });
    }
    return Response.json(
        {
            deleted,
            durationMs,
            expired: expiredPathnames.length,
            failed,
            hasMore: Boolean(cursor),
            scanned,
            stoppedForTimeBudget:
                Boolean(stoppedDuring) || durationMs >= maximumDurationMs,
            success: failed === 0,
            timestamp: new Date().toISOString(),
        },
        { status: failed === 0 ? 200 : 500 },
    );
}
