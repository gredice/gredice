import {
    claimGardenPreviewBlobDeletions,
    completeGardenPreviewBlobDeletions,
    recordGardenPreviewBlobDeletionFailures,
} from '@gredice/storage';
import { del } from '@vercel/blob';
import { runBlobOperationBeforeDeadline } from '../cron/blobDeadline';
import {
    getGardenPreviewBlobDeletionRetryAt,
    processGardenPreviewBlobDeletions,
} from './gardenPreviewBlobDeletion';

const CLAIM_DURATION_MS = 60_000;

export type PreviewDeletionDependencies = {
    claim: typeof claimGardenPreviewBlobDeletions;
    complete: typeof completeGardenPreviewBlobDeletions;
    fail: typeof recordGardenPreviewBlobDeletionFailures;
    deleteBlob: (pathname: string, abortSignal: AbortSignal) => Promise<void>;
    batchTimeoutMs: number;
    now: () => Date;
};

export const previewDeletionDependencies: PreviewDeletionDependencies = {
    claim: claimGardenPreviewBlobDeletions,
    complete: completeGardenPreviewBlobDeletions,
    fail: recordGardenPreviewBlobDeletionFailures,
    deleteBlob: async (pathname, abortSignal) => del(pathname, { abortSignal }),
    batchTimeoutMs: 10_000,
    now: () => new Date(),
};

/** Immediate attempts and the retry worker must respect the same leases. */
export async function deletePreviewBlobBatch(
    {
        claimId,
        now,
        limit,
        pathnames,
    }: {
        claimId: string;
        now: Date;
        limit: number;
        pathnames?: string[];
    },
    dependencies: PreviewDeletionDependencies,
) {
    const deletions = await dependencies.claim({
        claimId,
        expiresAt: new Date(now.getTime() + CLAIM_DURATION_MS),
        limit,
        now,
        pathnames,
    });
    if (deletions.length === 0) {
        return { claimed: 0, deleted: 0, failed: 0 };
    }

    const deadline = Date.now() + dependencies.batchTimeoutMs;
    const result = await processGardenPreviewBlobDeletions({
        deleteBlob: async (pathname) => {
            const deleted = await runBlobOperationBeforeDeadline(
                deadline,
                (abortSignal) => dependencies.deleteBlob(pathname, abortSignal),
            );
            if (deleted === null) {
                throw new DOMException(
                    'Blob deletion timed out',
                    'TimeoutError',
                );
            }
        },
        deletions,
    });
    const completed = await dependencies.complete({
        claimId,
        ids: result.completedIds,
    });
    const attempts = new Map(
        deletions.map((deletion) => [deletion.id, deletion.attempts]),
    );
    const failures = result.failures.map((failure) => ({
        ...failure,
        retryAt: getGardenPreviewBlobDeletionRetryAt({
            attempts: attempts.get(failure.id) ?? 0,
            now,
        }),
    }));
    const failed = await dependencies.fail({
        attemptedAt: now,
        claimId,
        failures,
    });
    if (failures.length > 0) {
        console.warn('Garden preview Blob deletions will be retried', {
            claimId,
            failed: failures.length,
        });
    }
    if (
        completed !== result.completedIds.length ||
        failed !== failures.length
    ) {
        throw new Error(
            'Garden preview Blob deletion outbox state changed while processing',
        );
    }

    return { claimed: deletions.length, deleted: completed, failed };
}

/**
 * Called only after commit. Never enqueue missing files or undo the successful
 * response on failure. The durable worker retries unclaimed and expired rows.
 */
export async function deleteAccountPreviews(
    pathnames: string[],
    overrides: Partial<PreviewDeletionDependencies> = {},
): Promise<void> {
    if (pathnames.length === 0) return;
    const dependencies = {
        ...previewDeletionDependencies,
        batchTimeoutMs: 5_000,
        ...overrides,
    };
    try {
        await deletePreviewBlobBatch(
            {
                claimId: globalThis.crypto.randomUUID(),
                now: dependencies.now(),
                limit: pathnames.length,
                pathnames,
            },
            dependencies,
        );
    } catch {
        console.warn('Garden preview deletion deferred to the retry worker');
    }
}
