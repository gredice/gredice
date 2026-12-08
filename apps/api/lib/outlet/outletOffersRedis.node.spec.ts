import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import {
    bustPublicOutletOffersCache,
    type OutletOfferWithAvailability,
} from '@gredice/storage';
import { createOutletRoutes } from '../../app/api/_handlers/outletRoutes';
import { apiTestApp } from '../http/apiRouteTestUtils';

test('Outlet Redis hits skip database and catalogue reads and respect expiry and publication invalidation', async (t) => {
    const stored = new Map<string, unknown>();
    const expirations: number[] = [];
    const redis = createServer(async (request, response) => {
        let body = '';
        for await (const chunk of request) body += chunk;
        const commands: unknown = JSON.parse(body);
        assert.ok(Array.isArray(commands));
        function execute(command: unknown) {
            assert.ok(Array.isArray(command));
            const [name, key, value, expiration, ttl] = command;
            assert.equal(typeof name, 'string');
            assert.equal(typeof key, 'string');
            switch (name.toLowerCase()) {
                case 'get':
                    return { result: stored.get(key) ?? null };
                case 'set':
                    assert.equal(String(expiration).toLowerCase(), 'ex');
                    expirations.push(Number(ttl));
                    stored.set(key, value);
                    return { result: 'OK' };
                case 'del':
                    return { result: Number(stored.delete(key)) };
                default:
                    throw new Error(`Unexpected Redis command ${name}`);
            }
        }
        response.setHeader('content-type', 'application/json');
        response.end(
            JSON.stringify(
                typeof commands[0] === 'string'
                    ? execute(commands)
                    : commands.map(execute),
            ),
        );
    });
    await new Promise<void>((resolve) => redis.listen(0, '127.0.0.1', resolve));
    const address = redis.address();
    assert.ok(address && typeof address === 'object');
    process.env.GREDICE_SILO_KV_REST_API_URL = `http://127.0.0.1:${address.port}`;
    process.env.GREDICE_SILO_KV_REST_API_TOKEN = 'local-test-token';
    t.after(async () => {
        delete process.env.GREDICE_SILO_KV_REST_API_URL;
        delete process.env.GREDICE_SILO_KV_REST_API_TOKEN;
        await new Promise<void>((resolve) => redis.close(() => resolve()));
    });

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
    let catalogueReads = 0;
    let detailsReads = 0;
    const listReads: boolean[] = [];
    const api = apiTestApp(
        createOutletRoutes({
            listOffers: async ({ includeSoldOut = false } = {}) => {
                listReads.push(includeSoldOut);
                return includeSoldOut
                    ? [item, { ...item, id: 2, remainingQuantity: 0 }]
                    : [item];
            },
            findOffer: async () => {
                detailsReads++;
                return item;
            },
            loadPlantSorts: async () => {
                catalogueReads++;
                return new Map([
                    [101, { id: 101, information: { name: 'Sadnica' } }],
                ]);
            },
        }),
    );

    const availResponse = await api.request('/offers');
    assert.equal(availResponse.status, 200);
    const available = await availResponse.json();
    const all = await (await api.request('/offers?includeSoldOut=true')).json();
    assert.equal(available.items.length, 1);
    assert.equal(all.items.length, 2);
    assert.equal(available.items[0].endAt, item.endAt.toISOString());
    assert.deepEqual(await (await api.request('/offers')).json(), available);
    assert.deepEqual(
        await (await api.request('/offers?includeSoldOut=true')).json(),
        all,
    );
    assert.deepEqual(listReads, [false, true]);
    assert.equal(catalogueReads, 2);
    assert.equal(stored.size, 2);
    assert.ok(expirations.every((ttl) => ttl >= 13 && ttl <= 17));
    assert.doesNotMatch(
        JSON.stringify([...stored.values()]),
        /private admin notes/,
    );
    assert.equal((await api.request('/offers/1')).status, 200);
    assert.equal(detailsReads, 1);

    t.mock.timers.setTime(now.getTime() + 5_000);
    assert.deepEqual(await (await api.request('/offers')).json(), {
        items: [],
        nextCursor: null,
    });
    assert.deepEqual(listReads, [false, true]);
    await bustPublicOutletOffersCache();
    assert.equal(stored.size, 0);
    assert.deepEqual(await (await api.request('/offers')).json(), {
        items: [],
        nextCursor: null,
    });
    assert.deepEqual(listReads, [false, true, false]);
});
