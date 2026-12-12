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
        crop: { x: 0, y: 0, width: 1, height: 1 },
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
            224,
        );
        assert.deepEqual(Array.from(buffers.data.array.slice(12)), [
            0.25,
            0.5,
            0.125,
            0.125,
            -0.25,
            0.5,
            0,
            1,
            1.5,
            ...crop.tint,
        ]);
        assert.equal(buffers.sway.getX(0), 0);
    });

    it('trims asymmetric cards without moving, stretching or changing the sway of a texel', () => {
        const buffers = createPlantSpriteInstances(1);
        const mesh = new THREE.InstancedMesh(buffers.geometry, undefined, 1);
        const rect = { x: 0.125, y: 0.25, width: 0.5, height: 0.25 };
        const matrix = new THREE.Matrix4();
        const { tile, center } = buffers;
        // Include roots below and above the original card center. The old
        // shader evaluated smoothstep only on the two original edge rows.
        for (const centerY of [-1, 1, 3]) {
            updatePlantSpriteInstances(mesh, buffers, [
                { ...crop, tile: { ...crop.tile, crop: rect, centerY } },
            ]);
            mesh.getMatrixAt(0, matrix);
            assert.deepEqual(matrix.elements.slice(12, 15), crop.position);
            const half = crop.tile.extent / 2;
            const bottom = THREE.MathUtils.smoothstep(centerY / half - 1, 0, 1);
            const top = THREE.MathUtils.smoothstep(centerY / half + 1, 0, 1);
            for (const t of [0, 0.5, 1]) {
                const u = rect.x + rect.width * t;
                const v = rect.y + rect.height * t;
                assert.equal(
                    tile.getX(0) + tile.getZ(0) * t,
                    crop.tile.u + u * crop.tile.uvSize,
                );
                assert.equal(
                    tile.getY(0) + tile.getW(0) * t,
                    crop.tile.v + v * crop.tile.uvSize,
                );
                assert.equal(
                    (2 * t - 1 + center.getX(0)) * matrix.elements[0],
                    (crop.tile.centerX + (2 * u - 1) * half) * crop.scale,
                );
                assert.equal(
                    (2 * t - 1 + center.getY(0)) * matrix.elements[5],
                    (centerY + (2 * v - 1) * half) * crop.scale,
                );
                assert.equal(
                    THREE.MathUtils.lerp(center.getZ(0), center.getW(0), t),
                    THREE.MathUtils.lerp(bottom, top, v),
                );
            }
        }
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
        assert.deepEqual(buffers.data.updateRanges, [{ start: 0, count: 12 }]);
        assert.deepEqual(mesh.instanceMatrix.updateRanges, [
            { start: 0, count: 16 },
        ]);
        updatePlantSpriteInstances(mesh, buffers, []);
        assert.equal(mesh.visible, false);
        assert.deepEqual(buffers.data.updateRanges, []);
    });
});
