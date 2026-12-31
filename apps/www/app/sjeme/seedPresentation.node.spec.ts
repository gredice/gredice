import assert from 'node:assert/strict';
import test from 'node:test';
import {
    formatSeedArea,
    formatSeedWeight,
    safeWebsiteUrl,
    seedCountLabel,
    seedGalleryImageSizes,
    seedGtin13,
    seedMatchesSearch,
} from './seedPresentation.ts';

const seed = {
    information: {
        name: 'Vilmorin Rajčica Cherry 1 g',
        barcode: '1234567890123',
        countryOfOrigin: 'Francuska',
        brand: {
            information: {
                name: 'Vilmorin',
                country: 'Francuska',
            },
        },
        plant: {
            information: {
                name: 'Rajčica',
                latinName: 'Solanum lycopersicum',
            },
        },
        plantSort: {
            information: {
                name: 'Cherry rajčica',
                latinName: 'Solanum lycopersicum var. cerasiforme',
            },
        },
    },
};

test('seed and brand galleries match the widest columns first and cap desktop images', () => {
    // The browser stops at the first matching condition in sizes.
    const [desktop, ...smaller] = seedGalleryImageSizes.split(', ');
    const match = desktop?.match(/^\(min-width: 1280px\) (\d+)px$/u);
    assert.ok(match);
    // Cover the padded image while keeping 2x within Next's 384px variant.
    const width = Number(match[1]);
    assert.ok(width >= 177 && width * 2 <= 384);
    assert.deepEqual(smaller, [
        '(min-width: 1024px) 25vw',
        '(min-width: 768px) 33vw',
        'calc(50vw - 2.75rem)',
    ]);
});

test('seed search covers package, brand, plant, sort, barcode, and origin', () => {
    for (const query of [
        'vilmorin',
        'rajcica',
        'cherry',
        'solanum',
        '1234567890123',
        'francuska',
    ]) {
        assert.equal(seedMatchesSearch(seed, query), true, query);
    }
    assert.equal(seedMatchesSearch(seed, 'krastavac'), false);
});

test('seed presentation formats catalogue values in Croatian', () => {
    assert.equal(formatSeedWeight(1.5), '1,5 g');
    assert.equal(formatSeedWeight(100), '100 g');
    assert.equal(formatSeedWeight(101), '0,101 kg');
    assert.equal(formatSeedWeight(250), '0,25 kg');
    assert.equal(formatSeedWeight(1000), '1 kg');
    assert.equal(formatSeedArea(2.25), '2,25 m²');
    assert.equal(seedCountLabel(1), '1 pakiranje sjemena');
    assert.equal(seedCountLabel(11), '11 pakiranja sjemena');
    assert.equal(seedCountLabel(12), '12 pakiranja sjemena');
    assert.equal(seedCountLabel(21), '21 pakiranje sjemena');
    assert.equal(seedGtin13(seed), '1234567890123');
    assert.equal(seedGtin13({ information: { barcode: null } }), null);
});

test('brand websites only accept HTTP and HTTPS URLs', () => {
    assert.equal(safeWebsiteUrl('https://example.com'), 'https://example.com/');
    assert.equal(safeWebsiteUrl('javascript:alert(1)'), null);
    assert.equal(safeWebsiteUrl('not a url'), null);
});
