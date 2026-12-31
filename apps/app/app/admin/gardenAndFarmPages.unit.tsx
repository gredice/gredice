import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import React from 'react';
import { renderToReadableStream } from 'react-dom/server';

// Shared UI components compile to React.createElement outside the Next build.
Object.assign(globalThis, { React });

const date = new Date('2026-12-01T08:00:00Z');
const record = { isDeleted: false, createdAt: date, updatedAt: date };
function raisedBed(id: number, name: string) {
    return {
        ...record,
        id,
        name,
        physicalId: String(id),
        status: 'active',
        accountId: null,
        gardenId: 12,
        fields: [],
        plantings: [],
        latestPhotoOperation: null,
        weedState: null,
    };
}
// The repository also looks beds up by a numeric garden ID.
const bedsByGarden = new Map([
    [12, [raisedBed(1, 'Sjeverna gredica'), raisedBed(2, 'Južna gredica')]],
]);
const getGarden = mock.fn(async (_id: number) => ({
    ...record,
    id: 12,
    name: 'Vrt uz rijeku',
    accountId: null,
    previewImage: null,
    isPublic: false,
}));
const getFarm = mock.fn(async (_id: number) => ({
    ...record,
    id: 7,
    name: 'Farma uz rijeku',
    latitude: 45.8,
    longitude: 16,
    slackChannelId: null,
    snowAccumulation: 0,
}));
const getFarmUsers = mock.fn(async (_id: number) => []);

mock.module('server-only', { exports: {} });
mock.module('@gredice/storage', {
    exports: {
        ...(await import('@gredice/storage')),
        getGarden,
        getRaisedBeds: async (id: number) => bedsByGarden.get(id) ?? [],
        getAccountDisplayNames: async () => new Map(),
        getFarm,
        getFarmUsers,
        getUsers: async () => [],
    },
});
mock.module('../../lib/auth/auth.ts', {
    exports: { auth: async () => ({}) },
});
mock.module('../../components/admin/navigation/index.ts', {
    exports: { AdminPageHeader: () => null },
});
mock.module('../../components/admin/RelatedKnowledge.tsx', {
    exports: { RelatedKnowledge: () => null },
});
// Its artwork needs an image bundler.
mock.module('@gredice/ui/RaisedBedIcon', {
    exports: { RaisedBedIcon: () => null },
});
const { default: GardenPage } = await import('./gardens/[gardenId]/page.tsx');
const { default: FarmPage } = await import('./farms/[farmId]/page.tsx');

function gardenPage(gardenId: string) {
    return GardenPage({
        params: Promise.resolve({ gardenId }),
        searchParams: Promise.resolve({}),
    });
}

function farmPage(farmId: string) {
    return FarmPage({
        params: Promise.resolve({ farmId }),
        searchParams: Promise.resolve({}),
    });
}

async function html(page: Promise<React.ReactNode>) {
    return new Response(await renderToReadableStream(await page)).text();
}

test('the garden page lists the raised beds of its garden', async () => {
    const page = await html(gardenPage('12'));
    const names = ['Sjeverna gredica', 'Južna gredica'];

    assert.deepEqual(
        names.filter((name) => page.includes(name)),
        names,
    );
});

test('the farm page reads its records by a numeric ID', async () => {
    await html(farmPage('7'));

    assert.deepEqual(getFarm.mock.calls[0]?.arguments, [7]);
    assert.deepEqual(getFarmUsers.mock.calls[0]?.arguments, [7]);
});

test('an invalid ID is not found without a database query', async () => {
    getGarden.mock.resetCalls();
    getFarm.mock.resetCalls();
    for (const id of ['abc', '0', '-7', '1.5', '7a', '2147483648']) {
        for (const page of [gardenPage, farmPage]) {
            await assert.rejects(page(id), {
                digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
            });
        }
    }
    assert.equal(getGarden.mock.callCount(), 0);
    assert.equal(getFarm.mock.callCount(), 0);
});
