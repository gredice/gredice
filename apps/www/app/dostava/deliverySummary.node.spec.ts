import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildDeliveryQuote,
    deliveryPricePerKilometre,
    maximumDeliveryDistanceKilometres,
} from '@gredice/js/delivery';
import {
    deliverySummaryFacts,
    deliverySummaryHeading,
    deliverySummaryLead,
} from './deliverySummary.ts';

const summaryText = [deliverySummaryLead, ...deliverySummaryFacts].join(' ');

test('delivery summary names the concepts people search for', () => {
    assert.equal(deliverySummaryHeading, 'Gredice ukratko');

    for (const term of [
        'zagreb',
        'dostav',
        'svježe povrće',
        'aplikacij',
        'vlastitu gredicu',
    ]) {
        assert.ok(
            summaryText.toLowerCase().includes(term),
            `Summary is missing "${term}"`,
        );
    }
});

test('delivery summary names Zagreb without limiting service to the city', () => {
    assert.match(deliverySummaryLead, /dostupan u Zagrebu i šire/u);
    assert.doesNotMatch(deliverySummaryLead, /za korisnike u Zagrebu/u);
    assert.ok(
        deliverySummaryFacts.some((fact) => fact.startsWith('Izvan Zagreba')),
    );
});

test('delivery summary stays short enough to quote', () => {
    assert.ok(
        deliverySummaryLead.length <= 400,
        `Lead is ${deliverySummaryLead.length} characters, expected at most 400`,
    );
    assert.ok(deliverySummaryFacts.length >= 3);
    for (const fact of deliverySummaryFacts) {
        assert.ok(
            fact.length <= 160,
            `Fact is ${fact.length} characters, expected at most 160: ${fact}`,
        );
    }
});

test('delivery summary quotes the same pricing the page calculates', () => {
    const distanceFact = deliverySummaryFacts.find((fact) =>
        fact.includes('kilometru'),
    );

    assert.ok(distanceFact, 'Expected a fact about the per-kilometre price');
    assert.ok(
        distanceFact.includes(
            deliveryPricePerKilometre.toFixed(2).replace('.', ','),
        ),
        `Distance fact does not quote ${deliveryPricePerKilometre}: ${distanceFact}`,
    );
    assert.ok(
        distanceFact.includes(`${maximumDeliveryDistanceKilometres} km`),
        `Distance fact does not quote the ${maximumDeliveryDistanceKilometres} km limit`,
    );
});

test('free delivery follows the city boundary, not a ten-kilometre radius', () => {
    assert.match(summaryText, /unutar granica Grada Zagreba/u);
    assert.match(summaryText, /cijele vožnje od Gredice HQ-a/u);
    const outside = buildDeliveryQuote({
        distanceMeters: 5000,
        isInZagreb: false,
    });
    assert.equal(outside.isFree, false);
    assert.equal(outside.price, 5 * deliveryPricePerKilometre);
    const inside = buildDeliveryQuote({
        distanceMeters: 15000,
        isInZagreb: true,
    });
    assert.equal(inside.isFree, true);
    assert.equal(inside.price, 0);
    const limit = maximumDeliveryDistanceKilometres * 1000;
    assert.equal(
        buildDeliveryQuote({ distanceMeters: limit, isInZagreb: false })
            .isAvailable,
        true,
    );
    assert.equal(
        buildDeliveryQuote({ distanceMeters: limit + 1, isInZagreb: false })
            .isAvailable,
        false,
    );
});
