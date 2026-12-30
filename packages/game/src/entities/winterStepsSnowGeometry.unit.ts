import assert from 'node:assert/strict';
import test from 'node:test';
import { type BufferGeometry, Vector3 } from 'three';
import { terrainRimDimensions } from './terrainRim/terrainRimGeometry';
import { createWinterStepsSnowGeometry } from './winterStepsSnowGeometry';
import { winterTileHeight } from './winterTerrainLayout';

function vertices(geometry: BufferGeometry) {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const layer = geometry.getAttribute('aSnowLayer');
    return Array.from({ length: position.count }, (_, index) => ({
        point: new Vector3().fromBufferAttribute(position, index),
        normal: new Vector3().fromBufferAttribute(normal, index),
        layer: layer.getX(index),
    }));
}

const round = (value: number) => Math.round(value * 1000) / 1000;

test('both treads run flat to the tile edge under one depth of snow', () => {
    const treads = vertices(createWinterStepsSnowGeometry('none', 'none'))
        .slice(0, 8)
        .map(({ point, normal, layer }) => {
            assert.deepEqual(normal.toArray(), [0, 1, 0]);
            assert.equal(layer, 1);
            assert.equal(Math.abs(point.z), 0.5);
            return [point.x, round(point.y)];
        });
    assert.deepEqual(
        [treads.slice(0, 4), treads.slice(4)].map((tread) => ({
            from: Math.min(...tread.map(([x]) => x)),
            to: Math.max(...tread.map(([x]) => x)),
            heights: [...new Set(tread.map(([, y]) => y))],
        })),
        [
            { from: -0.5, to: 0, heights: [winterTileHeight / 2] },
            { from: 0, to: 0.5, heights: [winterTileHeight] },
        ],
    );
});

test('snow lifts the top of every wall and never its foot', () => {
    const all = vertices(createWinterStepsSnowGeometry('folded', 'upright'));
    for (const { point, layer } of all) {
        // On the ground and where the riser meets the lower tread's level a
        // lifted foot would open a gap.
        if (point.y < 1e-6) assert.equal(layer, 0);
        if (Math.abs(point.y - winterTileHeight) < 1e-6) assert.equal(layer, 1);
        assert.ok(layer >= 0 && layer <= 1);
    }
});

test('faces wind the way their normals point', () => {
    const geometry = createWinterStepsSnowGeometry('folded', 'folded');
    const all = vertices(geometry);
    const index = Array.from(geometry.getIndex()?.array ?? []);
    assert.ok(index.length > 0);
    for (let at = 0; at < index.length; at += 3) {
        const a = all[index[at]];
        const b = all[index[at + 1]];
        const c = all[index[at + 2]];
        const edge = new Vector3().subVectors(b.point, a.point);
        const face = new Vector3()
            .subVectors(c.point, a.point)
            .cross(edge)
            .negate();
        if (face.length() < 1e-9) continue;
        const normal = new Vector3().add(a.normal).add(b.normal).add(c.normal);
        assert.ok(face.dot(normal) > 0, `triangle ${at / 3}`);
    }
});

test('the lip spans the riser and turns onto the rim of an open side', () => {
    const { lipReach } = terrainRimDimensions;
    const bounds = (
        ...lips: Parameters<typeof createWinterStepsSnowGeometry>
    ) => {
        const lip = vertices(createWinterStepsSnowGeometry(...lips))
            // The pieces after the nine flat faces.
            .slice(9 * 4)
            .map(({ point }) => point);
        assert.equal(round(Math.min(...lip.map(({ x }) => x))), -lipReach);
        return [
            round(Math.min(...lip.map(({ z }) => z))),
            round(Math.max(...lip.map(({ z }) => z))),
        ];
    };
    assert.deepEqual(bounds('none', 'none'), [-0.5, 0.5]);
    assert.deepEqual(bounds('folded', 'none'), [-round(0.5 + lipReach), 0.5]);
    assert.deepEqual(bounds('none', 'upright'), [-0.5, round(0.5 + lipReach)]);
});
