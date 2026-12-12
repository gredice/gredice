import {
    isOperationCompletionDraftRecord,
    type OperationCompletionDraftLease,
    operationCompletionDraftLeaseMatches,
    requestOperationCompletionStoreResult,
    withOperationCompletionOfflineStores,
} from './operationCompletionDraftStore';
import { isOperationCompletionQueueItem } from './operationCompletionQueueStore';

// Logout purges this user's local work across accounts. Only return a count,
// never transfer notes, photos or details from a different account to the UI.
export async function countLocalWorkBeforeLogout(userId: string) {
    try {
        return await withOperationCompletionOfflineStores(
            'readonly',
            async ({ drafts, queue }) => {
                const [draftRecords, queueRecords]: [unknown[], unknown[]] =
                    await Promise.all([
                        requestOperationCompletionStoreResult(drafts.getAll()),
                        requestOperationCompletionStoreResult(queue.getAll()),
                    ]);
                const now = Date.now();
                return (
                    draftRecords.filter(
                        (item) =>
                            isOperationCompletionDraftRecord(item) &&
                            item.userId === userId &&
                            !item.serverConfirmedAt &&
                            item.expiresAt > now,
                    ).length +
                    queueRecords.filter(
                        (item) =>
                            isOperationCompletionQueueItem(item) &&
                            item.userId === userId &&
                            !item.contentDiscardedAt &&
                            item.state !== 'server_confirmed' &&
                            item.expiresAt > now,
                    ).length
                );
            },
        );
    } catch {
        return null;
    }
}

export async function listLocalDrafts(
    accountId: string,
    lease: OperationCompletionDraftLease,
) {
    try {
        return await withOperationCompletionOfflineStores(
            'readonly',
            async ({ drafts }) => {
                if (
                    !(await operationCompletionDraftLeaseMatches(drafts, lease))
                )
                    return [];
                const records: unknown[] =
                    await requestOperationCompletionStoreResult(
                        drafts.getAll(),
                    );
                return records
                    .filter(isOperationCompletionDraftRecord)
                    .filter(
                        (item) =>
                            item.userId === lease.userId &&
                            item.accountId === accountId &&
                            item.writerGeneration === lease.generation &&
                            !item.serverConfirmedAt &&
                            item.expiresAt > Date.now(),
                    )
                    .map(({ operationId, updatedAt }) => ({
                        operationId,
                        updatedAt,
                    }));
            },
        );
    } catch {
        return null;
    }
}
