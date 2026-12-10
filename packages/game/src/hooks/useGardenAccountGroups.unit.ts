import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { currentGardenKeys } from './currentGardenData';
import {
    gardenAccountGroupsKeys,
    gardenAccountGroupsQueryOptions,
} from './useGardenAccountGroups';
import { useGardensKeys } from './useGardens';

const currentAccountGardens = [{ id: 8, name: 'Selected' }];
const items = [
    { accountId: 'owner', gardens: currentAccountGardens, isCurrent: true },
];
const page = { items, nextCursor: null };
const snapshot = {
    ...page,
    scene: {
        currentAccountGardens,
        garden: {
            id: 8,
            name: 'Selected',
            latitude: 45,
            longitude: 16,
            raisedBeds: [],
            stacks: { 3: { 2: [{ id: 'grass', name: 'Block_Grass' }] } },
        },
    },
};

test('a cold scene fills the ordinary garden caches; later group refreshes only fetch groups', async (t) => {
    const client = new QueryClient();
    const requests: string[] = [];
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        const { search } = new URL(input);
        requests.push(search);
        return Response.json(search ? snapshot : page);
    });
    const options = gardenAccountGroupsQueryOptions({
        queryClient: client,
        selectedGardenId: 8,
        winterMode: 'summer',
    });
    assert.deepEqual(await client.fetchQuery(options), items);
    assert.deepEqual(
        client.getQueryData(useGardensKeys),
        currentAccountGardens,
    );
    const key = currentGardenKeys('summer', 8);
    assert.deepEqual(
        client.getQueryData<{ location: unknown }>(key)?.location,
        { lat: 45, lon: 16 },
    );
    await client.invalidateQueries({
        queryKey: gardenAccountGroupsKeys,
        exact: true,
    });
    await client.fetchQuery(options);
    assert.deepEqual(requests, ['?scene=true&gardenId=8', '']);
});

test('a late bootstrap preserves updates made to the owned list and garden', async (t) => {
    const client = new QueryClient();
    const key = currentGardenKeys('summer', 8);
    t.mock.method(globalThis, 'fetch', async () => {
        client.setQueryData(useGardensKeys, ['edited list']);
        client.setQueryData(key, { name: 'edited snapshot' });
        return Response.json(snapshot);
    });
    await client.fetchQuery(
        gardenAccountGroupsQueryOptions({
            queryClient: client,
            selectedGardenId: null,
            winterMode: 'summer',
        }),
    );
    assert.deepEqual(client.getQueryData(useGardensKeys), ['edited list']);
    assert.deepEqual(client.getQueryData(key), { name: 'edited snapshot' });
});

test('a failed snapshot falls back to all picker pages without filling partial garden caches', async (t) => {
    const client = new QueryClient();
    const requests: string[] = [];
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        const { search } = new URL(input);
        requests.push(search);
        if (search.includes('scene'))
            return new Response(null, { status: 500 });
        return Response.json(
            search ? page : { items: [], nextCursor: 'second' },
        );
    });
    assert.deepEqual(
        await client.fetchQuery(
            gardenAccountGroupsQueryOptions({
                queryClient: client,
                selectedGardenId: null,
                winterMode: 'summer',
            }),
        ),
        items,
    );
    assert.deepEqual(requests, ['?scene=true', '', '?cursor=second']);
    assert.equal(client.getQueryData(useGardensKeys), undefined);
});
