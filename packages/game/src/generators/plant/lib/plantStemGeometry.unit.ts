import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
    createPlantStemGeometryShell,
    createPlantStemTubeGeometry,
    disposePlantStemGeometryShell,
} from './plantStemGeometry';

describe('plant stem geometry', () => {
    it('keeps full stems at 56 triangles and overview stems at 30', () => {
        const overview = createPlantStemGeometryShell('compact');
        const other = createPlantStemGeometryShell('compact');
        const focused = createPlantStemGeometryShell('full');

        assert.equal((focused.index?.count ?? 0) / 3, 56);
        assert.equal((overview.index?.count ?? 0) / 3, 30);
        assert.equal(overview.index, other.index);
        assert.notEqual(overview.index, focused.index);
        overview.addEventListener('dispose', () => {
            assert.equal(overview.index, null);
            assert.equal(overview.hasAttribute('position'), false);
        });
        disposePlantStemGeometryShell(overview, 'compact');
        assert.equal(overview.index, other.index);
        disposePlantStemGeometryShell(other, 'compact');
        disposePlantStemGeometryShell(focused);
    });

    it('gives sprite cards a plain five-sided tube of ten triangles', () => {
        const tube = createPlantStemTubeGeometry();
        const positions = tube.getAttribute('position');
        const normals = tube.getAttribute('normal');

        assert.equal(positions.count, 12);
        assert.equal((tube.index?.count ?? 0) / 3, 10);
        assert.ok(tube.index?.array.every((i) => i < positions.count));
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
        tube.dispose();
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

    it('adds a round cap above the unit segment and keeps both attachment rings', () => {
        for (const detail of ['full', 'compact'] as const) {
            const stem = createPlantStemGeometryShell(detail);
            const positions = stem.getAttribute('position');
            const normals = stem.getAttribute('normal');
            const index = stem.index;
            assert.ok(index);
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

            disposePlantStemGeometryShell(stem, detail);
        }
    });

    it('shares one topology per detail', () => {
        const first = createPlantStemGeometryShell('full');
        const second = createPlantStemGeometryShell('full');
        assert.equal(first.index, second.index);
        assert.equal(
            first.getAttribute('position'),
            second.getAttribute('position'),
        );
        disposePlantStemGeometryShell(first, 'full');
        // Disposing one shell leaves the shared topology to the others.
        assert.equal(first.index, second.index);
        assert.ok(second.index?.count);
        const third = createPlantStemGeometryShell('full');
        assert.equal(third.index, second.index);
        disposePlantStemGeometryShell(second, 'full');
        disposePlantStemGeometryShell(third, 'full');
    });
});
