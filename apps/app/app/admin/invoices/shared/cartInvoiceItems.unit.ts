import assert from 'node:assert/strict';
import test from 'node:test';
import {
    calculateInvoiceAmounts,
    findInvoiceProblem,
} from '@gredice/js/invoices';
import { cartUnitPrice } from '../../shopping-carts/cartPrice';
import { cartInvoiceItems, cartTotalLabel } from './cartInvoiceItems';

const sort = {
    id: 1,
    information: { plant: { id: 2, prices: { perPlant: 3.99 } } },
};
const operation = { id: 3, prices: { perOperation: 1.99 } };

test('an offer from a cart adds up to the total on the cart page', () => {
    const cart = [
        { entity: sort, amount: 3 },
        { entity: operation, amount: 2 },
    ].map(({ entity, amount }) => ({
        amount,
        entityName: `Stavka ${entity.id}`,
        unitPrice: cartUnitPrice(entity, 'eur') ?? null,
    }));

    const lines = cartInvoiceItems(cart);
    assert.deepEqual(
        lines.map(({ quantity, unitPrice }) => [quantity, unitPrice]),
        [
            ['3', '3.99'],
            ['2', '1.99'],
        ],
    );
    assert.equal(calculateInvoiceAmounts(lines, false).totalAmount, '15.95');
    assert.equal(cartTotalLabel(cart), '15,95\u00a0€');
});

test('a line without a known price stays empty and cannot be saved', () => {
    const cart = [
        { amount: 1, entityName: 'Salata', unitPrice: 2 },
        { amount: 1, entityName: 'Nepoznato', unitPrice: null },
    ];

    const lines = cartInvoiceItems(cart);
    assert.deepEqual(
        lines.map(({ unitPrice, isPriceUnknown }) => [
            unitPrice,
            isPriceUnknown,
        ]),
        [
            ['2.00', false],
            ['', true],
        ],
    );
    assert.equal(
        findInvoiceProblem(lines, false),
        'Stavka 2: upiši jediničnu cijenu.',
    );
    assert.equal(cartTotalLabel(cart), 'Cijena nepoznata');
});
