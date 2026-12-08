import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    getAbandonedRaisedBedCartNote,
    getCartMinimumOrderNote,
    getEffectiveInventoryAvailability,
    getMinimumOrderNote,
    getNewRaisedBedPlantingNotes,
    getPendingInventoryCartItemIds,
    getTotalCartValueCents,
    hasBlockingOpenItemsForRaisedBed,
    hasEnoughInventoryForCartItem,
} from './cartInfo';

const pendingInventoryItem = {
    id: 41,
    amount: 2,
    currency: 'inventory',
    entityId: '7',
    entityTypeName: 'plantSort',
    status: 'new',
};

const pendingInventoryConsumption = {
    cartItemId: 41,
    source: 'shoppingCartItem:41',
    entityId: '7',
    entityTypeName: 'plantSort',
    amount: 2,
};

describe('getEffectiveInventoryAvailability', () => {
    it('credits a matching pending checkout consumption back to availability', () => {
        const availability = getEffectiveInventoryAvailability(
            [pendingInventoryItem],
            [
                {
                    entityId: '7',
                    entityTypeName: 'plantSort',
                    amount: 1,
                },
            ],
            [pendingInventoryConsumption],
        );

        assert.strictEqual(availability.get('plantSort-7'), 3);
    });

    it('does not credit a completed checkout consumption', () => {
        const availability = getEffectiveInventoryAvailability(
            [{ ...pendingInventoryItem, status: 'paid' }],
            [
                {
                    entityId: '7',
                    entityTypeName: 'plantSort',
                    amount: 1,
                },
            ],
            [pendingInventoryConsumption],
        );

        assert.strictEqual(availability.get('plantSort-7'), 1);
    });

    it('rejects a mismatched checkout source', () => {
        assert.throws(
            () =>
                getEffectiveInventoryAvailability(
                    [pendingInventoryItem],
                    [],
                    [
                        {
                            ...pendingInventoryConsumption,
                            source: 'shoppingCartItem:42',
                        },
                    ],
                ),
            /source mismatch/,
        );
    });

    it('rejects a consumption for a different inventory item', () => {
        assert.throws(
            () =>
                getEffectiveInventoryAvailability(
                    [pendingInventoryItem],
                    [],
                    [
                        {
                            ...pendingInventoryConsumption,
                            entityId: '8',
                        },
                    ],
                ),
            /item mismatch/,
        );
    });

    it('rejects a consumption with a different amount', () => {
        assert.throws(
            () =>
                getEffectiveInventoryAvailability(
                    [pendingInventoryItem],
                    [],
                    [{ ...pendingInventoryConsumption, amount: 1 }],
                ),
            /amount mismatch/,
        );
    });
});

describe('getPendingInventoryCartItemIds', () => {
    it('skips inventory reads for sunflower-only and already-paid carts', () => {
        assert.deepStrictEqual(
            getPendingInventoryCartItemIds([
                { id: 1, currency: 'sunflower', status: 'new' },
                { id: 2, currency: 'inventory', status: 'paid' },
            ]),
            [],
        );
        assert.deepStrictEqual(
            getPendingInventoryCartItemIds([
                { id: 3, currency: 'inventory', status: 'new' },
            ]),
            [3],
        );
    });
});

describe('hasEnoughInventoryForCartItem', () => {
    it('does not reject a paid inventory item based on the current balance', () => {
        assert.strictEqual(
            hasEnoughInventoryForCartItem(
                { ...pendingInventoryItem, status: 'paid' },
                0,
            ),
            true,
        );
        assert.strictEqual(
            hasEnoughInventoryForCartItem(pendingInventoryItem, 1),
            false,
        );
    });
});

describe('getNewRaisedBedPlantingNotes', () => {
    const first = { id: 21, name: 'Plavi Vjetar', status: 'new' };
    const second = { id: 22, name: 'Zelena Magla', status: 'new' };
    const active = { id: 23, name: 'Mirna Sezona', status: 'active' };
    const beds = [first, second, active];

    function plantings(raisedBedId: number, count: number) {
        return Array.from({ length: count }, (_item, index) => ({
            id: raisedBedId * 100 + index,
            raisedBedId,
            entityTypeName: 'plantSort',
            status: 'new',
        }));
    }

    it('requires nine planting entries for one new bed', () => {
        assert.deepEqual(
            getNewRaisedBedPlantingNotes(plantings(first.id, 8), beds),
            ['Za postavljanje gredice „Plavi Vjetar” dodaj još 1 sadnju.'],
        );
        assert.deepEqual(
            getNewRaisedBedPlantingNotes(plantings(first.id, 9), beds),
            [],
        );
    });

    it('does not pool planting entries across beds', () => {
        assert.deepEqual(
            getNewRaisedBedPlantingNotes(
                [...plantings(first.id, 10), ...plantings(second.id, 8)],
                beds,
            ),
            ['Za postavljanje gredice „Zelena Magla” dodaj još 1 sadnju.'],
        );
        assert.deepEqual(
            getNewRaisedBedPlantingNotes(
                [...plantings(first.id, 5), ...plantings(second.id, 4)],
                beds,
            ),
            [
                'Za postavljanje gredice „Plavi Vjetar” dodaj još 4 sadnje.',
                'Za postavljanje gredice „Zelena Magla” dodaj još 5 sadnji.',
            ],
        );
        assert.deepEqual(
            getNewRaisedBedPlantingNotes(
                [...plantings(first.id, 9), ...plantings(second.id, 9)],
                beds,
            ),
            [],
        );
    });

    it('counts unpaid planting entries only and ignores beds without an open purchase', () => {
        assert.deepEqual(
            getNewRaisedBedPlantingNotes(
                [
                    ...plantings(first.id, 8),
                    ...plantings(active.id, 9),
                    {
                        id: 1,
                        raisedBedId: first.id,
                        entityTypeName: 'operation',
                        status: 'new',
                    },
                    {
                        id: 2,
                        raisedBedId: first.id,
                        entityTypeName: 'plantSort',
                        status: 'paid',
                    },
                    {
                        id: 3,
                        raisedBedId: second.id,
                        entityTypeName: 'plantSort',
                        status: 'paid',
                    },
                ],
                beds,
            ),
            ['Za postavljanje gredice „Plavi Vjetar” dodaj još 1 sadnju.'],
        );
    });

    it('resumes a bed only if every planting in that bed already started', () => {
        const alreadyStarted = plantings(first.id, 4).map((item) => item.id);
        assert.deepEqual(
            getNewRaisedBedPlantingNotes(
                [
                    ...plantings(first.id, 4),
                    ...plantings(second.id, 8),
                    {
                        id: 4,
                        raisedBedId: second.id,
                        entityTypeName: 'operation',
                        status: 'new',
                    },
                ],
                beds,
                new Set([...alreadyStarted, 4]),
            ),
            ['Za postavljanje gredice „Zelena Magla” dodaj još 1 sadnju.'],
        );
        assert.deepEqual(
            getNewRaisedBedPlantingNotes(
                plantings(first.id, 5),
                beds,
                new Set(alreadyStarted),
            ),
            ['Za postavljanje gredice „Plavi Vjetar” dodaj još 4 sadnje.'],
        );
    });
});

