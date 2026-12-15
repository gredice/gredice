import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSnowSurfaceIntegrationReadiness } from '../scene/weatherSurfaceUniforms';
import {
    canopyCapSlopeRange,
    canopyDomeSlopeRange,
    grassSettleCm,
    mulchSettleCm,
    overlaySlopeRangeForScale,
    snowPresets,
    treeBranchUpRange,
} from './snowPresets';
import {
    lyingSnowFullCoverageCm,
    resolveSnowSettle,
    resolveSnowSettleAmountRange,
    resolveSnowSettleThickness,
    snowCoverRules,
    snowOverlayFragmentShader,
    snowOverlayVertexShader,
} from './snowShader';

test('canopy domes take one soft snow edge and caps are covered all over', () => {
    // GAME_ART.md "Weather > Snow": no green crescent on a canopy.
    assert.deepEqual(snowPresets.bushCore.slopeRange, canopyDomeSlopeRange);
    assert.deepEqual(
        snowPresets.treeCanopyInner.slopeRange,
        canopyDomeSlopeRange,
    );
    assert.deepEqual(snowPresets.bushFoliage.slopeRange, canopyCapSlopeRange);
    // The cap reaches below the horizon; the dome stops above it.
    assert.ok(canopyCapSlopeRange[1] < 0);
    assert.ok(canopyDomeSlopeRange[0] > 0);
    // Ground presets keep the slope exponent.
    assert.equal('slopeRange' in snowPresets.grassFlat, false);
});

test('the overlay switches to the slope range and grows along normals', () => {
    assert.match(snowOverlayVertexShader, /uniform vec3 uSlopeRange;/);
    assert.match(
        snowOverlayVertexShader,
        /snowShape = mix\(slopeCoverage, slopeRangeCover, uSlopeRange\.z\)/,
    );
    assert.match(
        snowOverlayVertexShader,
        /transformed \+= normalDir \* displacementAmount;/,
    );
});

test('snow lies on faces that look up, never on a wall or an underside', () => {
    // GAME_ART.md "Weather > Snow". The shell used to cover walls too and
    // rely on the depth offset to hide that snow, so it broke through as
    // hard-edged patches that changed with the zoom.
    const [from, to] = snowCoverRules.lyingSlope;
    assert.ok(from > 0 && from < to && to < 1);
    assert.match(
        snowOverlayVertexShader,
        /smoothstep\(\s*0\.220,\s*0\.620,\s*facingUp\s*\)/,
    );
    // The noise ruffles lying snow and adds none to a bare face.
    assert.match(
        snowOverlayFragmentShader,
        /vNoise \* uNoiseInfluence \* smoothstep\(0\.0, 0\.1, vSnowShape\)/,
    );
});

test('flowers keep most of their colour under the deepest snow', () => {
    const [from, to] = snowCoverRules.ramp;
    const t = Math.min(
        1,
        Math.max(
            0,
            (snowPresets.flower.coverageMultiplier - from) / (to - from),
        ),
    );
    const dusting = t * t * (3 - 2 * t);
    assert.ok(dusting > 0.2 && dusting < 0.4);
    // It never turns opaque either.
    assert.ok(
        snowPresets.flower.coverageMultiplier < snowCoverRules.opaqueFrom,
    );
});

test('mulch stays in sight in light snow and is covered before it turns opaque', () => {
    assert.deepEqual(snowPresets.mulch.settleCm, mulchSettleCm);
    const range = resolveSnowSettleAmountRange(mulchSettleCm, 1);
    assert.ok(resolveSnowSettle(4 / lyingSnowFullCoverageCm, range) < 0.5);
    assert.ok(range[1] < snowCoverRules.opaqueFrom);
});

