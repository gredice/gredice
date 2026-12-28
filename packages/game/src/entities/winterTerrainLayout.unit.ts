import assert from 'node:assert/strict';
import test from 'node:test';
import {
    BoxGeometry,
    BufferGeometry,
    Float32BufferAttribute,
    Vector3,
} from 'three';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { getWeatherSurfaceGeometryTriangleStats } from '../scene/weatherSurfaceGeometry';
import {
    blockBoundaryFace,
    isBlockFaceHidden,
    readTriangle,
} from './blockFaceCoverage';
import { resolveTerrainRimPlacements } from './terrainRim/terrainRimPlacements';
import {
    createWinterShoreGeometry,
    getIndividualSnowFaceCoverage,
    getSnowTileHiddenSides,
    getSnowTileOverlayPreset,
    getWinterSnowSurfaceGeometry,
    getWinterStepsSideLips,
    getWinterTerrainLayout,
    getWinterTrackJoins,
    hideSnowTileSides,
    icicleScale,
    winterShoreProfile,
    winterTileHeight,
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

test('flat snow erases buried walls and preserves walls next to lower or sloped ground', () => {
    const tile = cell(0, 0, 'Block_Snow', 'Block_Snow');
    const east = cell(1, 0, 'Block_Snow', 'Block_Snow');
    const north = cell(0, -1, 'Block_Snow');
    const west = cell(-1, 0, 'Block_Snow', 'WinterSledTrack_Angle');
    const south = cell(0, 1, 'Block_Snow', 'WinterSledTrack_Angle');
    const garden = [tile, east, north, west, south];
    const hidden = getSnowTileHiddenSides(garden, data, tile.position, 0.4);
    assert.equal(hidden, 0b0101);
    assert.equal(
        getSnowTileHiddenSides([tile, east], data, tile.position, 0.4, 1),
        0b1000,
    );
    // The full ramp crest hides the west wall; the slanted south side
    // reveals part of its wall. The lower north tile reveals the upper wall.
    const source = new BoxGeometry(1, 0.4, 1);
    const exposed = hideSnowTileSides(source, hidden);
    assert.equal(exposed.index?.count, 24);
    assert.equal(hideSnowTileSides(source, hidden), exposed);
    assert.equal(hideSnowTileSides(source, 0), source);
    assert.equal(source.index?.count, 36);
    source.dispose();
});

// The steps' own sides are +x (the back), -z, -x (the front) and +z.
const steps = (rotation: number, x = 0, z = 0) => {
    const stack = cell(x, z, 'WinterSnowSteps');
    stack.blocks[0].rotation = rotation;
    return stack;
};
const beside = [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1],
] as const;

test('snow steps hide a side only behind ground as high as both treads', () => {
    for (const rotation of [0, 1, 2, 3]) {
        const tile = steps(rotation);
        const hidden = (...garden: ReturnType<typeof cell>[]) =>
            getSnowTileHiddenSides(
                [tile, ...garden],
                data,
                tile.position,
                0,
                rotation,
                'stairs',
            );
        const side = (local: number, name: string) => {
            const [x, z] = beside[(local + rotation) % 4];
            return cell(x, z, name);
        };
        assert.equal(hidden(), 0);
        for (const local of [0, 1, 2, 3]) {
            assert.equal(hidden(side(local, 'Block_Snow')), 1 << local);
        }
        // A flight beside this one covers its side exactly; turned round, it
        // is lower beside the upper tread.
        const [x, z] = beside[(1 + rotation) % 4];
        assert.equal(hidden(steps(rotation, x, z)), 0b0010);
        assert.equal(hidden(steps((rotation + 2) % 4, x, z)), 0);
    }
});

test('the lip on the riser turns the corner only onto a rim', () => {
    for (const rotation of [0, 1, 2, 3]) {
        const tile = steps(rotation);
        const lips = (...garden: ReturnType<typeof cell>[]) =>
            getWinterStepsSideLips(
                [tile, ...garden],
                data,
                tile.position,
                0,
                rotation,
            );
        const [x, z] = beside[(1 + rotation) % 4];
        const [oppositeX, oppositeZ] = beside[(3 + rotation) % 4];
        assert.deepEqual(lips(), ['folded', 'folded']);
        assert.deepEqual(lips(cell(x, z, 'Block_Snow')), ['none', 'folded']);
        assert.deepEqual(lips(cell(oppositeX, oppositeZ, 'Block_Snow')), [
            'folded',
            'none',
        ]);
        assert.deepEqual(lips(steps(rotation, x, z)), ['none', 'folded']);
        // The lower tread of a turned flight lies half a block down.
        assert.deepEqual(lips(steps((rotation + 2) % 4, x, z)), [
            'upright',
            'folded',
        ]);
    }
});

test('the overlay fallback keeps terrain mode for plain tiles and tracks', () => {
    // Without the integrated weather surface, a snow tile falls back to the
    // overlay. Only terrain mode drops buried walls and lifts the cap evenly.
    for (const track of [false, true]) {
        const preset = getSnowTileOverlayPreset(track);
        assert.equal(preset.terrainOverlay, true);
        assert.equal(preset.noiseAmplitude, 0);
    }
});

