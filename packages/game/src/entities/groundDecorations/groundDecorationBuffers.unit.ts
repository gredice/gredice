import assert from 'node:assert/strict';
import test from 'node:test';
import {
    Box3,
    Euler,
    InstancedBufferAttribute,
    InstancedMesh,
    Matrix4,
    OrthographicCamera,
    Quaternion,
    Vector3,
} from 'three';
import { getCameraFrame } from '../../spatial/cameraFrame';
import {
    createGroundDecorationBuffers,
    type GroundDecorationBatchInstance,
} from './groundDecorationBuffers';

function chunk(x: number) {
    const instance: GroundDecorationBatchInstance = {
        alphaTest: 0.125,
        aspect: 1.5,
        height: 0.75,
        opacity: 0.875,
        position: [x, 0, 0],
        rotationZ: 0.2,
        spriteName: 'flower',
        uvTransform: [0.25, 0.5, 0.125, 0.25],
        wobble: [1, 0.5, x, 1],
    };
    return {
        bounds: new Box3(new Vector3(x - 1, -1, -1), new Vector3(x + 1, 1, 1)),
        instances: [instance],
        key: String(x),
    };
}

function fixture() {
    const { geometry, update } = createGroundDecorationBuffers(2);
    const mesh = new InstancedMesh(geometry, undefined, 2);
    const chunks = [chunk(0), chunk(4)];
    const orientation = new Quaternion();
    const frame = { intersectsBox: () => true };
    const attributes = [
        'instanceAlphaOpacity',
        'instanceUvTransform',
        'instanceWobble',
    ].map((name) => {
        const attribute = geometry.getAttribute(name);
        assert.ok(attribute instanceof InstancedBufferAttribute);
        return attribute;
    });
    function visibleAttributes() {
        return attributes.map((buffer) =>
            Array.from(buffer.array.slice(0, buffer.itemSize * mesh.count)),
        );
    }
    function versions() {
        return [
            mesh.instanceMatrix.version,
            ...attributes.map((a) => a.version),
        ];
    }
    return {
        mesh,
        chunks,
        orientation,
        frame,
        update,
        versions,
        visibleAttributes,
    };
}

test('panning with the same visible decorations skips uploads and bounds scans while checking each chunk', (t) => {
    const { mesh, chunks, update, versions } = fixture();
    const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 1000);
    camera.position.set(-100, 100, -100);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    update(mesh, chunks, getCameraFrame(camera), camera.quaternion);
    const initial = versions();
    const write = t.mock.method(mesh, 'setMatrixAt');
    const box = t.mock.method(mesh, 'computeBoundingBox');
    const sphere = t.mock.method(mesh, 'computeBoundingSphere');
    const frame = getCameraFrame(camera);
    const tests = frame.metrics.frustumTests;

    for (let i = 1; i <= 12; i++) {
        const offset = i * 0.2;
        camera.position.set(-100 + offset, 100, -100);
        camera.lookAt(offset, 0, 0);
        camera.updateMatrixWorld();
        assert.equal(
            update(mesh, chunks, getCameraFrame(camera), camera.quaternion),
            false,
        );
    }
    assert.equal(frame.metrics.frustumTests - tests, 12 * chunks.length);
    assert.deepEqual(versions(), initial);
    assert.equal(write.mock.callCount(), 0);
    assert.equal(box.mock.callCount(), 0);
    assert.equal(sphere.mock.callCount(), 0);
});

test('turns reorient the authored sprite roll and refresh both bounds without rewriting static attributes', (t) => {
    const { mesh, chunks, update, versions, orientation, frame } = fixture();
    update(mesh, chunks, frame, orientation);
    const box = t.mock.method(mesh, 'computeBoundingBox');
    const sphere = t.mock.method(mesh, 'computeBoundingSphere');
    orientation.setFromEuler(new Euler(-Math.PI / 2, 0.4, 0));
    assert.equal(update(mesh, chunks, frame, orientation), false);
    const expected = new Matrix4().compose(
        new Vector3(4, 0, 0),
        orientation
            .clone()
            .multiply(new Quaternion().setFromEuler(new Euler(0, 0, 0.2))),
        new Vector3(1.125, 0.75, 1),
    );
    assert.deepEqual(
        mesh.instanceMatrix.array.slice(16),
        new Float32Array(expected.elements),
    );
    assert.deepEqual(versions(), [2, 1, 1, 1]);
    assert.equal(box.mock.callCount(), 1);
    assert.equal(sphere.mock.callCount(), 1);
    orientation.setFromEuler(new Euler(-Math.PI / 2 + 1e-8, 0.4, 0));
    update(mesh, chunks, frame, orientation);
    assert.deepEqual(versions(), [3, 1, 1, 1]);
});