test('grass settles more slowly than paths: a light dusting from 2 cm, whole by 3.5 cm', () => {
    // GAME_ART.md "Weather > Snow": below about 1 cm grass stays green, at
    // 2 cm it takes a light see-through dusting and by 3.5 cm the full
    // cover. Pins moved (2026-11-25 audit): with the range ending at 5 cm
    // the 2 cm dusting was about 30% and read as a paler summer lawn next to
    // white paths on the farm; ending at 3.5 cm gives about half at 2 cm.
    const grass = [
        snowPresets.grassFlat,
        snowPresets.grassAngle,
        snowPresets.grassCorner,
        snowPresets.grassReverseCorner,
    ];
    for (const preset of grass) {
        assert.deepEqual(preset.settleCm, grassSettleCm);
        const range = resolveSnowSettleAmountRange(
            preset.settleCm,
            preset.coverageMultiplier,
        );
        const settleAt = (cm: number) =>
            resolveSnowSettle(
                (cm / lyingSnowFullCoverageCm) * preset.coverageMultiplier,
                range,
            );
        assert.equal(settleAt(0.5), 0);
        assert.ok(settleAt(1) < 0.2);
        assert.ok(settleAt(2) > 0.45 && settleAt(2) < 0.55);
        assert.ok(settleAt(3) > 0.8 && settleAt(3) < 0.86);
        assert.equal(settleAt(3.5), 1);
        assert.equal(settleAt(5), 1);
        // The dusting is whole before the integrated ground snow can take
        // the tile over or the overlay turns opaque, so neither pops and
        // melting runs the same way back.
        assert.equal(
            resolveSnowSurfaceIntegrationReadiness({
                amount: range[1] - 0.001,
                noiseInfluence: 0.15,
                wasReady: true,
            }),
            false,
        );
        assert.ok(range[1] < snowCoverRules.opaqueFrom);
    }
    // Paths, roofs and props keep the shared ramp alone.
    for (const key of ['sand', 'snow', 'stone', 'tool', 'pine'] as const) {
        assert.equal('settleCm' in snowPresets[key], false);
    }
    assert.equal(resolveSnowSettle(0.05, undefined), 1);
});

