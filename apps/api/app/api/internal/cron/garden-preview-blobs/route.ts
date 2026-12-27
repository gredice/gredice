import {
    claimGardenPreviewBlobScan,
    getGardenPreviewBlobScanExclusions,
    setGardenPreviewBlobScanCursor,
} from '@gredice/storage';
import { del, list } from '@vercel/blob';
import type { NextRequest } from 'next/server';
import { runBlobOperationBeforeDeadline } from '../../../../../lib/cron/blobDeadline';
import {
    gardenPreviewBlobPrefix,
    getNextGardenPreviewBlobScanCursor,
    selectOrphanedGardenPreviewBlobUrls,
} from '../../../../../lib/garden/gardenPreviewBlobCleanup';

export const dynamic = 'force-dynamic';

const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000;
const LIST_PAGE_SIZE = 500;
const MAX_SCANNED_BLOBS = 5_000;
const MAX_DURATION_MS = 40_000;
const DELETE_BATCH_SIZE = 100;

function batches<T>(items: T[], batchSize: number) {
    const result: T[][] = [];
    for (let index = 0; index < items.length; index += batchSize) {
        result.push(items.slice(index, index + batchSize));
    }
    return result;
}

export async function GET(request: NextRequest) {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (
        !cronSecret ||
        request.headers.get('authorization') !== `Bearer ${cronSecret}`
    ) {
        return new Response('Unauthorized', { status: 401 });
    }

    const startedAt = Date.now();
    const deadline = startedAt + MAX_DURATION_MS;
    const orphanCutoff = startedAt - ORPHAN_MIN_AGE_MS;
    // Vercel repeats the nominal time across deliveries, independent of jitter.
    // Also guard the work window for calls without schedule metadata.
    const scheduledAt = Date.parse(
        request.headers.get('ce-vssscheduledat') ?? '',
    );
    const claim = await claimGardenPreviewBlobScan({
        now: new Date(startedAt),
        notUpdatedSince: new Date(
            Math.min(
                Number.isFinite(scheduledAt) ? scheduledAt : startedAt,
                startedAt - MAX_DURATION_MS,
            ),
        ),
    });
    if (!claim) {
        return Response.json({ success: true, skipped: true });
    }
    const savedCursor = claim.cursor;
    const { referencedPathnames, queuedPathnames } =
        await getGardenPreviewBlobScanExclusions();
    const orphanUrls: string[] = [];
    let scanned = 0;
    let cursor = savedCursor ?? undefined;
    let stoppedDuring: 'list' | 'delete' | undefined;

    do {
        let page: Awaited<ReturnType<typeof list>> | null;
        try {
            page = await runBlobOperationBeforeDeadline(
                deadline,
                (abortSignal) =>
                    list({
                        abortSignal,
                        prefix: gardenPreviewBlobPrefix,
                        limit: Math.min(
                            LIST_PAGE_SIZE,
                            MAX_SCANNED_BLOBS - scanned,
                        ),
                        ...(cursor ? { cursor } : {}),
                    }),
            );
        } catch (error) {
            if (cursor) {
                await setGardenPreviewBlobScanCursor(null);
                console.error('Reset invalid garden preview Blob scan cursor', {
                    cursor,
                    error,
                });
            }
            throw error;
        }

        if (page === null) {
            // A deadline says nothing about the validity of the saved cursor.
            stoppedDuring = 'list';
            break;
        }
        scanned += page.blobs.length;
        orphanUrls.push(
            ...selectOrphanedGardenPreviewBlobUrls({
                blobs: page.blobs,
                orphanCutoff,
                queuedPathnames,
                referencedPathnames,
            }),
        );
        const nextCursor = getNextGardenPreviewBlobScanCursor({
            cursor: page.cursor,
            hasMore: page.hasMore,
        });
        await setGardenPreviewBlobScanCursor(nextCursor);
        cursor = nextCursor ?? undefined;
    } while (cursor && scanned < MAX_SCANNED_BLOBS);

    let deleted = 0;
    let failed = 0;
    for (const batch of batches(orphanUrls, DELETE_BATCH_SIZE)) {
        if (stoppedDuring) break;
        try {
            const result = await runBlobOperationBeforeDeadline(
                deadline,
                (abortSignal) => del(batch, { abortSignal }),
            );
            if (result === null) {
                stoppedDuring = 'delete';
                break;
            }
            deleted += batch.length;
        } catch (error) {
            failed += batch.length;
            console.error('Failed to delete orphaned garden preview blobs', {
                batchSize: batch.length,
                error,
            });
        }
    }

    const durationMs = Date.now() - startedAt;
    if (stoppedDuring) {
        console.warn('Garden preview Blob cleanup reached its time budget', {
            operation: stoppedDuring,
            durationMs,
            scanned,
            orphaned: orphanUrls.length,
            deleted,
            failed,
        });
    }
    return Response.json(
        {
            success: failed === 0,
            scanned,
            startedFromSavedCursor: savedCursor !== null,
            referenced: referencedPathnames.size,
            orphaned: orphanUrls.length,
            deleted,
            failed,
            hasMore: Boolean(cursor),
            stoppedForTimeBudget:
                Boolean(stoppedDuring) || durationMs >= MAX_DURATION_MS,
            durationMs,
            timestamp: new Date().toISOString(),
        },
        { status: failed === 0 ? 200 : 500 },
    );
}
