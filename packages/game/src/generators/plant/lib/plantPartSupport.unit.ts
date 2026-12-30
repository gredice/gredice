import assert from 'node:assert/strict';
import test from 'node:test';
import {
    BoxGeometry,
    Euler,
    Matrix4,
    Quaternion,
    SphereGeometry,
    Vector3,
} from 'three';
import {
    getPlantPartSupportPoints,
    measurePlantPartExtent,
} from './plantPartSupport';

function place(pitch: number, roll: number, scale: Vector3, height = 2) {
    return new Matrix4().compose(
        new Vector3(0.5, height, -0.25),
        new Quaternion().setFromEuler(new Euler(pitch, 0.7, roll, 'YXZ')),
        scale,
    );
}

test('a part is measured from a few of its vertices, however it is turned', () => {
    const box = new BoxGeometry(1, 3, 0.4);
    const position = box.getAttribute('position');
    const points = getPlantPartSupportPoints(box);
    assert.equal(points.length, position.count * 3);
    assert.equal(getPlantPartSupportPoints(box), points);

    const point = new Vector3();
    for (const { pitch, roll } of [
        { pitch: 0, roll: 0 },
        { pitch: 0.4, roll: 1.1 },
        { pitch: 1.57, roll: -0.3 },
        { pitch: 2.6, roll: 2.2 },
    ]) {
        const matrix = place(pitch, roll, new Vector3(0.5, 1, 2));
        let bottom = Number.POSITIVE_INFINITY;
        let top = Number.NEGATIVE_INFINITY;
        let reach = 0;
        for (let index = 0; index < position.count; index += 1) {
            point.fromBufferAttribute(position, index).applyMatrix4(matrix);
            bottom = Math.min(bottom, point.y);
            top = Math.max(top, point.y);
            reach = Math.max(reach, Math.hypot(point.x, point.z));
        }
        const extent = measurePlantPartExtent(points, matrix);
        assert.ok(Math.abs(extent.bottom - bottom) < 1e-6);
        assert.ok(Math.abs(extent.top - top) < 1e-6);
        assert.ok(Math.abs(extent.reach - reach) < 1e-6);
    }
});

test('a round part rests within a few percent of its real lowest point', () => {
    const points = getPlantPartSupportPoints(new SphereGeometry(1, 48, 32));
    assert.ok(points.length <= 512 * 3);
    for (const pitch of [0, 0.3, 1.2, 2.9]) {
        const { bottom, top } = measurePlantPartExtent(
            points,
            place(pitch, 0.5, new Vector3(1, 1, 1)),
        );
        assert.ok(bottom < 1.01 && bottom >= 1 - 1e-6);
        assert.ok(top > 2.99 && top <= 3 + 1e-6);
    }
});

test('produce is measured at the size it is drawn', () => {
    const points = getPlantPartSupportPoints(new BoxGeometry(2, 2, 2));
    const matrix = place(0, 0, new Vector3(1, 1, 1), 0);
    assert.ok(
        Math.abs(measurePlantPartExtent(points, matrix).bottom + 1) < 1e-6,
    );
    assert.ok(
        Math.abs(measurePlantPartExtent(points, matrix, 0.25).bottom + 0.25) <
            1e-6,
    );
});
