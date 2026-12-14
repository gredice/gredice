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

test('the aurora glows at night, breathes and drifts slowly, holds still at low quality and goes out at noon', () => {
    const glows = new Set<number>();
    for (const second of [0, 1, 3, 5, 120]) {
        assert.equal(getWinterShimmer(0, second, false).glow, 0);
        assert.deepEqual(getWinterShimmer(1, second, true), {
            glow: 1.25,
            drift: 0,
        });
        const night = getWinterShimmer(1, second, false);
        glows.add(night.glow);
        // Bright enough to read against the lit night ice, never blown out.
        assert.ok(night.glow >= 0.9 && night.glow <= 1.6);
        assert.ok(night.drift >= 0 && night.drift < 1);
        assert.equal(getWinterShimmer(0.5, second, false).glow, night.glow / 2);
        assert.equal(getWinterShimmer(0.5, second, false).drift, night.drift);
    }
    assert.ok(Math.max(...glows) - Math.min(...glows) > 0.3);
    // A patch takes several seconds to cross the band.
    const step =
        getWinterShimmer(1, 1, false).drift -
        getWinterShimmer(1, 0, false).drift;
    assert.ok(step > 0.03 && step < 0.12);
});
