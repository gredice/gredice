import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import type { MiddlewareHandler } from '../http/apiRoute';
import type { AuthVariables } from '../http/authValidator';

test('startup scene reuses the authorized detail and the full current-account garden list', async (t) => {
    let authenticated = false;
    const authorize: MiddlewareHandler<{ Variables: AuthVariables }> = async (
        context,
        next,
    ) => {
        if (!authenticated) return context.text('Unauthorized', 401);
        context.set('authContext', {
            accountId: 'owner',
            userId: 'user',
            user: {
                id: 'user',
                role: 'admin',
                accountIds: ['owner', 'other'],
                isTemporary: false,
            },
        });
        await next();
    };
    t.mock.module(new URL('../http/authValidator.ts', import.meta.url), {
        exports: { authValidator: () => authorize },
    });
    function metadata(id: number, isSandbox: boolean, accountId = 'owner') {
        return {
            id,
            accountId,
            name: String(id),
            isPublic: true,
            isSandbox,
            createdAt: new Date('2026-10-10T09:00:00Z'),
            backgroundPalette: 'blue',
            homeCamera: null,
        };
    }
    const currentGardens = [metadata(6, true), metadata(3, false)];
    const otherGardens = [metadata(9, false, 'other')];
    let defaultGardenId = 3;
    let snapshotAccountId = 'owner';
    const getGarden = t.mock.fn(async (id: number) => ({
        ...metadata(id, id === 6, snapshotAccountId),
        farmId: 1,
        farm: { latitude: 45, longitude: 16 },
        raisedBeds: [],
        previewImage: null,
        previewImages: { day: null, night: null },
        stacks: [{ positionX: 0, positionY: 0, blocks: ['b'] }],
    }));
    const getBlocks = t.mock.fn(async () => [
        { id: 'b', name: 'Stone', paidSunflowers: 12, rotation: 0 },
    ]);
    const getMetadata = t.mock.fn(async (id: string) =>
        id === 'owner' ? currentGardens : otherGardens,
    );
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getAccountUsers: async (accountId: string) => [
                { user: { userName: accountId } },
            ],
            getUser: async () => ({ userName: 'user' }),
            getUserDefaultGarden: async () => ({ id: defaultGardenId }),
            getAccountGardensMetadata: getMetadata,
            getAccountGardensMetadataPage: async () =>
                [...currentGardens].sort((a, b) => a.id - b.id),
            getAccountGardens: async () =>
                assert.fail('Picker metadata replayed raised beds'),
            getGarden,
            getGardenBlocks: getBlocks,
            getAppliedRaisedBedOperationSummariesForGarden: async () => [],
        },
    });
    const { GET: groups } = await import(
        '../../app/api/accounts/gardens/route'
    );
    const { GET: list } = await import('../../app/api/gardens/route');
    const { GET: detail } = await import(
        '../../app/api/gardens/[gardenId]/route'
    );
    const path = 'https://api.gredice.test/api';
    const request = (query = '') =>
        groups(new Request(`${path}/accounts/gardens${query}`), {
            params: Promise.resolve({}),
        });

    assert.equal((await request('?scene=true')).status, 401);
    assert.equal(getMetadata.mock.callCount(), 0);
    authenticated = true;
    for (const query of [
        '?scene=no',
        '?scene=true&gardenId=0',
        '?scene=true&gardenId=no',
    ]) {
        assert.equal((await request(query)).status, 400);
    }
    const picker = await (await request()).json();
    assert.deepEqual(Object.keys(picker).sort(), ['items', 'nextCursor']);
    assert.equal(getGarden.mock.callCount(), 0);
    const first = await (await request('?scene=true&limit=1')).json();
    assert.ok(first.nextCursor);
    assert.equal(first.scene, undefined);
    const last = await (
        await request(`?scene=true&cursor=${first.nextCursor}&limit=1`)
    ).json();
    assert.equal(last.nextCursor, null);
    assert.equal(last.scene, undefined);
    assert.equal(getGarden.mock.callCount(), 0);

    const fullResponse = await request('?scene=true');
    assert.equal(
        fullResponse.headers.get('Cache-Control'),
        'private, no-store',
    );
    const full = await fullResponse.json();
    const previousList = await (
        await list(new Request(`${path}/gardens`), {
            params: Promise.resolve({}),
        })
    ).json();
    const previousDetail = await (
        await detail(new Request(`${path}/gardens/3`), {
            params: Promise.resolve({ gardenId: '3' }),
        })
    ).json();
    assert.deepEqual(full.items, picker.items);
    assert.deepEqual(full.scene.currentAccountGardens, previousList.items);
    assert.deepEqual(full.scene.garden, previousDetail);
    assert.equal(full.scene.garden.stacks['0']['0'][0].paidSunflowers, 12);
    assert.match(full.scene.garden.previewSourceRevision, /^[a-f0-9]{64}$/);
    const selected = await (await request('?scene=true&gardenId=6')).json();
    assert.equal(selected.scene.garden.id, 6);
    const fallback = await (await request('?scene=true&gardenId=44')).json();
    assert.equal(fallback.scene.garden.id, 3);

    defaultGardenId = 9;
    const snapshots = getGarden.mock.callCount();
    for (const query of ['?scene=true', '?scene=true&gardenId=9']) {
        const response = await (await request(query)).json();
        assert.equal(response.scene.garden, null);
        assert.equal(getGarden.mock.callCount(), snapshots);
    }
    // Even an admin's public preview access cannot hydrate a garden that
    // changed accounts between the account metadata and snapshot reads.
    snapshotAccountId = 'other';
    const before = getBlocks.mock.callCount();
    const transferred = await (await request('?scene=true&gardenId=3')).json();
    assert.equal(transferred.scene.garden, null);
    assert.equal(getBlocks.mock.callCount(), before);
    const adminPreview = await (
        await detail(new Request(`${path}/gardens/3`), {
            params: Promise.resolve({ gardenId: '3' }),
        })
    ).json();
    assert.equal(adminPreview.id, 3);
    assert.equal(adminPreview.stacks['0']['0'][0].paidSunflowers, null);

    currentGardens.length = 0;
    otherGardens.length = 0;
    const beforeEmpty = getGarden.mock.callCount();
    const empty = await (await request('?scene=true')).json();
    assert.deepEqual(empty.scene, { garden: null, currentAccountGardens: [] });
    assert.equal(getGarden.mock.callCount(), beforeEmpty);
});
