import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { vegetableTypeOptions } from './plant-definitions';
import { getPlantVegetableGeometry } from './plantVegetableGeometry';
import { vegetableMaterialProps } from './vegetableRenderMetadata';

test('produce geometry is shared per type and detail, with valid indexed surfaces', () => {
    assert.deepEqual(
        vegetableTypeOptions.map(({ value }) => value).sort(),
        Object.keys(vegetableMaterialProps).sort(),
    );
    for (const { value: type } of vegetableTypeOptions) {
        for (const detail of ['compact', 'full'] as const) {
            const geometry = getPlantVegetableGeometry(type, detail);
            assert.equal(geometry, getPlantVegetableGeometry(type, detail));
            const positions = geometry.getAttribute('position');
            const normals = geometry.getAttribute('normal');
            const index = geometry.index;
            assert.ok(index && index.count > 0 && index.count % 3 === 0);
            assert.equal(positions.count, normals.count);
            assert.ok(positions.array.every(Number.isFinite));
            assert.ok(normals.array.every(Number.isFinite));
            assert.ok(index.array.every((i) => i >= 0 && i < positions.count));
        }
    }
});

test('compact produce keeps height and footprint with fewer triangles for every crop', () => {
    let fullTriangles = 0;
    let compactTriangles = 0;
    for (const { value: type } of vegetableTypeOptions) {
        const full = getPlantVegetableGeometry(type, 'full');
        const compact = getPlantVegetableGeometry(type, 'compact');
        assert.ok(full.index && compact.index);
        assert.ok(compact.index.count < full.index.count, type);
        fullTriangles += full.index.count / 3;
        compactTriangles += compact.index.count / 3;

        full.computeBoundingBox();
        compact.computeBoundingBox();
        assert.ok(full.boundingBox && compact.boundingBox);
        const size = full.boundingBox.getSize(new Vector3());
        const small = compact.boundingBox.getSize(new Vector3());
        assert.equal(compact.boundingBox.min.y, full.boundingBox.min.y, type);
        assert.equal(compact.boundingBox.max.y, full.boundingBox.max.y, type);
        for (const axis of ['x', 'z'] as const) {
            assert.ok(Math.abs(small[axis] / size[axis] - 1) < 0.08, type);
        }
    }
    assert.ok(compactTriangles <= fullTriangles * 0.55);
});
