import assert from 'node:assert/strict';
import test from 'node:test';
import { getGardenInitialQueryState } from './useGardenInitialQuery';

const loading = {
    isEnabled: true,
    isLoadingError: false,
    isPending: true,
    fetchStatus: 'fetching',
} as const;

test('an uncached cart user, plant sort or operation waits while fetching and degrades when paused', () => {
    assert.equal(getGardenInitialQueryState(loading), 'pending');
    assert.equal(
        getGardenInitialQueryState({ ...loading, fetchStatus: 'paused' }),
        'unavailable',
    );
    assert.equal(
        getGardenInitialQueryState({
            ...loading,
            isPending: false,
            isLoadingError: true,
            fetchStatus: 'idle',
        }),
        'unavailable',
    );
});

test('disabled and unneeded dependent queries never hold the cover', () => {
    const offline = { ...loading, fetchStatus: 'paused' } as const;
    assert.equal(
        getGardenInitialQueryState({ ...offline, isEnabled: false }),
        'ready',
    );
    // A cached cart does not need its account query for the first draw.
    assert.equal(getGardenInitialQueryState(offline, false), 'ready');
});

test('complete cached results draw through a background fetch or offline pause', () => {
    const cached = { ...loading, isPending: false };
    assert.equal(getGardenInitialQueryState(cached), 'ready');
    assert.equal(
        getGardenInitialQueryState({ ...cached, fetchStatus: 'paused' }),
        'ready',
    );
});

test('harvest history waits between pages and while fetching, then draws a partial fallback if offline or failed', () => {
    const partial = { ...loading, isPending: false, hasNextPage: true };
    assert.equal(
        getGardenInitialQueryState({ ...partial, fetchStatus: 'idle' }),
        'pending',
    );
    assert.equal(getGardenInitialQueryState(partial), 'pending');
    assert.equal(
        getGardenInitialQueryState({ ...partial, fetchStatus: 'paused' }),
        'unavailable',
    );
    assert.equal(
        getGardenInitialQueryState({
            ...partial,
            isFetchNextPageError: true,
            fetchStatus: 'idle',
        }),
        'unavailable',
    );
    assert.equal(
        getGardenInitialQueryState({
            ...partial,
            hasNextPage: false,
            fetchStatus: 'paused',
        }),
        'ready',
    );
});
