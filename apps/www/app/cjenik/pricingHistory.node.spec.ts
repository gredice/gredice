import assert from 'node:assert/strict';
import test from 'node:test';
import type { EntityPriceHistoryRequest } from '@gredice/storage';
import {
    buildDeliveryPricingRows,
    buildOperationPricingRows,
    buildPlantPricingRows,
} from './pricingRows';

test('only active package display fields and available public price paths reach the shared readers', async (t) => {
    const publicCatalogTables = ['catalog'];
    const offer = {
        entityId: 1,
        priceEur: 5,
        isActive: true,
        code: 'main',
        stripeLookupKey: 'private',
        eligible: true,
        oneTimeScope: 'account',
    };
    let offers = [offer];
    let payload: unknown;
    let hit: unknown;
    const history = t.mock.fn(
        async (_requests: EntityPriceHistoryRequest[]) => ({}),
    );
    t.mock.module('@gredice/storage', {
        exports: {
            publicCatalogTables,
            getPublishedSunflowerPackages: async () => offers,
            publicReadCached: async (
                key: string,
                read: () => Promise<unknown>,
                tables: string[],
            ) => {
                assert.equal(key, 'cjenik:active-packages:v1');
                assert.equal(tables, publicCatalogTables);
                if (hit) return hit;
                payload = await read();
                return payload;
            },
            getPublicCatalogPriceHistory: history,
        },
    });
    const { getPublicSunflowerPackages } = await import(
        '../../lib/sunflowerPackages'
    );
    const { getPricingCatalogHistory } = await import('./pricingHistory');
    const sunflowerPackages = await getPublicSunflowerPackages();
    assert.doesNotMatch(
        JSON.stringify(payload),
        /stripeLookupKey|private|eligible|oneTimeScope/,
    );
    const locations = [
        {
            id: 8,
            information: { label: 'D' },
            delivery: { freeRadius: 1, zoneRadius: 2 },
            prices: { pricePerKilometer: 0 },
        },
    ];
    const input = {
        sunflowerPackages,
        plantRows: buildPlantPricingRows(
            [0, 2, 3, 9].map((id) => ({
                id,
                information: { name: 'A' },
                store: { availableInStore: id !== 9 },
                prices: { perPlant: id === 3 ? 0 : 1 },
            })),
            [{ id: 4, information: { name: 'B' }, prices: { perPlant: 2 } }],
        ),
        operationRows: buildOperationPricingRows(
            [5, 6, 7].map((id) => ({
                id,
                information: { label: 'C' },
                attributes: { internal: id === 5 },
                prices: { perOperation: id === 6 ? 0 : 3 },
            })),
        ),
        deliveryRows: buildDeliveryPricingRows(locations, '/dostava'),
    };
    await getPricingCatalogHistory(input);
    assert.deepEqual(
        history.mock.calls[0].arguments[0].map((r) => [
            r.key,
            r.attributeCategory,
            r.attributeName,
            r.currentPrice,
        ]),
        [
            ['sunflowerPackage:1', 'pricing', 'priceEur', 5],
            ['plant:2', 'prices', 'perPlant', 1],
            ['plantSort:4', 'prices', 'perPlant', 2],
            ['operation:7', 'prices', 'perOperation', 3],
            ['hqLocations:8', 'prices', 'pricePerKilometer', 0.2],
        ],
    );

    history.mock.mockImplementationOnce(async () => {
        throw new Error('test outage');
    });
    t.mock.method(console, 'error', () => {});
    const fallback = await getPricingCatalogHistory(input);
    assert.deepEqual(fallback['plant:2'], {
        lowestPrice: 1,
        lastChangedAt: null,
    });
    assert.equal(fallback['operation:5'], undefined);

    hit = [{ ...offer, priceEur: 1, isActive: false }];
    assert.deepEqual(await getPublicSunflowerPackages(), sunflowerPackages);
    hit = [offer];
    assert.deepEqual(await getPublicSunflowerPackages(), sunflowerPackages);
    hit = undefined;
    offers = Array.from({ length: 129 }, (_, index) => ({
        ...offer,
        entityId: index + 1,
    }));
    assert.equal((await getPublicSunflowerPackages()).length, 129);
    assert.equal(payload, null);
});
