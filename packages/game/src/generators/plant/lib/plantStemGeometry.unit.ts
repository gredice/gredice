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

describe('chunky plant stem geometry', () => {
    it('adds a round cap above the unit segment and keeps both attachment rings', () => {
        for (const detail of ['full', 'compact'] as const) {
            const chunky = createPlantStemGeometryShell(detail, 'chunky');
            const flat = createPlantStemGeometryShell(detail);
            const positions = chunky.getAttribute('position');
            const normals = chunky.getAttribute('normal');
            const index = chunky.index;
            assert.ok(index);
            assert.notEqual(index, flat.index);
            assert.ok(
                index.count > (flat.index?.count ?? 0),
                `${detail} chunky stems should be rounder than flat ones`,
            );
            assert.ok(
                Array.from(index.array).every((i) => i < positions.count),
            );

            const rings = new Set<number>();
            let apexCount = 0;
            for (let i = 0; i < positions.count; i++) {
                const x = positions.getX(i);
                const y = positions.getY(i);
                const z = positions.getZ(i);
                rings.add(Number(y.toFixed(6)));
                if (y <= 1) {
                    assert.ok(Math.abs(Math.hypot(x, z) - 1) < 1e-6);
                    assert.equal(normals.getY(i), 0);
                } else {
                    // Cap vertices lie on a unit hemisphere above y = 1, and
                    // their normals point straight out of it.
                    assert.ok(Math.abs(Math.hypot(x, y - 1, z) - 1) < 1e-6);
                    assert.ok(Math.abs(normals.getX(i) - x) < 1e-6);
                    assert.ok(Math.abs(normals.getY(i) - (y - 1)) < 1e-6);
                    assert.ok(Math.abs(normals.getZ(i) - z) < 1e-6);
                }
                if (y === 2) {
                    apexCount += 1;
                }
            }
            assert.ok(rings.has(0) && rings.has(1) && rings.has(2));
            assert.equal(apexCount, 1);

            disposePlantStemGeometryShell(chunky, detail, 'chunky');
            disposePlantStemGeometryShell(flat, detail);
        }
    });

    it('shares one chunky topology per detail', () => {
        const first = createPlantStemGeometryShell('full', 'chunky');
        const second = createPlantStemGeometryShell('full', 'chunky');
        assert.equal(first.index, second.index);
        assert.equal(
            first.getAttribute('position'),
            second.getAttribute('position'),
        );
        disposePlantStemGeometryShell(first, 'full', 'chunky');
        // Disposing one shell leaves the shared topology to the others.
        assert.equal(first.index, second.index);
        assert.ok(second.index?.count);
        const third = createPlantStemGeometryShell('full', 'chunky');
        assert.equal(third.index, second.index);
        disposePlantStemGeometryShell(second, 'full', 'chunky');
        disposePlantStemGeometryShell(third, 'full', 'chunky');
    });
});
