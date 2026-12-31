import assert from 'node:assert/strict';
import test from 'node:test';
import { findInvoiceMismatch } from './findInvoiceMismatch';

function mismatch(
    [subtotal, totalAmount]: [string, string],
    lineTotals: string[],
    currency = 'eur',
) {
    return findInvoiceMismatch({
        currency,
        invoiceItems: lineTotals.map((totalPrice) => ({ totalPrice })),
        subtotal,
        totalAmount,
    });
}

test('lines that add up to the stored amount need no warning', () => {
    assert.equal(mismatch(['0.30', '0.30'], ['0.1', '0.2']), null);
    assert.equal(mismatch(['26.20', '32.75'], ['6.2', '20']), null);
    assert.equal(mismatch(['0.00', '0.00'], []), null);
});

test('lines that add up to the total with VAT are named too', () => {
    // An offer of 100.00 that got VAT later while the total stayed the same.
    assert.equal(
        mismatch(['80.00', '100.00'], ['100.00']),
        'Stavke ne daju spremljeni iznos. Spremljeno je 80,00\u00a0€ bez PDV-a, a stavke zajedno daju 100,00\u00a0€.',
    );
});

test('other lines are named with both amounts', () => {
    assert.equal(
        mismatch(['1234.50', '1543.13'], ['10.00', '1224.49']),
        'Stavke ne daju spremljeni iznos. Spremljeno je 1.234,50\u00a0€ bez PDV-a, a stavke zajedno daju 1.234,49\u00a0€.',
    );
    assert.equal(
        mismatch(['12.00', '12.00'], [], 'usd'),
        'Stavke ne daju spremljeni iznos. Spremljeno je 12,00\u00a0USD, a stavke zajedno daju 0,00\u00a0USD.',
    );
});
