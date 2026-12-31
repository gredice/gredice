import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFireworkField, type FireworkQuadTarget } from './fireworkField';
import { createFireworkShow, fireworkFinaleAt } from './fireworkShow';

const shells = createFireworkShow();
const view = { rightX: 1, rightY: 0, rightZ: 0, upX: 0, upY: 1, upZ: 0 };

function createTarget(capacity: number): FireworkQuadTarget {
    return {
        capacity,
        colors: new Float32Array(capacity * 3),
        matrices: new Float32Array(capacity * 16),
    };
}

function isFiniteUpTo(values: Float32Array, length: number) {
    for (let index = 0; index < length; index += 1) {
        if (!Number.isFinite(values[index])) return false;
    }
    return true;
}

test('draws finite quads that fit the buffers all through the show', () => {
    for (const density of [1, 0.45]) {
        const field = createFireworkField({ density, shells });
        // The capacity the scene gives it, see `newYearFireworkMeshes.ts`.
        const target = createTarget(Math.ceil(12_000 * density));
        for (let time = 0; time <= 121; time += 0.25) {
            const count = field.writeStars(time, view, target);
            assert.ok(count < target.capacity, `${count} stars at ${time}`);
            assert.ok(isFiniteUpTo(target.matrices, count * 16), `${time}`);
            assert.ok(isFiniteUpTo(target.colors, count * 3), `${time}`);
        }
    }
});

test('stops at a full buffer', () => {
    const field = createFireworkField({ shells });
    const target = createTarget(50);
    assert.equal(
        field.writeStars(fireworkFinaleAt + 1.5, view, target),
        target.capacity,
    );
});

test('the same second gives the same sky, in any order', () => {
    const target = createTarget(12_000);
    const field = createFireworkField({ shells });
    for (let time = 0; time < 24; time += 1 / 30) {
        field.writeStars(time, view, target);
    }
    const count = field.writeStars(24.5, view, target);
    const again = createTarget(12_000);
    assert.equal(
        createFireworkField({ shells }).writeStars(24.5, view, again),
        count,
    );
    assert.ok(count > 0);
    assert.deepEqual(
        again.matrices.subarray(0, count * 16),
        target.matrices.subarray(0, count * 16),
    );
});

test('the sky is dark before the first rocket and after the last ember', () => {
    const field = createFireworkField({ shells });
    const target = createTarget(100);
    const light = { r: 0, g: 0, b: 0, strength: 0 };
    for (const time of [-1, 0, 120, 300]) {
        assert.equal(field.writeStars(time, view, target), 0);
        assert.equal(field.writeGlows(time, view, target), 0);
        assert.equal(field.readLight(time, light).strength, 0);
    }
});

test('the finale throws the most light on the garden', () => {
    const field = createFireworkField({ shells });
    const light = { r: 0, g: 0, b: 0, strength: 0 };
    let before = 0;
    for (let time = 0; time < 98; time += 0.1) {
        before = Math.max(before, field.readLight(time, light).strength);
    }
    const finale = field.readLight(fireworkFinaleAt + 0.3, light).strength;
    assert.ok(finale > before);
    assert.ok(finale <= 1);
});

test('a narrow screen shows the whole year', () => {
    const year = shells.filter(({ shape }) => shape === 'year');
    const target = createTarget(1_000);
    const widest = (spread: number) => {
        const field = createFireworkField({ shells: year, spread });
        const count = field.writeStars(year[0].burstAt + 4, view, target);
        let angle = 0;
        for (let index = 0; index < count; index += 1) {
            const x = target.matrices[index * 16 + 12];
            const z = target.matrices[index * 16 + 14];
            angle = Math.max(angle, Math.atan2(Math.abs(x), -z));
        }
        return (angle * 180) / Math.PI;
    };
    // Half of what a phone held upright sees is about 20 degrees.
    assert.ok(widest(20.5 / 42) < 20.5);
    assert.ok(widest(1) > 20.5);
});
