import assert from 'node:assert/strict';
import test from 'node:test';
import { snowPresets } from '../snow/snowPresets';
import { getWinterPropParts } from './winterPropParts';

test('the snow hare takes no more snow, so its scarf and face stay in sight', () => {
    const parts = getWinterPropParts('WinterSnowHare', {
        WinterSnowHare_Matte: {},
    });
    assert.deepEqual(
        parts.map(({ node, snow }) => [node, snow.coverageMultiplier]),
        [['WinterSnowHare_Matte', 0]],
    );
});

test('the advent wreath takes snow only on top of its greenery', () => {
    const [greenery] = getWinterPropParts('WinterAdventWreath', {
        WinterAdventWreath_Model: {},
        WinterAdventWreath_Gloss: {},
    });
    assert.ok(greenery?.snow.slopeRange);
    assert.ok(greenery.snow.slopeRange[0] >= 0.7);
});

test('a snowbank keeps its joined crest without a second weather cap', () => {
    const straight = getWinterPropParts('WinterSnowBorder', {
        WinterSnowBorder_Matte: {},
    });
    const bend = getWinterPropParts('WinterSnowBorderCurve', {
        WinterSnowBorderCurve_Matte: {},
    });
    assert.equal(straight[0]?.snow.coverageMultiplier, 0);
    assert.equal(bend[0]?.snow.coverageMultiplier, 0);
});

test('snow lies in one sheet over a tread and its ice nosing', () => {
    const [tread, nosing] = getWinterPropParts('WinterSnowSteps', {
        WinterSnowSteps_Matte: {},
        WinterSnowSteps_Wet: {},
    });
    assert.ok(tread);
    assert.equal(tread.snow, nosing?.snow);
});

test('other winter props keep the snow of their finish', () => {
    const [part] = getWinterPropParts('WinterPostbox', {
        WinterPostbox_Gloss: {},
    });
    assert.equal(part?.snow, snowPresets.winterGloss);
});
