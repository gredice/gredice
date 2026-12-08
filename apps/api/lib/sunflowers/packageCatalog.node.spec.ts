import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import * as storage from '@gredice/storage';

const mainPackage = {
    entityId: 1,
    code: 'main',
    name: 'Glavni paket',
    tag: null,
    descriptionShort: null,
    descriptionLong: null,
    cta: null,
    displayOrder: 1,
    priceCents: 349,
    priceEur: 3.49,
    currency: 'EUR',
    sunflowers: 300,
    baseSunflowers: 300,
    bonusSunflowers: 0,
    bonusPercentage: 0,
    role: 'main',
    isActive: true,
    isOneTime: false,
    oneTimeScope: null,
    upsellTriggerCode: null,
    showInPrimaryList: true,
    stripeLookupKey: null,
} satisfies storage.SunflowerPackage;
const initialOffer = {
    ...mainPackage,
    entityId: 2,
    code: 'starter',
    role: 'initial_one_time',
    isOneTime: true,
    oneTimeScope: 'account',
} satisfies storage.SunflowerPackage;

const eligibility = mock.fn(
    async (_accountId: string, packages: storage.SunflowerPackage[]) =>
        packages.map((pkg) =>
            pkg.isOneTime
                ? {
                      ...pkg,
                      eligible: false,
                      ineligibleReason: 'already_purchased' as const,
                  }
                : { ...pkg, eligible: true },
        ),
);
mock.module('@gredice/storage', {
    exports: {
        ...storage,
        getSunflowerPackages: async () => [mainPackage, initialOffer],
        getSunflowerPackageEligibilityForAccount: eligibility,
    },
});

const {
    getSunflowerPackageCatalogPage,
    sunflowerPackageCatalogResponseSchema,
} = await import('./packageCatalog');

test('pages same-rank packages while preserving pricing, group membership and eligibility', async () => {
    const first = await getSunflowerPackageCatalogPage('checkout', 'account', {
        limit: 1,
    });
    const decoded = sunflowerPackageCatalogResponseSchema.parse(first);
    assert.deepEqual(decoded.groups, {
        initialOffer: [],
        main: ['main'],
        upsell: [],
    });
    assert.equal(decoded.items[0]?.priceCents, 349);
    assert.equal(decoded.items[0]?.priceEur, 3.49);
    assert.ok(first.nextCursor);
    assert.deepEqual(eligibility.mock.calls[0]?.arguments[1], [mainPackage]);

    await assert.rejects(
        getSunflowerPackageCatalogPage('checkout', 'another-account', {
            cursor: first.nextCursor,
            limit: 1,
        }),
        { name: 'InvalidCursorError' },
    );
    const next = await getSunflowerPackageCatalogPage('checkout', 'account', {
        cursor: first.nextCursor,
        limit: 1,
    });
    assert.deepEqual(next.groups, {
        initialOffer: ['starter'],
        main: [],
        upsell: [],
    });
    assert.equal(next.items[0]?.eligible, false);
    assert.equal(next.items[0]?.ineligibleReason, 'already_used');
    assert.equal(next.nextCursor, null);
    assert.deepEqual(eligibility.mock.calls[1]?.arguments[1], [initialOffer]);
});
