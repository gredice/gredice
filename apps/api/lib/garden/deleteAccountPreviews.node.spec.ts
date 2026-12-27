import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteAccountPreviews } from './deleteAccountPreviews';

const now = new Date('2026-12-27T18:12:00Z');

function preview(id: number) {
    const pathname = `garden-previews/${id}/day/example.webp`;
    return {
        id,
        pathname,
        imageUrl: `https://example.test/${pathname}`,
        reason: 'garden_deleted',
        attempts: 0,
        lastError: null,
        lastAttemptAt: null,
        nextAttemptAt: now,
        claimId: null,
        claimExpiresAt: null,
        createdAt: now,
        updatedAt: now,
    };
}

test('deletion processes only committed claims and keeps failures durable without leaking the path', async (t) => {
    const warnings = t.mock.method(console, 'warn', () => undefined);
    const first = preview(1);
    const second = preview(2);
    const pathnames = [first.pathname, second.pathname, preview(3).pathname];
    const deleted: string[] = [];
    let completed: number[] = [];
    let retries: { id: number; error: string; retryAt: Date }[] = [];
    let claimed: string[] | undefined;
    let claimId = '';
    let completionId = '';
    let retryId = '';

    await deleteAccountPreviews(pathnames, {
        now: () => now,
        claim: async (options) => {
            claimed = options.pathnames;
            claimId = options.claimId;
            return [first, second];
        },
        deleteBlob: async (pathname, signal) => {
            deleted.push(pathname);
            signal.throwIfAborted();
            if (pathname === second.pathname) {
                throw new Error(`Failed to delete ${second.imageUrl}`);
            }
        },
        complete: async (options) => {
            completed = options.ids;
            completionId = options.claimId;
            return completed.length;
        },
        fail: async (options) => {
            retries = options.failures;
            retryId = options.claimId;
            return retries.length;
        },
    });

    assert.ok(claimId);
    assert.equal(completionId, claimId);
    assert.equal(retryId, claimId);
    assert.deepEqual(claimed, pathnames);
    assert.deepEqual(deleted, [first.pathname, second.pathname]);
    assert.deepEqual(completed, [first.id]);
    assert.deepEqual(retries, [
        {
            id: second.id,
            error: 'Blob deletion failed',
            retryAt: new Date(now.getTime() + 60_000),
        },
    ]);
    assert.equal(warnings.mock.callCount(), 1);
    assert.doesNotMatch(
        JSON.stringify(warnings.mock.calls[0]?.arguments),
        /example\.test|garden-previews/,
    );
});

test('missing previews, a concurrent claim and storage failure never delete unclaimed files or fail account deletion', async (t) => {
    const warnings = t.mock.method(console, 'warn', () => undefined);
    const claim = t.mock.fn(async () => []);
    const deleteBlob = t.mock.fn(async () => {});
    await deleteAccountPreviews([], { claim, deleteBlob });
    assert.equal(claim.mock.callCount(), 0);
    await deleteAccountPreviews([preview(1).pathname], { claim, deleteBlob });
    assert.equal(claim.mock.callCount(), 1);
    assert.equal(warnings.mock.callCount(), 0);

    await deleteAccountPreviews([preview(1).pathname], {
        claim: async () => {
            throw new Error(preview(1).imageUrl);
        },
        deleteBlob,
    });
    assert.equal(deleteBlob.mock.callCount(), 0);
    assert.equal(warnings.mock.callCount(), 1);
    assert.doesNotMatch(
        JSON.stringify(warnings.mock.calls[0]?.arguments),
        /example\.test|garden-previews/,
    );
});

test('a provider ignoring cancellation does not hang the deletion response', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const stalled = Promise.withResolvers<void>();
    let retry = '';
    let signal: AbortSignal | undefined;
    await deleteAccountPreviews([preview(1).pathname], {
        batchTimeoutMs: 10,
        claim: async () => [preview(1)],
        deleteBlob: async (_, abortSignal) => {
            signal = abortSignal;
            await stalled.promise;
        },
        complete: async ({ ids }) => ids.length,
        fail: async ({ failures }) => {
            retry = failures[0]?.error ?? '';
            return failures.length;
        },
    });
    assert.ok(signal?.aborted);
    assert.equal(retry, 'Blob deletion timed out');
    stalled.resolve();
});
