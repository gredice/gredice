import assert from 'node:assert/strict';
import test from 'node:test';
import {
    type OutletOfferWithAvailability,
    publicOutletOffersAt,
} from '@gredice/storage';
import { createOutletRoutes } from '../../app/api/_handlers/outletRoutes';
import { apiTestApp } from '../http/apiRouteTestUtils';

test('a shared inventory respects scheduled opening, regular and checkout-protected holds, and expiry on every request', async (t) => {
    const now = new Date('2026-12-03T17:00:00Z');
    t.mock.timers.enable({ apis: ['Date'], now });
    const item: OutletOfferWithAvailability = {
        id: 1,
        plantSortId: 101,
        sowingDate: now,
        initialPlantStatus: 'sprouted',
        imageUrls: [],
        outletPriceCents: 500,
        comparePriceCents: null,
        quantity: 3,
        remainingQuantity: 3,
        reservedQuantity: 0,
        soldQuantity: 0,
        startAt: new Date(now.getTime() - 10_000),
        endAt: new Date(now.getTime() + 5_000),
        status: 'published',
        adminNotes: 'private admin notes',
        createdAt: now,
        updatedAt: now,
        isDeleted: false,
    };

    const inventory = [
        {
            offer: {
                ...item,
                startAt: new Date(now.getTime() + 1000),
                quantity: 3,
            },
            soldQuantity: 1,
            holds: [
                { quantity: 1, expiresAt: new Date(now.getTime() + 2000) },
                { quantity: 1, expiresAt: null },
            ],
        },
    ];
    const api = apiTestApp(
        createOutletRoutes({
            listOffers: async ({ includeSoldOut = false } = {}) =>
                publicOutletOffersAt(inventory, new Date(), includeSoldOut),
            loadPlantSorts: async () =>
                new Map([[101, { id: 101, information: { name: 'Sadnica' } }]]),
        }),
    );
    const list = async (suffix = '') =>
        (await (await api.request(`/offers${suffix}`)).json()).items;
    assert.deepEqual(await list('?includeSoldOut=true'), []);
    t.mock.timers.tick(1000);
    assert.deepEqual(await list(), []);
    assert.deepEqual(
        (await list('?includeSoldOut=true')).map(
            ({ remainingQuantity }: { remainingQuantity: number }) =>
                remainingQuantity,
        ),
        [0],
    );
    assert.equal((await api.request('/offers/1')).status, 404);
    t.mock.timers.tick(1000);
    const [available] = await list();
    assert.equal(available.remainingQuantity, 1);
    assert.equal(available.reservedQuantity, 1);
    assert.ok(!('adminNotes' in available));
    assert.equal((await api.request('/offers/1')).status, 200);
    t.mock.timers.tick(3000);
    assert.deepEqual(await list('?includeSoldOut=true'), []);
    assert.equal((await api.request('/offers/1')).status, 404);
});
