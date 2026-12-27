import {
    deletePreviewBlobBatch,
    type PreviewDeletionDependencies,
    previewDeletionDependencies,
} from './deleteAccountPreviews';

const DELETE_BATCH_SIZE = 100;
const MAXIMUM_BATCHES = 10;
const WORK_WINDOW_MS = 45_000;
const noStoreHeaders = { 'Cache-Control': 'private, no-store' };

export async function handleGardenPreviewBlobDeletionCron(
    request: Request,
    overrides: Partial<PreviewDeletionDependencies> = {},
) {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (
        !cronSecret ||
        request.headers.get('authorization') !== `Bearer ${cronSecret}`
    ) {
        return new Response('Unauthorized', {
            headers: noStoreHeaders,
            status: 401,
        });
    }

    const dependencies = { ...previewDeletionDependencies, ...overrides };
    const startedAt = dependencies.now();
    const claimId = globalThis.crypto.randomUUID();

    let batches = 0;
    let claimed = 0;
    let deleted = 0;
    let failureCount = 0;
    let capacityReached = false;
    try {
        while (batches < MAXIMUM_BATCHES) {
            const batchStartedAt = dependencies.now();
            if (
                batchStartedAt.getTime() - startedAt.getTime() >=
                WORK_WINDOW_MS
            ) {
                capacityReached = true;
                break;
            }
            const batch = await deletePreviewBlobBatch(
                { claimId, now: batchStartedAt, limit: DELETE_BATCH_SIZE },
                dependencies,
            );
            if (!batch.claimed) break;
            batches += 1;
            claimed += batch.claimed;
            deleted += batch.deleted;
            failureCount += batch.failed;
            // Failed rows now have a future retry time and cannot be reclaimed here.
            if (batch.claimed < DELETE_BATCH_SIZE) break;
            capacityReached = batches === MAXIMUM_BATCHES;
        }
        if (capacityReached) {
            console.warn(
                'Garden preview Blob deletion daily capacity reached',
                {
                    batches,
                    claimed,
                    deleted,
                    failed: failureCount,
                },
            );
        }
        return Response.json(
            {
                success: failureCount === 0 && !capacityReached,
                batches,
                capacityReached,
                claimed,
                deleted,
                failed: failureCount,
                durationMs: dependencies.now().getTime() - startedAt.getTime(),
                timestamp: dependencies.now().toISOString(),
            },
            {
                headers: noStoreHeaders,
                status: failureCount === 0 && !capacityReached ? 200 : 503,
            },
        );
    } catch {
        console.error('Failed to process garden preview Blob deletions', {
            claimId,
        });
        return Response.json(
            {
                success: false,
                error: 'Garden preview Blob deletion failed',
                durationMs: dependencies.now().getTime() - startedAt.getTime(),
                timestamp: dependencies.now().toISOString(),
            },
            { headers: noStoreHeaders, status: 500 },
        );
    }
}
