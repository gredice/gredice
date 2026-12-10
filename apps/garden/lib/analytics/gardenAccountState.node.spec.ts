import assert from 'node:assert/strict';
import test from 'node:test';
import { authCurrentUserQueryKeys } from '@gredice/ui/auth/currentUser';
import { QueryClient } from '@tanstack/react-query';
import { gardenAccountState } from './gardenAccountState';

test('Garden accounts are classified at capture time without fetching claims', async () => {
    const cache = new QueryClient();
    assert.equal(gardenAccountState(cache), 'unknown');
    assert.equal(cache.getQueryCache().getAll().length, 0);
    for (const [data, expected] of [
        [{ isLogginedIn: false, claimsUnavailable: true }, 'unknown'],
        [{ isLogginedIn: false }, 'signed_out'],
        [
            { isLogginedIn: true, user: { id: 'guest', isTemporary: true } },
            'temporary',
        ],
        [
            {
                isLogginedIn: true,
                user: { id: 'registered', isTemporary: false },
            },
            'registered',
        ],
        [{ isLogginedIn: true, user: { id: 'legacy' } }, 'unknown'],
    ] as const) {
        cache.setQueryData(authCurrentUserQueryKeys, data);
        assert.equal(gardenAccountState(cache), expected);
    }
    await cache.invalidateQueries({ queryKey: authCurrentUserQueryKeys });
    assert.equal(gardenAccountState(cache), 'unknown');
    cache.clear();
});
