import assert from 'node:assert/strict';
import test from 'node:test';
import { createPricingRoutes } from '../../app/api/_handlers/pricingRoutes';
import { GET as publish } from '../../app/api/internal/cron/publish-price-list/route';
import { apiTestApp } from '../http/apiRouteTestUtils';

test('public pricing responds without authentication and preserves unknown reference prices', async () => {
    const entries = [
        {
            key: 'plant:1',
            entityId: 1,
            entityTypeName: 'plant',
            name: 'Uzgoj rajčice',
            price: 5,
            currency: 'EUR',
            unit: 'biljka',
            available: true,
            specialSale: '',
            anchorPrice: null,
        },
    ];
    const response = await apiTestApp(
        createPricingRoutes(async () => entries),
    ).request('/');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        items: entries,
        nextCursor: null,
    });
});

test('failed pricing loads do not become a successful empty catalog', async (t) => {
    const failure = new Error('unavailable');
    const logError = t.mock.method(console, 'error', () => {});
    const route = apiTestApp(
        createPricingRoutes(async () => {
            throw failure;
        }),
    );
    const response = await route.request('/');
    assert.equal(response.status, 500);
    assert.equal(response.headers.get('Cache-Control'), null);
    assert.deepEqual(logError.mock.calls[0]?.arguments, [failure]);
});

test('price-list publication rejects unauthenticated requests even without a configured secret', async () => {
    const secret = process.env.CRON_SECRET;
    try {
        delete process.env.CRON_SECRET;
        assert.equal(
            (
                await publish(
                    new Request(
                        'https://api.example.test/api/internal/cron/publish-price-list',
                        { headers: { authorization: 'Bearer undefined' } },
                    ),
                )
            ).status,
            401,
        );
        process.env.CRON_SECRET = 'test-only-secret';
        assert.equal(
            (
                await publish(
                    new Request(
                        'https://api.example.test/api/internal/cron/publish-price-list',
                    ),
                )
            ).status,
            401,
        );
    } finally {
        if (secret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = secret;
    }
});
