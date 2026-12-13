import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { getCameraFrame } from '../../spatial/cameraFrame';
import {
    FIELD_VISIBILITY_MARGIN,
    GeneratedPlantCardRetention,
    type GeneratedPlantFieldLodState,
    getPlantDrawLevel,
} from './generatedPlantCardRetention';
import type { GeneratedPlantCardField } from './generatedPlantFieldCards';

const mid: GeneratedPlantFieldLodState = {
    visible: true,
    level: 'mid',
    requestedLevel: 'mid',
};
const far: GeneratedPlantFieldLodState = {
    visible: true,
    level: 'far',
    requestedLevel: 'far',
};
const culled: GeneratedPlantFieldLodState = { ...far, visible: false };

function overview() {
    const camera = new OrthographicCamera(-3, 3, 3, -3);
    const viewport = { width: 390, height: 844 };
    const fields: GeneratedPlantCardField[] = [];
    const read = () => getCameraFrame(camera, viewport);
    const retention = new GeneratedPlantCardRetention();
    retention.begin(read(), fields, 0);
    camera.position.x += 1;
    retention.begin(read(), fields, 16);
    return { camera, fields, read, retention, viewport };
}

test('reversing a pan keeps the draw level while the actual visibility and requested level change', () => {
    const { retention, fields, camera, read } = overview();
    const outside = FIELD_VISIBILITY_MARGIN + 0.1;
    const left = {
        ...culled,
        retained: retention.retain(mid, outside, 2),
    };
    assert.equal(left.visible, false);
    assert.equal(left.requestedLevel, 'far');
    assert.equal(getPlantDrawLevel(left), getPlantDrawLevel(mid));
    camera.position.x += 0.1;
    retention.begin(read(), fields, 32);
    assert.equal(retention.retain(left, outside, 2), 'mid');
    camera.position.x -= 1.1;
    retention.begin(read(), fields, 48);
    assert.equal(getPlantDrawLevel({ ...mid, retained: 'far' }), 'mid');
    assert.equal(getPlantDrawLevel(culled), undefined);
    assert.equal(retention.retain(culled, outside, 1), undefined);
    assert.equal(retention.retain(undefined, outside, 1), undefined);
});

test('only previously drawn cards inside the exit margin can be retained', () => {
    const { retention } = overview();
    assert.equal(retention.retain(far, 1.05, 2), 'far');
    assert.equal(retention.retain(mid, 1.051, 1), undefined);
    assert.equal(
        retention.retain({ ...mid, requestedLevel: 'near' }, 0.5, 1),
        undefined,
    );
    assert.equal(
        retention.retain({ ...mid, level: 'near' }, 0.5, 1),
        undefined,
    );
});

test('reserve atlas capacity for visible crops and bound extra instances by whole fields', () => {
    const { retention } = overview();
    assert.equal(retention.retain(mid, 0.4, 15), 'mid');
    assert.equal(retention.retain(mid, 0.4, 2), undefined);
    assert.equal(retention.retain(mid, 0.4, 1), 'mid');
    assert.equal(retention.spritesFit(128, 144), true);
    assert.equal(retention.spritesFit(129, 144), false);
    assert.equal(retention.retain(far, 0.4, 192), 'far');
    assert.equal(retention.retain(far, 0.4, 1), undefined);
});

test('resting for 250 ms expires the buffer on the next frame', () => {
    const { retention, fields, read } = overview();
    assert.equal(retention.retain(far, 0.3, 3), 'far');
    retention.begin(read(), fields, 220);
    assert.equal(
        retention.retain({ ...culled, retained: 'far' }, 0.3, 3),
        'far',
    );
    assert.equal(retention.expired(265), false);
    assert.equal(retention.expired(266), true);
    retention.begin(read(), fields, 266);
    assert.equal(retention.retain(far, 0.3, 3), undefined);
    assert.equal(retention.expired(500), false);
});

test('a mutable camera frame cannot carry retained cards through a zoom, resize, rotation, edit or close-up', () => {
    const { camera, fields, read, retention, viewport } = overview();
    function expectReset(
        now: number,
        sources: GeneratedPlantCardField[] | null = fields,
    ) {
        retention.begin(read(), sources, now);
        assert.equal(retention.retain(mid, 0.5, 1), undefined);
    }
    camera.zoom = 2;
    camera.updateProjectionMatrix();
    expectReset(32);
    viewport.width++;
    expectReset(48);
    camera.rotateY(0.1);
    expectReset(64);
    camera.left -= 1;
    camera.updateProjectionMatrix();
    expectReset(80);
    expectReset(96, [...fields]);
    expectReset(112, null);
    expectReset(128);
    const perspective = getCameraFrame(new PerspectiveCamera());
    retention.begin(perspective, fields, 144);
    retention.begin(perspective, fields, 160);
    assert.equal(retention.retain(far, 0.4, 1), undefined);
});
