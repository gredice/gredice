import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatSunflowers, formatSunflowersCompact } from './sunflowerPricing';

describe('formatSunflowersCompact', () => {
    it('keeps amounts below a million exact', () => {
        for (const amount of [0, 950, 12_345, 999_999, -1_500]) {
            assert.equal(
                formatSunflowersCompact(amount),
                formatSunflowers(amount),
            );
        }
    });

    it('shortens a million or more to millions', () => {
        assert.equal(formatSunflowersCompact(1_000_000), '1 M');
        assert.equal(formatSunflowersCompact(1_212_281), '1,2 M');
        assert.equal(formatSunflowersCompact(25_500_000), '25,5 M');
        assert.equal(formatSunflowersCompact(123_456_789), '123 M');
    });

    it('rounds down, so it never shows more than there is', () => {
        assert.equal(formatSunflowersCompact(1_299_999), '1,2 M');
        assert.equal(formatSunflowersCompact(1_999_999), '1,9 M');
    });
});
