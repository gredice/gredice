import assert from 'node:assert/strict';
import test from 'node:test';
import { snowDiscVertexShader } from './snowFieldShaders';
import {
    advanceSnowFieldMotion,
    createSnowFieldMotion,
    createSnowFlakeSeeds,
    resolveLocalSnowFallShift,
    resolveLocalSnowFieldGeometry,
    resolveSnowFieldDrift,
    resolveSnowFieldGeometry,
    resolveSnowFieldMotionSeconds,
    resolveSnowParticleCounts,
    resolveSnowSparkleCount,
    resolveSnowSparkleSpots,
    snowFieldStyle,
} from './snowParticles';

test('resolves stable capacities and active counts from quality and intensity', () => {
    assert.deepEqual(resolveSnowParticleCounts(1, 0.3), {
        activeCount: 1500,
        capacity: 1500,
    });
    assert.deepEqual(resolveSnowParticleCounts(0.7, 0.6), {
        activeCount: 2100,
        capacity: 3000,
    });
    assert.deepEqual(resolveSnowParticleCounts(1, 1), {
        activeCount: 5000,
        capacity: 5000,
    });
    assert.deepEqual(resolveSnowParticleCounts(1, 0.45), {
        activeCount: 2250,
        capacity: 2250,
    });
    assert.deepEqual(resolveSnowParticleCounts(-1, 2), {
        activeCount: 0,
        capacity: 5000,
    });
});

test('restyled flakes keep the GAME_ART sizes, speeds and spin', () => {
    assert.deepEqual(snowFieldStyle.discSizesPx, [7, 9.5, 12.5]);
    assert.deepEqual(snowFieldStyle.iconSizePx, [20, 26]);
    assert.equal(snowFieldStyle.iconSpin, 0.6);
    assert.equal(snowFieldStyle.reducedMotionRate, 0.25);
    // 55 to 90 px/s at zoom 100 on a 1280 × 800 view (field scale 1).
    const [base, spread] = snowFieldStyle.discFallFactor;
    const slowest = snowFieldStyle.fallSpeed * base * 100;
    const fastest = snowFieldStyle.fallSpeed * (base + spread) * 100;
    assert.ok(slowest >= 55 && slowest <= 57, `slowest ${slowest}`);
    assert.ok(fastest >= 86 && fastest <= 90, `fastest ${fastest}`);
});

test('sizes the snow field to the view so flakes keep their pixel size', () => {
    const reference = resolveSnowFieldGeometry({
        halfHeight: 4,
        halfWidth: 6.4,
        pixelsPerUnit: 100,
    });
    assert.equal(reference.scale, 1);
    assert.deepEqual(reference.box, [14.3, 10, 10]);
    assert.equal(reference.unitsPerPixel, 0.01);
    assert.equal(reference.perspective, false);

    const close = resolveSnowFieldGeometry({
        halfHeight: 400 / 170,
        halfWidth: 640 / 170,
        pixelsPerUnit: 170,
    });
    // The fall speed scales with the field, so it stays about 70 px/s.
    const pixelsPerSecond = snowFieldStyle.fallSpeed * close.scale * 170;
    assert.ok(Math.abs(pixelsPerSecond - 70) < 0.5);
    assert.ok(Math.abs(close.unitsPerPixel - 1 / 170) < 1e-12);

    assert.equal(
        resolveSnowFieldGeometry({
            halfHeight: 0.5,
            halfWidth: 0.5,
            pixelsPerUnit: 800,
        }).scale,
        0.35,
    );
    const avatar = resolveSnowFieldGeometry(null);
    assert.equal(avatar.perspective, true);
    assert.equal(avatar.scale, 1);
});

test('the field that covers the view keeps its lift and fade bands', () => {
    // The values the shader had built in before they became uniforms: the
    // centre 1.5 × scale up, alpha 0 to 1 from 1.5 to 2.5 × scale above the
    // floor, a fade-in of 1 × scale below the ceiling and no edge fade.
    const views = [
        { halfHeight: 4, halfWidth: 6.4, pixelsPerUnit: 100 },
        { halfHeight: 400 / 170, halfWidth: 640 / 170, pixelsPerUnit: 170 },
        { halfHeight: 20, halfWidth: 32, pixelsPerUnit: 20 },
        null,
    ];
    for (const view of views) {
        const { fadeCeiling, fadeEdge, fadeFloor, lift } =
            resolveSnowFieldGeometry(view);
        assert.deepEqual(
            { fadeCeiling, fadeEdge, fadeFloor: [...fadeFloor], lift },
            { fadeCeiling: 1, fadeEdge: 0, fadeFloor: [1.5, 2.5], lift: 1.5 },
        );
    }
});

