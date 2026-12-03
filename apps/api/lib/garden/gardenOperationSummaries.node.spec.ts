import assert from 'node:assert/strict';
import test from 'node:test';

test('public garden summaries use compact SQL and replay only when needed', async (t) => {
    const fallbackItems = [
        {
            id: 21,
            entityId: 31,
            raisedBedId: 41,
            raisedBedFieldId: null,
            status: 'completed',
            createdAt: new Date('2026-12-01T10:11:12.123Z'),
        },
    ];
    let compactResult: 'available' | 'unsupported' | 'failed' = 'available';
    const compact = t.mock.fn(async (accountId: string, gardenId: number) => {
        assert.equal(accountId, 'account-owner');
        assert.equal(gardenId, 72);
        if (compactResult === 'failed') throw new Error('query failed');
        return compactResult === 'available' ? [] : undefined;
    });
    const replay = t.mock.fn(async (accountId: string, gardenId: number) => {
        assert.equal(accountId, 'account-owner');
        assert.equal(gardenId, 72);
        return fallbackItems;
    });
    t.mock.module('@gredice/storage', {
        exports: {
            getAppliedRaisedBedOperationSummariesForGarden: replay,
            getCompactRaisedBedOperationSummariesForGarden: compact,
        },
    });
    const fetch = t.mock.method(globalThis, 'fetch', () => {
        throw new Error('Unexpected HTTP worker call');
    });
    const warn = t.mock.method(console, 'warn', () => {});
    const { readPublicGardenOperationSummaries: read } = await import(
        './gardenOperationSummaries'
    );

    const empty = await read('account-owner', 72);
    assert.deepEqual(empty.items, []);
    assert.match(empty.serverTiming, /desc=SQL$/);
    assert.equal(replay.mock.callCount(), 0);

    for (const result of ['unsupported', 'failed'] as const) {
        compactResult = result;
        const fallback = await read('account-owner', 72);
        assert.deepEqual(fallback.items, fallbackItems);
        assert.match(fallback.serverTiming, /desc=TypeScript$/);
    }
    assert.equal(compact.mock.callCount(), 3);
    assert.equal(replay.mock.callCount(), 2);
    assert.equal(warn.mock.callCount(), 1);
    assert.equal(fetch.mock.callCount(), 0);
});
