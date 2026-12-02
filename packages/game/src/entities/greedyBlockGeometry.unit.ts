import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    BoxGeometry,
    Float32BufferAttribute,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    Raycaster,
    Vector3,
} from 'three';
import { type BlockFaceCoverage, indexBlockFaces } from './blockFaceCoverage';
import { BlockFaceNeighbors } from './blockFaceNeighbors';
import { createMergedChunkGeometry } from './chunkedMeshGeometry';
import {
    hiddenBlockFaces,
    meshBlockSurfaces,
    prepareBlockGeometry,
} from './greedyBlockGeometry';

function greedyBlockGeometry(
    source: ReturnType<typeof blocks>,
    options: {
        uv?: 'unused' | 'repeat' | 'continuous';
        neighbors: readonly BlockFaceCoverage[];
    },
) {
    const plan = prepareBlockGeometry(source, options);
    return meshBlockSurfaces(plan, hiddenBlockFaces(plan, options.neighbors));
}

type Cell = [number, number, number];
function blocks(cells: Cell[], rotation = 0) {
    return createMergedChunkGeometry({
        geometry: new BoxGeometry(1, 0.4, 1),
        instances: cells.map((position) => ({ position, rotation })),
        localTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
        scale: undefined,
    });
}
function coverage(source: ReturnType<typeof blocks>) {
    return indexBlockFaces(prepareBlockGeometry(source).boundaries.values());
}

function hit(mesh: Mesh, x: number, z: number) {
    return new Raycaster(
        new Vector3(x, 4, z),
        new Vector3(0, -1, 0),
    ).intersectObject(mesh)[0];
}
function grid(size: number) {
    const cells: Cell[] = [];
    for (let x = 0; x < size; x++)
        for (let z = 0; z < size; z++) cells.push([x, 0, z]);
    return cells;
}

test('25 solid tiles become six outward rectangles, with all buried faces removed', () => {
    const source = blocks(grid(5), 1);
    const result = greedyBlockGeometry(source, {
        uv: 'unused',
        neighbors: [coverage(source)],
    });
    assert.equal(source.index?.count, 25 * 36);
    assert.equal(result.index?.count, 36);
    assert.equal(result.getAttribute('position').count, 24);
    const mesh = new Mesh(result, new MeshBasicMaterial());
    for (const [x, , z] of grid(5)) {
        const h = hit(mesh, x, z);
        assert.ok(
            h && Math.abs(h.point.y - 0.2) < 1e-6 && h.face?.normal.y === 1,
        );
    }
    assert.equal(hit(mesh, 5, 0), undefined);
});

test('holes, steps and disconnected tiles retain their exact surface', () => {
    const cells = grid(3).filter(([x, , z]) => x !== 1 || z !== 1);
    cells.push([0, 0.4, 0], [5, 0, 2]);
    const source = blocks(cells);
    const result = greedyBlockGeometry(source, {
        uv: 'unused',
        neighbors: [coverage(source)],
    });
    const mesh = new Mesh(result, new MeshBasicMaterial());
    assert.equal(hit(mesh, 1, 1), undefined);
    assert.equal(hit(mesh, 4, 2), undefined);
    for (const [x, , z] of cells) {
        const height = hit(mesh, x, z)?.point.y;
        assert.ok(
            height !== undefined &&
                Math.abs(height - (x === 0 && z === 0 ? 0.6 : 0.2)) < 1e-6,
        );
    }
});

test('mixed materials and neighboring chunks hide the exact contact and restore it on removal', () => {
    const left = blocks([[7, 0, 0]]),
        right = blocks([[8, 0, 0]], 1);
    const store = new BlockFaceNeighbors();
    store.register('0:0', coverage(left));
    const untouched = store.get('4:0');
    const remove = store.register('1:0', coverage(right));
    assert.equal(
        greedyBlockGeometry(left, { neighbors: store.get('0:0') }).index?.count,
        30,
    );
    assert.equal(
        greedyBlockGeometry(right, { neighbors: store.get('1:0') }).index
            ?.count,
        30,
    );
    assert.equal(store.get('4:0'), untouched);
    remove();
    assert.equal(
        greedyBlockGeometry(left, { neighbors: store.get('0:0') }),
        left,
    );
    // One partially overlapping wall cannot hide the entire neighboring wall.
    const short = blocks([[8, 0.15, 0]]);
    assert.equal(
        greedyBlockGeometry(left, { neighbors: [coverage(short)] }),
        left,
    );
});

test('preserves tiled texture phase and refuses discontinuous UVs and vertex colors', () => {
    const source = blocks([
        [0, 0, 0],
        [1, 0, 0],
    ]);
    const neighbors = [coverage(source)];
    const continuous = greedyBlockGeometry(source, {
        neighbors,
        uv: 'continuous',
    });
    const repeat = greedyBlockGeometry(source, { neighbors, uv: 'repeat' });
    assert.equal(continuous.index?.count, 60);
    assert.equal(repeat.index?.count, 36);
    const mesh = new Mesh(repeat, new MeshBasicMaterial());
    const a = hit(mesh, -0.25, 0)?.uv,
        b = hit(mesh, 0.75, 0)?.uv;
    assert.ok(a && b);
    assert.ok(Math.abs(Math.abs(a.x - b.x) - 1) < 1e-6);
    assert.ok(Math.abs(a.y - b.y) < 1e-6);
    const count = source.getAttribute('position').count;
    source.setAttribute(
        'color',
        new Float32BufferAttribute(
            Array.from({ length: count }, (_, i) => (i < count / 2 ? 0 : 1)),
            1,
        ),
    );
    assert.equal(
        greedyBlockGeometry(source, { neighbors, uv: 'unused' }).index?.count,
        60,
    );
});

test('greedily joins an oblique, sloped strip without flattening it', () => {
    const source = new PlaneGeometry(4, 2, 4, 2).rotateZ(0.6).rotateX(-1.1);
    const result = greedyBlockGeometry(source, { neighbors: [], uv: 'unused' });
    assert.equal(result.index?.count, 6);
    const position = result.getAttribute('position'),
        orig = source.getAttribute('position');
    const expected = [0, 4, 10, 14].map((i) =>
        new Vector3().fromBufferAttribute(orig, i),
    );
    for (let i = 0; i < position.count; i++) {
        const p = new Vector3().fromBufferAttribute(position, i);
        assert.ok(expected.some((corner) => p.distanceTo(corner) < 1e-6));
    }
});
