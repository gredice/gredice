import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
    type BillboardInstanceItem,
    createPlantBillboardInstances,
    updatePlantBillboardInstances,
} from './plantBillboardInstances';
import {
    midBillboardCardGeometry,
    packPlantBillboardClumpAccent,
} from './plantMidBillboardMaterial';

test('live batches share both quad passes and dispose only their exact-size instance data', () => {
    const first = createPlantBillboardInstances(7, 'shared');
    const second = createPlantBillboardInstances(8, 'shared');
    const prewarm = createPlantBillboardInstances(1);
    const source = midBillboardCardGeometry;
    assert.equal(first.data.count, 7);
    assert.equal(second.data.count, 8);
    assert.notEqual(first.data, second.data);
    assert.notEqual(first.geometry, second.geometry);
    assert.notEqual(prewarm.geometry.index, source.index);
    assert.deepEqual(first.geometry.groups, source.groups);
    assert.equal(first.geometry.groups.length, 2);
    const position = source.getAttribute('position');
    let disposed = 0;
    first.geometry.addEventListener('dispose', () => {
        disposed++;
        assert.equal(first.geometry.index, null);
        assert.equal(first.geometry.getAttribute('position'), undefined);
        assert.equal(first.geometry.getAttribute('instanceTint'), first.tint);
        assert.equal(second.geometry.index, source.index);
        assert.equal(second.geometry.getAttribute('position'), position);
    });
    // Strict Effects can release and remount a memoized batch.
    first.dispose();
    assert.equal(first.geometry.index, source.index);
    assert.equal(first.geometry.getAttribute('position'), position);
    first.dispose();
    assert.equal(disposed, 2);
    second.dispose();
    prewarm.dispose();
});

test('picking a moved card batch refreshes its bounds and ignores removed instances', () => {
    const instances = createPlantBillboardInstances(2, 'shared');
    const mesh = new THREE.InstancedMesh(
        instances.geometry,
        new THREE.MeshBasicMaterial(),
        2,
    );
    mesh.frustumCulled = false;
    const cardAt = (x: number): BillboardInstanceItem => ({
        card: { centerX: 0, centerY: 0, halfHeight: 1, halfWidth: 1 },
        color: '#ffffff',
        position: [x, 0, 0],
        scale: 1,
        swayPhase: 0,
    });
    function pick(x: number) {
        return new THREE.Raycaster(
            new THREE.Vector3(x, 0.25, 4),
            new THREE.Vector3(0, 0, -1),
        ).intersectObject(mesh)[0]?.instanceId;
    }

    updatePlantBillboardInstances(mesh, instances, [cardAt(0), cardAt(5)]);
    assert.equal(pick(5), 1);
    assert.ok(mesh.boundingSphere);
    mesh.computeBoundingBox();
    updatePlantBillboardInstances(mesh, instances, [cardAt(100)]);
    assert.equal(mesh.boundingBox, null);
    assert.equal(mesh.boundingSphere, null);
    assert.equal(pick(5), undefined);
    assert.equal(pick(100), 0);
    assert.equal(new THREE.Box3().setFromObject(mesh).min.x, 99);
    mesh.dispose();
    instances.dispose();
    mesh.material.dispose();
});

test('card attributes share a single upload and retain independent colors, dot layouts and motion', () => {
    const instances = createPlantBillboardInstances(2);
    const { geometry, data, tint, swayPhase, accent } = instances;
    const mesh = new THREE.InstancedMesh(
        geometry,
        new THREE.MeshBasicMaterial(),
        2,
    );
    const item: BillboardInstanceItem = {
        card: {
            centerX: -0.5,
            centerY: 0.25,
            halfHeight: 1.5,
            halfWidth: 0.75,
        },
        color: '#80ff00',
        position: [1, 2, 3],
        scale: 2,
        swayPhase: 1.25,
    };
    const layout = packPlantBillboardClumpAccent({
        centerV: 0.7,
        count: 3,
        radius: 0.18,
    });
    const withFruit = { ...item, accent: { color: '#ff0000', value: layout } };
    updatePlantBillboardInstances(mesh, instances, [
        withFruit,
        { ...item, color: '#0000ff', swayPhase: 2.5 },
    ]);
    assert.equal(tint.data, data);
    assert.equal(swayPhase.data, data);
    assert.equal(accent.data, data);
    assert.equal(data.version, 1);
    assert.equal(mesh.instanceMatrix.version, 1);
    assert.equal(data.array.byteLength, 2 * 8 * Float32Array.BYTES_PER_ELEMENT);
    assert.deepEqual(data.updateRanges, [{ start: 0, count: 16 }]);
    assert.deepEqual(Array.from(data.array), [
        Math.fround(new THREE.Color(item.color).r),
        1,
        0,
        1.25,
        1,
        0,
        0,
        layout,
        0,
        0,
        1,
        2.5,
        1,
        1,
        1,
        0,
    ]);
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(0, matrix);
    assert.deepEqual(
        matrix,
        new THREE.Matrix4().makeScale(1.5, 3, 1).setPosition(0, 2.5, 3),
    );
    assert.equal(accent.getW(0), layout);
    assert.equal(swayPhase.getX(1), 2.5);
    assert.equal(tint.getZ(1), 1);

    // Reusing a mesh for foliage after the fruit disappears must clear its dots.
    updatePlantBillboardInstances(mesh, instances, [item]);
    assert.equal(accent.getW(0), 0);
    assert.equal(mesh.count, 1);
    assert.deepEqual(data.updateRanges, [{ start: 0, count: 8 }]);
    mesh.dispose();
    geometry.dispose();
    mesh.material.dispose();
});