test('a settling dusting lies flat, then thickens by the end of its settle range', () => {
    assert.match(snowOverlayFragmentShader, /uniform vec2 uSnowSettle;/);
    assert.match(snowOverlayFragmentShader, /alpha \*= clamp\(/);
    // Pin moved: the flat dusting used to stay flat for the whole blend
    // phase (below opaqueFrom, 6 cm on flat grass), so grass that was
    // already white at 4.5 to 5.4 cm had no thickness (a green line along
    // verges) and the integrated ground snow raised it in one step at
    // 5.4 cm. Now it thickens over the last part of the settle range.
    assert.match(
        snowOverlayVertexShader,
        /displacementAmount \*= smoothstep\(\s*mix\(\s*uSnowSettle\.x,\s*uSnowSettle\.y,\s*0\.800\s*\),\s*uSnowSettle\.y,\s*snowAmount\s*\);/,
    );
    assert.doesNotMatch(snowOverlayVertexShader, /uSnowBlend/);
    const grass = snowPresets.grassFlat;
    const range = resolveSnowSettleAmountRange(
        grass.settleCm,
        grass.coverageMultiplier,
    );
    const amountAt = (cm: number) =>
        (cm / lyingSnowFullCoverageCm) * grass.coverageMultiplier;
    const thicknessAt = (cm: number) =>
        resolveSnowSettleThickness(amountAt(cm), range);
    // Flat while clearly see-through (no joint lines at 1 to 2.8 cm).
    // Pins moved with the settle range (now 0.5 to 3.5 cm): the thickness
    // ramp is the last 20% of it, about 2.9 to 3.5 cm.
    for (const cm of [1, 2, 2.5, 2.8]) assert.equal(thicknessAt(cm), 0);
    // Rising through the end of the dusting, whole at 3.5 cm, well before
    // the integrated ground snow takes flat grass over (5.4 cm).
    assert.ok(thicknessAt(3.2) > 0.2 && thicknessAt(3.2) < 0.8);
    assert.equal(thicknessAt(3.5), 1);
    assert.equal(thicknessAt(5), 1);
    assert.equal(thicknessAt(5.4), 1);
    let previous = 0;
    for (let cm = 0; cm <= 6; cm += 0.1) {
        const value = thicknessAt(cm);
        assert.ok(value >= previous);
        previous = value;
    }
    // Every other preset keeps its thickness at once.
    assert.equal(resolveSnowSettleThickness(0.05, undefined), 1);
});

test('bare tree branches take snow only on faces near up, at the tree scale', () => {
    // A uniform scale leaves the range as it is.
    const same = overlaySlopeRangeForScale([0.5, 0.8], 1, 1);
    assert.ok(Math.abs(same[0] - 0.5) < 1e-9);
    assert.ok(Math.abs(same[1] - 0.8) < 1e-9);
    // At 0.125 wide and 0.5 tall a 45 degree face reads 16 times flatter.
    const [squashed] = overlaySlopeRangeForScale([Math.SQRT1_2, 1], 0.125, 0.5);
    assert.ok(Math.abs(squashed - 1 / Math.sqrt(1 + 1 / 256)) < 1e-9);
    assert.deepEqual(
        snowPresets.treeBranches.slopeRange,
        overlaySlopeRangeForScale(treeBranchUpRange, 0.125, 0.5),
    );
    // Tips and the tops of the less steep branches are covered; a steep
    // branch's upper side and its sides never are. Pin moved (2026-11-25
    // audit): full cover used to reach 63 degrees from up, so on the snowy
    // farm a white band ran down each steep branch, matched the ground
    // behind it and split the branch lengthwise. Now full cover stops near
    // 50 degrees and fades out by about 70.
    const degrees = (up: number) => (Math.acos(up) * 180) / Math.PI;
    assert.ok(degrees(treeBranchUpRange[1]) > 45);
    assert.ok(degrees(treeBranchUpRange[1]) < 55);
    assert.ok(degrees(treeBranchUpRange[0]) < 72);
    assert.ok(treeBranchUpRange[0] > 0);
});

test('an overlay takes the larger of the weather snow and the local cover', () => {
    // Per vertex for the snow's depth, from its place in the world, so one
    // overlay over many tiles thins with the magic snow block's cover.
    assert.match(
        snowOverlayVertexShader,
        /vec3 worldPos = \(snowObjectMatrix \* vec4\(position, 1\.0\)\)\.xyz;/,
    );
    const amount =
        /float snowAmount = max\(\s*uSnowAmount \* uSnowWeather,\s*clamp\(\s*grediceLocalSnowCover\((?:worldPos\.xz|vSnowWorldXZ)\) \* uSnowLocalMultiplier,\s*0\.0,\s*1\.0\s*\)\s*\);/;
    assert.match(snowOverlayVertexShader, amount);
    assert.match(
        snowOverlayVertexShader,
        /float coverage = clamp\(snowAmount \* snowShape, 0\.0, 1\.0\);/,
    );
    // Per pixel for what shows, so the cover's edge is smooth and round and
    // never follows the mesh's triangles.
    assert.match(snowOverlayVertexShader, /vSnowWorldXZ = worldPos\.xz;/);
    assert.match(snowOverlayFragmentShader, amount);
    assert.match(
        snowOverlayFragmentShader,
        /float cover = clamp\(snowAmount \* vSnowShape, 0\.0, 1\.0\);/,
    );
    // Cover, thickness and the settle range all follow that amount, never
    // the weather's alone.
    for (const shader of [snowOverlayVertexShader, snowOverlayFragmentShader]) {
        assert.equal(
            shader.match(/uSnowAmount/g)?.length,
            2,
            'the weather amount is read once, into snowAmount',
        );
    }
    assert.match(
        snowOverlayFragmentShader,
        /\(snowAmount - uSnowSettle\.x\) \//,
    );
});

test('a filled local patch draws opaque while its fringe is a dusting', () => {
    // While the overlay blends (weather snow below opaqueFrom, or none), a
    // fragment past opaqueFrom crosses over to the full-cover look. Weather
    // snow blends only below opaqueFrom, where the crossover is 0: its
    // dusting is as it was.
    const from = snowCoverRules.opaqueFrom.toFixed(3).replace('.', '\\.');
    const to = (snowCoverRules.opaqueFrom * 1.4).toFixed(3).replace('.', '\\.');
    assert.match(
        snowOverlayFragmentShader,
        new RegExp(
            `float solid = uSnowBlend > 0\\.5\\s*\\? smoothstep\\(\\s*${from},\\s*${to},\\s*snowAmount\\s*\\)\\s*: 1\\.0;`,
        ),
    );
    assert.match(
        snowOverlayFragmentShader,
        /float snowAlpha = mix\(alpha, step\(0\.01, strength\), solid\);\s*if \(snowAlpha < 0\.004\) \{\s*discard;/,
    );
    assert.match(
        snowOverlayFragmentShader,
        /uSnowBlend > 0\.5 \? snowAlpha : 1\.0/,
    );
});
