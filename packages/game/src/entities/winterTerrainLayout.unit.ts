import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { resolveTerrainRimPlacements } from './terrainRim/terrainRimPlacements';
import {
    createWinterShoreGeometry,
    getWinterTerrainLayout,
    icicleScale,
} from './winterTerrainLayout';

const data = getLocalSandboxBlockData();
function cell(x: number, z: number, ...names: string[]) {
    return {
        blocks: names.map((name, i) => ({
            id: `${x}:${z}:${i}`,
            name,
            rotation: 0,
        })),
        position: new Vector3(x, 0, z),
    };
}
const origin = cell(0, 0, 'WinterLakeIce');
const east = cell(1, 0, 'WinterMagicIce');
const south = cell(0, 1, 'WinterLakeIce');
const diagonal = cell(1, 1, 'WinterLakeIce');
const at = (garden: ReturnType<typeof cell>[], tile = origin, rotation = 0) =>
    getWinterTerrainLayout(garden, data, tile.position, 0, rotation);

test('pond banks follow equal-height mixed ice, including bridge edits and holes', () => {
    assert.equal(at([origin, diagonal]).shore, 15);
    assert.equal(at([origin, east, south, diagonal]).shore, 6);
    assert.equal(at([origin, east, south]).shore, 6);
    assert.equal(at([origin, east]).shore, 14);
    assert.equal(at([origin, cell(1, 0, 'Block_Water')]).shore, 15);
    assert.equal(
        at([origin, cell(1, 0, 'Block_Snow', 'WinterLakeIce')]).shore,
        15,
    );
    const ring = Array.from({ length: 9 }, (_, i) =>
        cell((i % 3) - 1, Math.floor(i / 3) - 1, 'WinterMagicIce'),
    );
    assert.equal(at(ring).shore, 0);
    assert.equal(at(ring).glints, false);
    assert.equal(at(ring, east).shore, 1);
    const island = ring.filter((_, i) => i !== 4);
    assert.equal(at(island, east).shore, 5);
    assert.equal(at([...island, origin], east).shore, 1);
});

test('each rotated shore has two upward-facing triangles per exposed edge', () => {
    for (let turn = 0; turn < 4; turn++) {
        const { shore } = at([origin, east], origin, turn);
        assert.equal(shore & (1 << ((4 - turn) % 4)), 0);
        const geometry = createWinterShoreGeometry(shore);
        assert.equal(geometry.index?.count, 18);
        const normals = geometry.getAttribute('normal');
        for (let i = 0; i < normals.count; i++)
            assert.equal(normals.getY(i), 1);
        geometry.dispose();
    }
});

test('snow caps and cliffs share a top and clip icicles above a lower ledge', () => {
    const cliff = cell(0, 0, 'WinterCliff');
    const snow = cell(1, 0, 'Block_Snow');
    const west = cell(-1, 0, 'WinterCliff');
    assert.deepEqual(
        at([cliff, snow, west]).clearance.map(icicleScale),
        [0, 1, 0, 1],
    );
    assert.deepEqual(at([cliff]).clearance.map(icicleScale), [1, 1, 1, 1]);
    const rims = resolveTerrainRimPlacements(data, [cliff, snow]);
    assert.ok(rims.some(({ turn }) => turn === 0));
    assert.ok(!rims.some(({ turn, kind }) => turn === 2 && kind === 'edge'));
    const tread = cell(1, 0, 'WinterSnowSteps');
    const gap = at([cliff, tread]).clearance[0];
    assert.equal(gap, 0.2);
    assert.ok(icicleScale(gap) > 0 && icicleScale(gap) < 1);
    tread.blocks[0].rotation = 2;
    assert.equal(at([cliff, tread]).clearance[0], 0);
});
