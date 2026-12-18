import assert from 'node:assert/strict';
import test from 'node:test';
import { newRaisedBedPlantingMinimum } from '@gredice/js/shoppingCart';
import { priceListCsv } from '../../../../packages/storage/src/helpers/priceListCsv';
import { getPricingExamples, priceExample } from './pricingExamples';
import {
    buildOperationPricingRows,
    buildPlantPricingRows,
} from './pricingRows';

const sorts = [
    [230, 3, 1.99],
    [357, 156, 2.99],
    [226, 150, 1.99],
    [206, 7, 3.99],
    [216, 2, 3.99],
].map(([id, plantId, perPlant]) => ({
    id,
    information: {
        name: `Sorta ${id}`,
        plant: { id: plantId, prices: { perPlant } },
    },
    store: { availableInStore: true },
}));
const plants = sorts.map(({ information: { plant } }) => ({
    ...plant,
    information: { name: `Biljka ${plant.id}` },
}));
const operations = [
    [652, 0.6],
    [369, 1],
].map(([id, perOperation]) => ({
    id,
    information: { label: `Radnja ${id}` },
    attributes: { application: 'raisedBedFull', internal: false },
    prices: { perOperation },
}));

function entry(key: string, price: number, unit = 'sadnja') {
    return {
        key,
        price,
        unit,
        currency: 'EUR',
        available: true,
        specialSale: '',
        name: 'Naziv; "artikla"',
        basePrice: null,
    };
}
const records = [
    ...plants.map((plant) => entry(`plant:${plant.id}`, plant.prices.perPlant)),
    ...operations.map((op) =>
        entry(`operation:${op.id}`, op.prices.perOperation, 'radnja'),
    ),
];
const snapshot = {
    createdAt: new Date('2026-12-17T23:30:00Z'),
    csv: priceListCsv(records),
};
function examples(
    publication: typeof snapshot | null = snapshot,
    varieties: ((typeof sorts)[number] & {
        prices?: { perPlant: number };
    })[] = sorts,
    actions = operations,
) {
    return getPricingExamples(
        publication,
        buildPlantPricingRows(plants, varieties),
        varieties,
        buildOperationPricingRows(actions),
    );
}

test('the first bed counts cart plantings and care charges only the two full-bed actions', () => {
    const { planting, care, publishedAt } = examples();
    assert.equal(publishedAt, snapshot.createdAt);
    assert.ok('lines' in planting && 'lines' in care);
    assert.deepEqual(
        planting.lines.map((line) => line.quantity),
        [4, 2, 3, 2, 1],
    );
    assert.ok(planting.lines.every((line) => line.unit === 'sadnja'));
    assert.equal(planting.totalCents, 3188);
    assert.deepEqual(
        care.lines.map((line) => [line.unit, line.quantity]),
        [
            ['radnja', 1],
            ['radnja', 1],
        ],
    );
    assert.equal(care.totalCents, 160);
});

test('a variety price supersedes the parent and must itself be published', () => {
    const varieties = sorts.map((sort) =>
        sort.id === 230 ? { ...sort, prices: { perPlant: 1.09 } } : sort,
    );
    assert.ok('error' in examples(snapshot, varieties).planting);
    const { planting } = examples(
        {
            ...snapshot,
            csv: priceListCsv([...records, entry('plantSort:230', 1.09)]),
        },
        varieties,
    );
    assert.ok('lines' in planting);
    assert.equal(planting.lines[0].key, 'plantSort:230');
    assert.equal(planting.totalCents, 2828);
});

test('missing, disabled and invalid varieties never fall back to a partial basket', () => {
    for (const varieties of [
        sorts.slice(1),
        [
            { ...sorts[0], store: { availableInStore: false } },
            ...sorts.slice(1),
        ],
        ...[NaN, Infinity, -1, 0, 0.001].map((perPlant) => [
            { ...sorts[0], prices: { perPlant } },
            ...sorts.slice(1),
        ]),
    ]) {
        const { planting, care } = examples(snapshot, varieties);
        assert.ok('error' in planting);
        assert.match(planting.error, /Mrkva|Sorta 230/);
        assert.ok(!('totalCents' in planting) && 'lines' in care);
    }
});

test('internal, missing and per-plant operations cannot price an entire bed', () => {
    for (const actions of [
        operations.slice(1),
        operations.map((op) => ({
            ...op,
            attributes: { ...op.attributes, internal: true },
        })),
        operations.map((op) => ({
            ...op,
            attributes: { ...op.attributes, application: 'plant' },
        })),
    ]) {
        const { care, planting } = examples(snapshot, sorts, actions);
        assert.ok('error' in care && !('lines' in care) && 'lines' in planting);
        assert.match(care.error, /Detaljno pregledavanje/);
    }
});

test('stale prices, unknown units, currencies and ambiguous publication rows suppress just the affected example', () => {
    for (const rows of [
        records.slice(1),
        [...records, records[0]],
        ...[
            { price: 2 },
            { unit: 'polje' },
            { currency: 'USD' },
            { available: false },
        ].map((change) => [{ ...records[0], ...change }, ...records.slice(1)]),
    ]) {
        const { planting, care } = examples({
            ...snapshot,
            csv: priceListCsv(rows),
        });
        assert.ok('error' in planting && !('totalCents' in planting));
        assert.match(planting.error, /Sorta 230/);
        assert.ok('lines' in care);
    }
    for (const publication of [
        null,
        { ...snapshot, csv: '"broken' },
        { ...snapshot, createdAt: new Date(NaN) },
    ]) {
        const { planting, care, publishedAt } = examples(publication);
        assert.equal(publishedAt, undefined);
        assert.ok('error' in planting && 'error' in care);
    }
});

test('enforce the cart minimum, whole quantities and the first-bed threshold independently', () => {
    function calculate(
        quantity: number,
        price: number,
        unit: 'sadnja' | 'radnja',
    ) {
        return priceExample(
            [{ key: 'item', label: 'Stavka', quantity, price, unit }],
            [
                {
                    Sifra: 'item',
                    'Jedinica mjere': unit,
                    Valuta: 'EUR',
                    Dostupnost: 'DOSTUPNO',
                    'Maloprodajna cijena': price.toFixed(2),
                },
            ],
        );
    }
    assert.ok(
        'error' in calculate(newRaisedBedPlantingMinimum - 1, 2, 'sadnja'),
    );
    assert.ok('lines' in calculate(newRaisedBedPlantingMinimum, 2, 'sadnja'));
    assert.ok('error' in calculate(1, 0.99, 'radnja'));
    assert.ok('lines' in calculate(1, 1, 'radnja'));
    for (const quantity of [-1, 0, 1.5, Infinity, Number.MAX_SAFE_INTEGER]) {
        assert.ok('error' in calculate(quantity, 2, 'radnja'));
    }
    for (const price of [0, -1, 1.005, NaN, Infinity]) {
        assert.ok('error' in calculate(1, price, 'radnja'));
    }
});