test('a local field keeps the flake scale and takes its box in world units', () => {
    const field = {
        box: [4, 5, 7],
        ceilingFade: 1,
        edgeFade: 1.5,
        landingFade: 0.6,
    } as const;
    const views = [
        { halfHeight: 4, halfWidth: 6.4, pixelsPerUnit: 100 },
        { halfHeight: 400 / 170, halfWidth: 640 / 170, pixelsPerUnit: 170 },
        { halfHeight: 20, halfWidth: 32, pixelsPerUnit: 20 },
        null,
    ];
    for (const view of views) {
        const global = resolveSnowFieldGeometry(view);
        const local = resolveLocalSnowFieldGeometry(view, field);
        // Same pixel sizes and px/s as the field that covers the view.
        assert.equal(local.scale, global.scale);
        assert.equal(local.unitsPerPixel, global.unitsPerPixel);
        assert.equal(local.perspective, global.perspective);
        // The box does not follow the view.
        assert.deepEqual(local.box, [4, 5, 7]);
        // The shader multiplies these by the scale: world units come out.
        const { scale } = local;
        const near = (value: number, expected: number) =>
            assert.ok(Math.abs(value - expected) < 1e-9, `${value}`);
        // The box stands on the origin: its floor is the block top.
        near(local.lift * scale - local.box[1] / 2, 0);
        // A landing flake is gone at the block top and full 0.6 above it.
        assert.equal(local.fadeFloor[0], 0);
        near(local.fadeFloor[1] * scale, 0.6);
        near(local.fadeCeiling * scale, 1);
        near(local.fadeEdge * scale, 1.5);
    }
});

