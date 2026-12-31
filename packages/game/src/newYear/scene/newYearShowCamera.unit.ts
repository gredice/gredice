import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { newYearArrivalFlightSeconds } from '../newYearShowTimeline';
import {
    createNewYearShowCamera,
    getNewYearShowFov,
    resizeWaitingOverview,
} from './newYearShowCamera';

const aspect = 1280 / 800;
const eye = new Vector3(1, 1.6, -2);

function createOverview() {
    const overview = new OrthographicCamera(-640, 640, 400, -400, 0.01, 1_000);
    overview.position.set(-100, 100, -100);
    overview.zoom = 100;
    overview.lookAt(0, 0, 0);
    overview.updateProjectionMatrix();
    overview.updateMatrixWorld();
    return overview;
}

function createView({ look = { pitch: 0, yaw: 0 }, reducedMotion = false }) {
    const camera = new PerspectiveCamera();
    const overview = createOverview();
    const view = createNewYearShowCamera({
        camera,
        eye,
        look,
        overview,
        reducedMotion,
        yaw: -2.2,
    });
    return { camera, overview, view };
}

test('starts with the picture of the overview', () => {
    const { camera, overview, view } = createView({});
    view.update(0, 0, aspect);
    for (const point of [
        eye,
        new Vector3(0, 0.4, 0),
        new Vector3(3, 0.4, -3),
    ]) {
        const before = point.clone().project(overview);
        const after = point.clone().project(camera);
        assert.ok(
            Math.abs(before.x - after.x) < 0.03,
            `${before.x} ${after.x}`,
        );
        assert.ok(
            Math.abs(before.y - after.y) < 0.03,
            `${before.y} ${after.y}`,
        );
    }
});

test('flies down without a jump and ends looking up at the sky', () => {
    const { camera, view } = createView({});
    view.update(0, 0, aspect);
    const facing = camera.getWorldDirection(new Vector3());
    const step = 1 / 60;
    for (
        let time = step;
        time < newYearArrivalFlightSeconds + 0.1;
        time += step
    ) {
        view.update(time, step, aspect);
        const next = camera.getWorldDirection(new Vector3());
        assert.ok(facing.angleTo(next) < 0.06, `turned ${time}`);
        assert.ok(camera.position.y > 1.5, `under the ground ${time}`);
        facing.copy(next);
    }
    assert.deepEqual(camera.position, eye);
    assert.equal(camera.fov, getNewYearShowFov(aspect));
    assert.ok(facing.y > 0.2);
});

test('less motion means no flight', () => {
    const { camera, view } = createView({ reducedMotion: true });
    view.update(0, 0, aspect);
    assert.deepEqual(camera.position, eye);
    assert.ok(camera.getWorldDirection(new Vector3()).y > 0.2);
});

test('looks up almost to the zenith, never over it', () => {
    const look = { pitch: 9, yaw: 0 };
    const { camera, view } = createView({ look });
    view.update(20, 0, aspect);
    assert.ok(look.pitch < Math.PI / 2);
    const up = camera.getWorldDirection(new Vector3()).y;
    assert.ok(up > 0.99 && up < 1);
    look.pitch = -9;
    for (let index = 0; index < 120; index += 1)
        view.update(20, 1 / 60, aspect);
    assert.ok(camera.getWorldDirection(new Vector3()).y > -0.9);
});

test('a phone held upright gets a taller view', () => {
    assert.equal(getNewYearShowFov(390 / 844), 78);
    assert.ok(getNewYearShowFov(1280 / 800) < 70);
});

test('a turned screen reaches the overview that waits', () => {
    const overview = createOverview();
    const { zoom } = overview;
    const position = overview.position.clone();
    resizeWaitingOverview(overview, { height: 1_000, width: 700 });
    assert.deepEqual(
        [overview.left, overview.right, overview.top, overview.bottom],
        [-350, 350, 500, -500],
    );
    assert.equal(overview.zoom, zoom);
    assert.deepEqual(overview.position, position);
});