describe('getAbandonedRaisedBedCartNote', () => {
    it('explains that abandoned raised beds cannot receive new work', () => {
        assert.strictEqual(
            getAbandonedRaisedBedCartNote('Gredica 12'),
            'Gredica 12 je napuštena zbog neaktivnosti. Nove sjetve i radnje više nisu dostupne za ovu gredicu.',
        );
    });
});

describe('hasBlockingOpenItemsForRaisedBed', () => {
    const mappedOperation = {
        id: 71,
        entityTypeName: 'operation',
        raisedBedId: 9,
        status: 'new',
    };

    it('lets direct and mixed retries continue for a durably mapped operation', () => {
        assert.strictEqual(
            hasBlockingOpenItemsForRaisedBed(
                [mappedOperation],
                9,
                new Set([mappedOperation.id]),
            ),
            false,
        );
    });

    it('still blocks unmapped operations and planting items on an abandoned bed', () => {
        assert.strictEqual(
            hasBlockingOpenItemsForRaisedBed([mappedOperation], 9, new Set()),
            true,
        );
        assert.strictEqual(
            hasBlockingOpenItemsForRaisedBed(
                [
                    mappedOperation,
                    {
                        id: 72,
                        entityTypeName: 'plantSort',
                        raisedBedId: 9,
                        status: 'new',
                    },
                ],
                9,
                new Set([mappedOperation.id]),
            ),
            true,
        );
    });

    it('lets a direct-currency item resume after its durable payment effect', () => {
        const plantingItem = {
            id: 72,
            entityTypeName: 'plantSort',
            raisedBedId: 9,
            status: 'new',
        };
        assert.strictEqual(
            hasBlockingOpenItemsForRaisedBed(
                [plantingItem],
                9,
                new Set(),
                new Set([plantingItem.id]),
            ),
            false,
        );
    });
});

describe('getMinimumOrderNote', () => {
    it('blocks positive totals below one euro', () => {
        assert.strictEqual(
            getMinimumOrderNote(99),
            'Minimalna vrijednost narudžbe je 1 €.',
        );
    });

    it('allows an empty total and totals of at least one euro', () => {
        assert.strictEqual(getMinimumOrderNote(0), null);
        assert.strictEqual(getMinimumOrderNote(100), null);
        assert.strictEqual(getMinimumOrderNote(101), null);
    });
});

describe('getCartMinimumOrderNote', () => {
    const outletItem = {
        amount: 1,
        currency: 'eur',
        shopData: { price: 1, discountPrice: 0.75 },
        status: 'new',
        outlet: { status: 'held' },
    };

    it('allows a single qualifying Outlet seedling below the ordinary minimum', () => {
        assert.strictEqual(getCartMinimumOrderNote([outletItem]), null);
    });

    it('offers Suncokreti when the Outlet total is below the card network limit', () => {
        const lowPrice = { ...outletItem, shopData: { discountPrice: 0.49 } };
        assert.match(
            getCartMinimumOrderNote([lowPrice]) ?? '',
            /odaberi plaćanje suncokretima/,
        );
        assert.strictEqual(
            getCartMinimumOrderNote([{ ...lowPrice, currency: 'sunflower' }]),
            null,
        );
    });

    it('retains the ordinary minimum when the cart also contains a non-Outlet EUR line', () => {
        assert.strictEqual(
            getCartMinimumOrderNote([
                outletItem,
                {
                    amount: 1,
                    currency: 'eur',
                    shopData: { price: 0.1 },
                    status: 'new',
                },
            ]),
            'Minimalna vrijednost narudžbe je 1 €.',
        );
    });
});

describe('getTotalCartValueCents', () => {
    it('sums cent-denominated line items without floating-point drift', () => {
        const totalCartValueCents = getTotalCartValueCents([
            {
                amount: 1,
                currency: 'eur',
                shopData: { price: 0.06 },
                status: 'new',
            },
            {
                amount: 1,
                currency: 'eur',
                shopData: { price: 0.57 },
                status: 'new',
            },
            {
                amount: 1,
                currency: 'eur',
                shopData: { price: 0.37 },
                status: 'new',
            },
        ]);

        assert.strictEqual(totalCartValueCents, 100);
        assert.strictEqual(getMinimumOrderNote(totalCartValueCents), null);
    });
});
