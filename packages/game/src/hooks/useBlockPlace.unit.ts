import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { cancelBlockPlacementQueries } from './useBlockPlace';
import { currentAccountKeys } from './useCurrentAccount';
import { currentGardenKeys } from './useCurrentGarden';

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
