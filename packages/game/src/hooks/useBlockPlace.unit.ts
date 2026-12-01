import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import {
    cancelBlockPlacementQueries,
    queueBlockPlacementRefresh,
} from './useBlockPlace';
import { currentAccountKeys } from './useCurrentAccount';
import { currentGardenKeys } from './useCurrentGarden';
import { tutorialChecklistKeys } from './useTutorialChecklist';

test('local block placement cancels its garden refresh and leaves the account refresh running', async () => {
    const client = new QueryClient();
    const storageKey = 'gredice.debug.profile.v1.default';
    const gardenKey = currentGardenKeys('summer', 0, undefined, storageKey);
    const accountResponse = Promise.withResolvers<number>();
    const gardenResponse = Promise.withResolvers<number>();
    const accountRefresh = client
        .fetchQuery({
            queryKey: currentAccountKeys,
            queryFn: () => accountResponse.promise,
        })
        .catch(() => undefined);
    const gardenRefresh = client
        .fetchQuery({
            queryKey: gardenKey,
            queryFn: () => gardenResponse.promise,
        })
        .catch(() => undefined);

    try {
        await cancelBlockPlacementQueries(client, gardenKey, storageKey);
        assert.equal(client.getQueryState(gardenKey)?.fetchStatus, 'idle');
        assert.equal(await gardenRefresh, undefined);
        assert.equal(
            client.getQueryState(currentAccountKeys)?.fetchStatus,
            'fetching',
        );
        accountResponse.resolve(200);
        assert.equal(await accountRefresh, 200);
        assert.equal(client.getQueryData(currentAccountKeys), 200);
    } finally {
        accountResponse.resolve(200);
        gardenResponse.resolve(100);
        await Promise.allSettled([accountRefresh, gardenRefresh]);
        client.clear();
    }
});

test('overlapping tap and price purchases refresh both gardens and share a single balance and checklist refresh', async () => {
    const client = new QueryClient();
    const cache = client.getMutationCache();
    const tapGarden = currentGardenKeys('summer', 1);
    const chipGarden = currentGardenKeys('summer', 2);
    const mutationKey = ['gardens', 'current', 'blockPlace'];
    const tap = Promise.withResolvers<string>();
    const chip = Promise.withResolvers<string>();
    const endBothCallbacks = Promise.withResolvers<void>();
    const bothSettling = Promise.withResolvers<void>();
    const invalidated: unknown[] = [];
    let settling = 0;
    client.invalidateQueries = async (filters) => {
        invalidated.push(filters?.queryKey);
    };

    function purchase(response: Promise<string>, gardenKey: typeof tapGarden) {
        return cache
            .build(client, {
                mutationKey,
                mutationFn: () => response,
                onMutate: () => queueBlockPlacementRefresh(client, gardenKey),
                onSettled: async () => {
                    if (++settling === 2) {
                        bothSettling.resolve();
                    }
                    await endBothCallbacks.promise;
                },
            })
            .execute(undefined);
    }

    const tapPurchase = purchase(tap.promise, tapGarden);
    const chipPurchase = purchase(chip.promise, chipGarden);
    tap.resolve('tap');
    chip.resolve('chip');

    await bothSettling.promise;
    assert.equal(client.isMutating({ mutationKey }), 2);
    assert.deepEqual(invalidated, []);
    endBothCallbacks.resolve();
    await Promise.all([tapPurchase, chipPurchase]);
    assert.deepEqual(invalidated, [
        tapGarden,
        chipGarden,
        currentAccountKeys,
        tutorialChecklistKeys,
    ]);
    client.clear();
});