test('a local field keeps every flake in place when its scale changes', () => {
    // The shader's fall is speed × factor × (scale × seconds + shift). After
    // five minutes at zoom 100, a zoom step would move each flake by its
    // own amount without the shift.
    const fallen = (scale: number, seconds: number, shift: number) =>
        snowFieldStyle.fallSpeed * 1.1 * (scale * seconds + shift);
    let shift = 0;
    const before = fallen(1, 300, shift);
    shift += resolveLocalSnowFallShift(1, 0.66, 300);
    assert.ok(Math.abs(fallen(0.66, 300, shift) - before) < 1e-9);
    // From there on the flake falls at the new scale's speed.
    assert.ok(
        Math.abs(
            fallen(0.66, 310, shift) -
                before -
                snowFieldStyle.fallSpeed * 1.1 * 0.66 * 10,
        ) < 1e-9,
    );
    // A second change adds up.
    const again = fallen(0.66, 400, shift);
    shift += resolveLocalSnowFallShift(0.66, 2.4, 400);
    assert.ok(Math.abs(fallen(2.4, 400, shift) - again) < 1e-9);
    assert.equal(resolveLocalSnowFallShift(1, 1, 300), 0);

    // The field that covers the view takes neither the shift nor the
    // view-space sway: its arithmetic is as it was.
    assert.match(
        snowDiscVertexShader,
        /local\.y -= uFallSpeed \* s \* \(fallFactor\.x \+ fallFactor\.y \* aSeed\.w\) \* t;\s*(?:\/\/[^\n]*\s*)*if \(uFallShift != 0\.0\) \{/,
    );
    assert.match(
        snowDiscVertexShader,
        /local\.x \+= swayOffset \* \(1\.0 - uViewSway\);/,
    );
    assert.match(
        snowDiscVertexShader,
        /viewCenter\.x \+= swayOffset \* uViewSway;/,
    );
});

test('a local field never takes a negative size or fade', () => {
    const local = resolveLocalSnowFieldGeometry(null, {
        box: [-1, -2, -3],
        ceilingFade: -1,
        edgeFade: -1,
        landingFade: -1,
    });
    assert.deepEqual(local.box, [0, 0, 0]);
    assert.equal(local.lift, 0);
    assert.deepEqual([...local.fadeFloor], [0, 0]);
    assert.equal(local.fadeCeiling, 0);
    assert.equal(local.fadeEdge, 0);
});

test('seeds flakes deterministically and keeps the first flakes on growth', () => {
    const small = createSnowFlakeSeeds(10, 'weather-snow-discs');
    const large = createSnowFlakeSeeds(20, 'weather-snow-discs');
    const other = createSnowFlakeSeeds(10, 'weather-snow-icons');
    assert.equal(small.length, 40);
    assert.deepEqual(Array.from(small), Array.from(large.slice(0, 40)));
    assert.notDeepEqual(Array.from(small), Array.from(other));
    assert.ok(Array.from(large).every((value) => value >= 0 && value < 1));
    // Size classes spread across the flakes (50%, 35%, 15%).
    const sizes = createSnowFlakeSeeds(4000, 'weather-snow-discs');
    let smallCount = 0;
    let largeCount = 0;
    for (let index = 3; index < sizes.length; index += 4) {
        if (sizes[index] < 0.5) smallCount++;
        else if (sizes[index] >= 0.85) largeCount++;
    }
    assert.ok(Math.abs(smallCount / 4000 - 0.5) < 0.03);
    assert.ok(Math.abs(largeCount / 4000 - 0.15) < 0.03);
});

test('rebases the snow clock so flakes never jump when speeds change', () => {
    let motion = createSnowFieldMotion(10);
    motion = advanceSnowFieldMotion(motion, 10, {
        rate: 1,
        velocityX: 0.2,
        velocityZ: 0,
    });
    assert.equal(resolveSnowFieldMotionSeconds(motion, 14), 4);
    const before = resolveSnowFieldDrift(
        motion,
        resolveSnowFieldMotionSeconds(motion, 14),
    );
    // Reduced motion and a wind change at t = 14: position is continuous.
    const slowed = advanceSnowFieldMotion(motion, 14, {
        rate: 0.25,
        velocityX: 0.5,
        velocityZ: -0.1,
    });
    assert.equal(resolveSnowFieldMotionSeconds(slowed, 14), 4);
    const after = resolveSnowFieldDrift(
        slowed,
        resolveSnowFieldMotionSeconds(slowed, 14),
    );
    assert.ok(Math.abs(before.x - after.x) < 1e-12);
    assert.ok(Math.abs(before.z - after.z) < 1e-12);
    // Then the clock runs at 25%.
    assert.equal(resolveSnowFieldMotionSeconds(slowed, 18), 5);
    const later = resolveSnowFieldDrift(slowed, 5);
    assert.ok(Math.abs(later.x - (0.8 + 0.5)) < 1e-12);
    assert.ok(Math.abs(later.z - -0.1) < 1e-12);
    // A clock that went back never runs backwards.
    assert.equal(resolveSnowFieldMotionSeconds(slowed, 2), 4);
});

test('sparkles twinkle only on full cover and never under reduced motion', () => {
    assert.equal(resolveSnowSparkleCount(14, 1, false), 14);
    assert.equal(resolveSnowSparkleCount(10, 1, false), 10);
    assert.equal(resolveSnowSparkleCount(7, 1, false), 7);
    assert.equal(resolveSnowSparkleCount(14, 0.3, false), 0);
    assert.equal(resolveSnowSparkleCount(14, 0.65, false), 7);
    assert.equal(resolveSnowSparkleCount(14, 1, true), 0);
    assert.equal(resolveSnowSparkleCount(14, Number.NaN, false), 0);
});

test('places sparkles on open terrain tops only, spread over the garden', () => {
    const heights: Record<string, number> = {
        Block_Grass: 0.4,
        Block_Water: 0.3,
        Raised_Bed: 0.6,
    };
    const blockHeight = (name: string) => heights[name] ?? 0;
    const stacks = [
        { blocks: [{ name: 'Block_Grass' }], position: { x: 1, y: 0, z: 0 } },
        {
            blocks: [{ name: 'Block_Grass' }, { name: 'Block_Grass' }],
            position: { x: 0, y: 0, z: 0 },
        },
        { blocks: [{ name: 'Block_Water' }], position: { x: 2, y: 0, z: 0 } },
        {
            blocks: [{ name: 'Block_Grass' }, { name: 'Raised_Bed' }],
            position: { x: 3, y: 0, z: 0 },
        },
        { blocks: [], position: { x: 4, y: 0, z: 0 } },
    ];
    assert.deepEqual(resolveSnowSparkleSpots(stacks, blockHeight), [
        { x: 0, y: 0.8, z: 0 },
        { x: 1, y: 0.4, z: 0 },
    ]);

    const many = Array.from({ length: 200 }, (_, index) => ({
        blocks: [{ name: 'Block_Grass' }],
        position: { x: index % 20, y: 0, z: Math.floor(index / 20) },
    }));
    const spread = resolveSnowSparkleSpots(many, blockHeight, 64);
    assert.equal(spread.length, 64);
    assert.ok(spread.some((spot) => spot.x <= 1));
    assert.ok(spread.some((spot) => spot.x >= 18));
});
