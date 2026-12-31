import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateInvoiceAmounts, findInvoiceProblem } from './index';

const line = (quantity: number | string, unitPrice: number | string) => ({
    description: 'Salata',
    quantity,
    unitPrice,
});

function lineTotal(quantity: number | string, unitPrice: number | string) {
    return calculateInvoiceAmounts([line(quantity, unitPrice)], false).subtotal;
}

test('a line is rounded to whole cents without floating point surprises', () => {
    assert.equal(lineTotal(1, 1.005), '1.01');
    assert.equal(lineTotal('1', '1.005'), '1.01');
    assert.equal(lineTotal('3', '3.33'), '9.99');
    assert.equal(lineTotal('3', '1.15'), '3.45');
    assert.equal(lineTotal('0.07', '100'), '7.00');
    assert.equal(lineTotal('2.5', '0.01'), '0.03');
    assert.equal(lineTotal('2.5', '-0.01'), '-0.03');
    assert.equal(lineTotal('1', '99999999.99'), '99999999.99');
});

test('the subtotal is the sum of the rounded lines', () => {
    const { lines, subtotal } = calculateInvoiceAmounts(
        [line(1, 0.1), line(1, 0.2), line('0.5', '0.33')],
        false,
    );

    assert.deepEqual(
        lines.map(({ totalPrice }) => totalPrice),
        ['0.10', '0.20', '0.17'],
    );
    assert.equal(subtotal, '0.47');
    assert.equal(
        calculateInvoiceAmounts(
            [line(1, 3.33), line(1, 3.33), line(1, 3.33)],
            false,
        ).subtotal,
        '9.99',
    );
});

test('VAT is 25 % on top of the lines, and only when it is on', () => {
    const amounts = (vatEnabled: boolean) => {
        const { subtotal, taxAmount, totalAmount } = calculateInvoiceAmounts(
            [line('3', '3.33')],
            vatEnabled,
        );
        return [subtotal, taxAmount, totalAmount];
    };

    assert.deepEqual(amounts(true), ['9.99', '2.50', '12.49']);
    assert.deepEqual(amounts(false), ['9.99', '0.00', '9.99']);
});

test('the lines come back ready to store, with their other fields', () => {
    const { lines } = calculateInvoiceAmounts(
        [{ id: 7, ...line(' 2 ', '19.9') }],
        false,
    );

    assert.deepEqual(lines, [
        {
            id: 7,
            description: 'Salata',
            quantity: '2.00',
            unitPrice: '19.90',
            totalPrice: '39.80',
        },
    ]);
});

test('a value that is still being typed counts as 0', () => {
    for (const unfinished of ['', ' ', '-', 'abc', Number.NaN]) {
        assert.equal(
            calculateInvoiceAmounts(
                [line(1, 5), line(1, unfinished), line(unfinished, 5)],
                false,
            ).totalAmount,
            '5.00',
        );
    }
});

test('names the line and what is wrong with it', () => {
    const problem = (
        second: Parameters<typeof findInvoiceProblem>[0][number],
    ) => findInvoiceProblem([line(1, 5), second], false);

    assert.equal(problem(line('0.5', '0')), null);
    assert.equal(
        problem({ ...line(1, 5), description: '  ' }),
        'Stavka 2: upiši opis.',
    );
    for (const quantity of ['', '0', '-1', '0.004', 'abc', Number.NaN]) {
        assert.equal(
            problem(line(quantity, 5)),
            'Stavka 2: upiši količinu veću od 0.',
        );
    }
    for (const unitPrice of ['', ' ', 'abc', Number.NaN, Infinity]) {
        assert.equal(
            problem(line(1, unitPrice)),
            'Stavka 2: upiši jediničnu cijenu.',
        );
    }
    for (const tooLarge of [
        line('100000000', 0),
        line(1, '100000000'),
        line(1, '-100000000'),
        line('100000', '1000'),
    ]) {
        assert.equal(problem(tooLarge), 'Stavka 2: iznos je prevelik.');
    }
});

test('refuses an offer without lines, below 0 or too large in total', () => {
    assert.equal(
        findInvoiceProblem([], false),
        'Ponuda mora imati barem jednu stavku.',
    );
    assert.equal(
        findInvoiceProblem([line(1, '10'), line(1, '-10')], false),
        null,
    );
    assert.equal(
        findInvoiceProblem([line(1, '10'), line(1, '-10.01')], false),
        'Ukupan iznos ponude ne može biti manji od 0.',
    );
    assert.equal(findInvoiceProblem([line(1, '99999999.99')], false), null);
    assert.equal(
        findInvoiceProblem([line(1, '99999999.99')], true),
        'Ukupan iznos ponude je prevelik.',
    );
});