test('a snow tile hides both triangles of the opposite batched wall', () => {
    const source = new BoxGeometry(1, 0.4, 1);
    const faces = getIndividualSnowFaceCoverage(source, 0, 0.2, 0, 0);
    const batch = source.clone().translate(1, Math.fround(0.2), 0);
    const shared = [];
    for (let i = 0; i < (batch.index?.count ?? 0); i += 3) {
        const triangle = readTriangle(batch, i);
        if (!triangle.every(([x]) => x === 0.5)) continue;
        const face = blockBoundaryFace(triangle);
        assert.ok(face);
        shared.push(face);
    }
    assert.equal(shared.length, 2);
    assert.ok(shared.every((face) => isBlockFaceHidden(face, [faces])));
    source.dispose();
    batch.dispose();
});

test('a rotated track matches only facing runners at the toe and crest heights', () => {
    for (const [turn, [x, z]] of [
        [1, 0],
        [0, -1],
        [-1, 0],
        [0, 1],
    ].entries()) {
        const slope = cell(0, 0, 'Block_Snow', 'WinterSledTrack_Angle');
        slope.blocks[1].rotation = turn;
        const toe = cell(-x, -z, 'WinterSledTrack');
        toe.blocks[0].rotation = turn + 1;
        const crest = cell(x, z, 'Block_Snow', 'WinterSledTrackCurve');
        crest.blocks[1].rotation = turn + 2;
        const joins = () =>
            getWinterTrackJoins(
                [slope, toe, crest],
                data,
                slope.position,
                0.4,
                'WinterSledTrack_Angle',
                turn,
            );
        assert.equal(joins(), 0b0101);
        toe.blocks[0].rotation = turn;
        assert.equal(joins(), 0b0001);
        crest.blocks.shift();
        assert.equal(joins(), 0);
    }
});

test('track snow preserves the tint through joins and fades into plain snow', () => {
    const source = new BufferGeometry();
    source.setAttribute(
        'position',
        new Float32BufferAttribute(
            [-0.5, 0, 0, 0, 0.187, -0.2, 0.5, 0.4, 0],
            3,
        ),
    );
    source.setAttribute(
        'color',
        new Float32BufferAttribute(
            [0.3, 0.4, 0.5, 0.3, 0.4, 0.5, 0.3, 0.4, 0.5],
            3,
        ),
    );
    const snowy = getWinterSnowSurfaceGeometry(source, 0, 'ramp');
    assert.equal(getWinterSnowSurfaceGeometry(source, 0, 'ramp'), snowy);
    assert.equal(
        getWeatherSurfaceGeometryTriangleStats(snowy)?.skirtTriangleCount,
        0,
    );
    const tint = snowy.getAttribute('aSnowTerrainTint');
    assert.equal(tint.getX(0), 1);
    assert.notEqual(tint.getX(1), 1);
    assert.equal(tint.getX(2), 1);
    const joined = getWinterSnowSurfaceGeometry(source, 0, 'ramp', 0b0101);
    const through = joined.getAttribute('aSnowTerrainTint');
    assert.equal(through.getX(0), tint.getX(1));
    assert.equal(through.getX(2), tint.getX(1));
    assert.equal(tint.getX(0), 1);
    const distance = snowy.getAttribute('aSnowTopDistance');
    assert.equal(distance.getX(0), 0);
    assert.ok(Math.abs(distance.getX(1) - 0.013) < 1e-6);
    assert.equal(distance.getX(2), 0);
    assert.equal(source.hasAttribute('aSnowTerrainTint'), false);
    source.dispose();
});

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

test('each rotated shore rims its exposed edges with a low rounded bank', () => {
    const strips = winterShoreProfile.length - 1;
    for (let turn = 0; turn < 4; turn++) {
        const { shore } = at([origin, east], origin, turn);
        assert.equal(shore & (1 << ((4 - turn) % 4)), 0);
        const geometry = createWinterShoreGeometry(shore);
        assert.equal(geometry.index?.count, 3 * strips * 6);
        const positions = geometry.getAttribute('position');
        const normals = geometry.getAttribute('normal');
        let crest = 0;
        for (let i = 0; i < positions.count; i++) {
            crest = Math.max(crest, positions.getY(i) - winterTileHeight);
            assert.ok(Math.abs(positions.getX(i)) <= 0.502);
            assert.ok(Math.abs(positions.getZ(i)) <= 0.502);
            // Faces up on the ice and out over the edge, never down.
            assert.ok(normals.getY(i) > -1e-6);
            if (positions.getY(i) > winterTileHeight)
                assert.ok(normals.getY(i) > 0.5);
        }
        assert.ok(crest > 0.008 && crest < 0.015);
        geometry.dispose();
    }
    // Two banks meet on the diagonal of an outside corner and end square
    // against a neighbouring tile of ice.
    const corner = createWinterShoreGeometry(0b0011).getAttribute('position');
    const ends = new Set<string>();
    for (let i = 0; i < corner.count; i++) {
        const [x, z] = [corner.getX(i), corner.getZ(i)];
        if (Math.abs(Math.abs(x) - Math.abs(z)) < 1e-6) ends.add('diagonal');
        if (Math.abs(z) === 0.5 || Math.abs(x) === 0.5) ends.add('square');
    }
    assert.deepEqual([...ends].sort(), ['diagonal', 'square']);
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
