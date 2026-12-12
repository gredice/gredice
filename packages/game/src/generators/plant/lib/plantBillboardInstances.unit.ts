import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
    type BillboardInstanceItem,
    createPlantBillboardInstances,
    updatePlantBillboardInstances,
} from './plantBillboardInstances';
import { packPlantBillboardClumpAccent } from './plantMidBillboardMaterial';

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
