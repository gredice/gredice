import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
    createPlantStemGeometryShell,
    disposePlantStemGeometryShell,
} from './plantStemGeometry';

describe('plant stem geometry', () => {
    it('keeps the shared five-sided topology at ten triangles', () => {
        const geometry = createPlantStemGeometryShell();

        assert.equal(geometry.getAttribute('position').count, 12);
        assert.equal(geometry.index?.count, 30);
        assert.equal((geometry.index?.count ?? 0) / 3, 10);

        disposePlantStemGeometryShell(geometry);
    });

    it('uses eight triangles for overview stems and keeps both unit radius attachment rings', () => {
        const overview = createPlantStemGeometryShell('compact');
        const other = createPlantStemGeometryShell('compact');
        const focused = createPlantStemGeometryShell('full');
        const positions = overview.getAttribute('position');
        const normals = overview.getAttribute('normal');
        assert.equal(overview.index?.count, 8 * 3);
        assert.equal(overview.index, other.index);
        assert.notEqual(overview.index, focused.index);
        assert.ok(overview.index?.array.every((i) => i < positions.count));
        const endpoints = new Set<number>();
        for (let i = 0; i < positions.count; i++) {
            endpoints.add(positions.getY(i));
            const x = positions.getX(i);
            const z = positions.getZ(i);
            assert.ok(Math.abs(Math.hypot(x, z) - 1) < 1e-6);
            assert.equal(normals.getX(i), x);
            assert.equal(normals.getY(i), 0);
            assert.equal(normals.getZ(i), z);
        }
        assert.deepEqual(endpoints, new Set([0, 1]));
        overview.addEventListener('dispose', () => {
            assert.equal(overview.index, null);
            assert.equal(overview.hasAttribute('position'), false);
        });
        disposePlantStemGeometryShell(overview, 'compact');
        assert.equal(overview.index, other.index);
        disposePlantStemGeometryShell(other, 'compact');
        disposePlantStemGeometryShell(focused);
    });

    it('shares immutable topology while keeping instance radii batch-local', () => {
        const first = createPlantStemGeometryShell();
        const second = createPlantStemGeometryShell();
        const radius = new THREE.InstancedBufferAttribute(
            new Float32Array([0.1, 0.05]),
            2,
        );
        let disposeEventCount = 0;

        first.setAttribute('stemRadius', radius);
        first.addEventListener('dispose', () => {
            disposeEventCount += 1;
        });

        assert.equal(first.index, second.index);
        assert.equal(
            first.getAttribute('position'),
            second.getAttribute('position'),
        );
        assert.equal(
            first.getAttribute('normal'),
            second.getAttribute('normal'),
        );
        assert.equal(first.getAttribute('stemRadius'), radius);
        assert.equal(second.getAttribute('stemRadius'), undefined);

        disposePlantStemGeometryShell(first);
        disposePlantStemGeometryShell(first);

        assert.equal(first.index, second.index);
        assert.equal(
            first.getAttribute('position'),
            second.getAttribute('position'),
        );
        assert.equal(first.getAttribute('stemRadius'), radius);
        assert.equal(disposeEventCount, 2);

        disposePlantStemGeometryShell(second);
    });
});
