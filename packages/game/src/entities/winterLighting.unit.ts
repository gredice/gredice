import assert from 'node:assert/strict';
import test from 'node:test';
import {
    resolveGardenNightLightEmissivePeakIntensity,
    resolveGardenNightLightIntensity,
    resolveNightGardenLightFrame,
} from './helpers/nightGardenLight';
import {
    getWinterAuroraGlow,
    getWinterShimmer,
    winterCandleLights,
} from './winterLighting';

test('the ice inlay fades with the candles and stays unlit in placement previews', () => {
    assert.equal(getWinterAuroraGlow(0.5, false), 0);
    assert.equal(getWinterAuroraGlow(0.77, false), 0.5);
    assert.equal(getWinterAuroraGlow(0, false), 1);
    assert.equal(getWinterAuroraGlow(0.23, false), 0.5);
    assert.equal(getWinterAuroraGlow(0, true), 0);
    const levels = Array.from({ length: 601 }, (_, i) =>
        getWinterAuroraGlow(0.74 + i / 10000, false),
    );
    assert.ok(new Set(levels).size <= 65);
    assert.ok(levels.every((level, i) => !i || level >= levels[i - 1]));
});

test('winter candles retain a warm source even when other lights consume the budget', () => {
    for (const profile of Object.values(winterCandleLights)) {
        const frame = (timeOfDay: number, physicalLightSelected: boolean) =>
            resolveNightGardenLightFrame({
                timeOfDay,
                physicalLightSelected,
                emissiveBaseIntensity: 0.025,
                emissivePeakIntensity:
                    resolveGardenNightLightEmissivePeakIntensity(
                        profile.emissivePeakIntensity,
                    ),
                lightIntensity: resolveGardenNightLightIntensity(
                    profile.lightIntensity,
                ),
            });
        const day = frame(0.5, true);
        const dusk = frame(0.77, true);
        const night = frame(0, true);
        const overflow = frame(0, false);
        assert.equal(day.lightVisible, false);
        assert.ok(day.emissiveIntensity < dusk.emissiveIntensity);
        assert.ok(dusk.emissiveIntensity < night.emissiveIntensity);
        assert.ok(night.emissiveIntensity < 1);
        assert.ok(
            dusk.lightIntensity > 0 &&
                dusk.lightIntensity < night.lightIntensity,
        );
        assert.equal(overflow.lightIntensity, 0);
        assert.equal(overflow.emissiveIntensity, night.emissiveIntensity);
    }
});

test('the aurora is still at low quality, remains dim at night and extinguishes at noon', () => {
    for (const second of [0, 1, 3, 5, 120]) {
        assert.equal(getWinterShimmer(0, second, false), 0);
        assert.equal(getWinterShimmer(1, second, true), 0.25);
        const night = getWinterShimmer(1, second, false);
        assert.ok(night >= 0.215 && night <= 0.285);
        assert.equal(getWinterShimmer(0.5, second, false), night / 2);
    }
});