test('trimming the tail refreshes bounds, swapping a visible chunk repacks its slot, and hidden meshes can return', () => {
    const {
        mesh,
        chunks,
        frame,
        update,
        versions,
        orientation,
        visibleAttributes,
    } = fixture();
    update(mesh, chunks, frame, orientation);
    const rightEdge = mesh.boundingBox?.max.x;
    assert.ok(rightEdge);
    const only = (index: number) => ({
        intersectsBox: (box: Box3) => box === chunks[index]?.bounds,
    });
    assert.equal(update(mesh, chunks, only(0), orientation), true);
    assert.equal(mesh.count, 1);
    assert.ok(mesh.boundingBox && mesh.boundingBox.max.x < rightEdge);
    assert.deepEqual(versions(), [1, 1, 1, 1]);
    assert.equal(update(mesh, chunks, only(1), orientation), true);
    assert.equal(mesh.instanceMatrix.array[12], 4);
    assert.equal(visibleAttributes()[2][2], 4);
    assert.deepEqual(versions(), [2, 2, 2, 2]);
    assert.equal(update(mesh, chunks, only(-1), orientation), true);
    assert.equal(mesh.visible, false);
    assert.equal(mesh.count, 0);
    assert.ok(mesh.boundingSphere?.isEmpty());
    assert.ok(mesh.boundingBox?.isEmpty());
    assert.equal(update(mesh, chunks, only(-1), orientation), false);
    assert.equal(update(mesh, chunks, frame, orientation), true);
    assert.equal(mesh.visible, true);
    assert.equal(mesh.count, 2);
    assert.deepEqual(versions(), [3, 3, 3, 3]);
});

test('edits update only changed slots and replacement meshes and geometries initialize their own buffers', (t) => {
    const { mesh, chunks, frame, update, orientation, visibleAttributes } =
        fixture();
    update(mesh, chunks, frame, orientation);
    const write = t.mock.method(mesh, 'setMatrixAt');
    const edited = chunk(6);
    edited.instances[0].alphaTest = 0.5;
    edited.instances[0].opacity = 0.75;
    edited.instances[0].uvTransform[0] = 0.5;
    const next = [chunks[0], edited];
    assert.equal(update(mesh, next, frame, orientation), true);
    assert.equal(write.mock.callCount(), 1);
    assert.equal(write.mock.calls[0].arguments[0], 1);
    assert.deepEqual(
        visibleAttributes().map((a) => a.slice(a.length / 2)),
        [
            [0.5, 0.75],
            [0.5, 0.5, 0.125, 0.25],
            [1, 0.5, 6, 1],
        ],
    );
    const replacement = new InstancedMesh(mesh.geometry, undefined, 2);
    assert.equal(update(replacement, next, frame, orientation), true);
    assert.deepEqual(
        replacement.instanceMatrix.array,
        mesh.instanceMatrix.array,
    );
    assert.deepEqual(replacement.boundingBox, mesh.boundingBox);
    const resized = createGroundDecorationBuffers(3);
    const larger = new InstancedMesh(resized.geometry, undefined, 3);
    assert.equal(resized.update(larger, next, frame, orientation), true);
    assert.equal(larger.count, 2);
    assert.deepEqual(
        larger.instanceMatrix.array.slice(0, 32),
        mesh.instanceMatrix.array,
    );
    assert.equal(
        resized.geometry.getAttribute('instanceAlphaOpacity').getX(1),
        0.5,
    );
});
