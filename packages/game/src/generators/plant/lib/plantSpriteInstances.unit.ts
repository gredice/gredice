import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
    createPlantSpriteInstances,
    type PlantSpriteItem,
    updatePlantSpriteInstances,
} from './plantSpriteInstances';

const crop: PlantSpriteItem = {
    position: [1, 2, 3],
    scale: 0.75,
    swayPhase: 1.5,
    tint: [1, 0.9375, 1.0625],
    tile: {
        u: 0.25,
        v: 0.5,
        uvSize: 0.125,
        centerX: -0.5,
        centerY: 1,
        extent: 4,
    },
};

describe('instanced crop sprites', () => {
    it('anchors the projected card to the root and packs its own view, sway and tint', () => {
        const buffers = createPlantSpriteInstances(2);
        const mesh = new THREE.InstancedMesh(buffers.geometry, undefined, 2);
        updatePlantSpriteInstances(mesh, buffers, [
            { ...crop, scale: 1, swayPhase: 0 },
            crop,
        ]);
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(1, matrix);
        assert.deepEqual(
            matrix,
            new THREE.Matrix4().makeScale(1.5, 1.5, 1).setPosition(1, 2, 3),
        );
        assert.equal(buffers.geometry.index?.count, 6);
        assert.equal(
            buffers.data.array.byteLength +
                mesh.instanceMatrix.array.byteLength,
            200,
        );
        assert.deepEqual(Array.from(buffers.data.array.slice(9)), [
            0.25,
            0.5,
            0.125,
            -0.25,
            0.5,
            1.5,
            ...crop.tint,
        ]);
        assert.equal(buffers.sway.getX(0), 0);
    });

    it('updates only live instances and drops stale bounds after a camera move', () => {
        const buffers = createPlantSpriteInstances(2);
        const mesh = new THREE.InstancedMesh(buffers.geometry, undefined, 2);
        updatePlantSpriteInstances(mesh, buffers, [crop, crop]);
        mesh.computeBoundingSphere();
        updatePlantSpriteInstances(mesh, buffers, [
            { ...crop, position: [15, 1, 4] },
        ]);
        assert.equal(mesh.count, 1);
        assert.equal(mesh.boundingSphere, null);
        assert.deepEqual(buffers.data.updateRanges, [{ start: 0, count: 9 }]);
        assert.deepEqual(mesh.instanceMatrix.updateRanges, [
            { start: 0, count: 16 },
        ]);
        updatePlantSpriteInstances(mesh, buffers, []);
        assert.equal(mesh.visible, false);
        assert.deepEqual(buffers.data.updateRanges, []);
    });
});
