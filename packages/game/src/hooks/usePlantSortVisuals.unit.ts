import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { retainedPlantSortVisuals } from './usePlantSortVisuals';

test('adding or removing a sort retains only matching visuals during requests and after failure', async () => {
    const cache = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    const old = [
        { id: 1, name: 'Carrot' },
        { id: 2, name: 'Lettuce' },
    ];
    cache.setQueryData(['sorts', 'visuals', [1, 2]], old);
    let fail: (error: Error) => void = () => {};
    const changed = new QueryObserver(cache, {
        queryKey: ['sorts', 'visuals', [2, 3]],
        queryFn: () =>
            new Promise<never>((_, reject) => {
                fail = reject;
            }),
    });
    const unsubscribe = changed.subscribe(() => {});
    const visuals = () =>
        changed.getCurrentResult().data ??
        retainedPlantSortVisuals(cache, ['sorts'], [2, 3]);
    assert.equal(changed.getCurrentResult().isPending, true);
    assert.deepEqual(visuals(), [old[1]]);
    fail(new Error('offline'));
    await changed.refetch();
    assert.equal(changed.getCurrentResult().isLoadingError, true);
    assert.deepEqual(visuals(), [old[1]]);
    assert.equal(
        retainedPlantSortVisuals(cache, ['sorts', 'high-target'], [2]),
        undefined,
    );
    unsubscribe();
    cache.clear();
});
