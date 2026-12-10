import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
    BoxGeometry,
    type BufferGeometry,
    DoubleSide,
    Float32BufferAttribute,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    Raycaster,
    Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    createWeatherSurfaceGeometry,
    WEATHER_SURFACE_ATTRIBUTE_NAMES,
    WEATHER_SURFACE_SKIRT,
} from '../scene/weatherSurfaceGeometry';
import { type BlockFaceCoverage, indexBlockFaces } from './blockFaceCoverage';
import { BlockFaceNeighbors } from './blockFaceNeighbors';
import { createMergedChunkGeometry } from './chunkedMeshGeometry';
import {
    hiddenBlockFaces,
    meshBlockSurfaces,
    prepareBlockGeometry,
    trackHiddenBlockFaces,
} from './greedyBlockGeometry';
import { bridgeWeatherCreases } from './helpers/weatherCreaseBridges';

function greedyBlockGeometry(
    source: ReturnType<typeof blocks>,
    options: {
        uv?: 'unused' | 'repeat' | 'continuous';
        strips?: 'keep' | 'drop' | 'lift';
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

test('retained plans recheck coverage when an occluding neighbor is removed', () => {
    const left = blocks([[7, 0, 0]]);
    const right = blocks([[8, 0, 0]], 1);
    const plan = prepareBlockGeometry(left);
    const leftFaces = coverage(left);
    const rightFaces = coverage(right);
    const first = hiddenBlockFaces(plan, [leftFaces, rightFaces]);
    assert.equal(first.size, 2);
    const unrelated = coverage(blocks([[9, 0, 4]]));
    assert.deepEqual(
        hiddenBlockFaces(plan, [leftFaces, rightFaces, unrelated]),
        first,
    );
    assert.deepEqual(hiddenBlockFaces(plan, [leftFaces, unrelated]), new Set());
    assert.deepEqual(
        hiddenBlockFaces(plan, [leftFaces, unrelated, rightFaces]),
        first,
    );
});

test('incremental visibility matches complete checks for arrivals, replacements and removals', () => {
    const plan = prepareBlockGeometry(blocks(grid(3)));
    const own = indexBlockFaces(plan.boundaries.values());
    const adjacent = coverage(blocks([[3, 0, 0]]));
    const partial = coverage(blocks([[3, 0.15, 0]]));
    const distant = coverage(blocks([[7, 0, 7]]));
    const initial = hiddenBlockFaces(plan, [own]);
    const resolve = trackHiddenBlockFaces(plan, {
        neighbors: [own],
        hidden: initial,
    });
    assert.equal(resolve([own, distant]), initial);
    const occluded = resolve([own, distant, adjacent]);
    assert.deepEqual(occluded, hiddenBlockFaces(plan, [own, adjacent]));
    assert.equal(occluded.size, initial.size + 2);
    assert.equal(resolve([adjacent, own]), occluded);
    assert.deepEqual(resolve([own, partial]), initial);
    assert.deepEqual(resolve([]), new Set());
    assert.deepEqual(resolve([adjacent, own]), occluded);
    assert.deepEqual(initial, hiddenBlockFaces(plan, [own]));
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

// Tiles prepared for snow the ground material draws: each carries a skirt
// along its open edges (`createWeatherSurfaceGeometry`).
function snowedBlocks(cells: Cell[], box = new BoxGeometry(1, 0.4, 1)) {
    return createMergedChunkGeometry({
        geometry: createWeatherSurfaceGeometry(box),
        instances: cells.map((position) => ({ position, rotation: 0 })),
        localTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
        scale: undefined,
    });
}

// The edge each skirt triangle hangs from, as its two ends.
function skirtEdges(geometry: BufferGeometry) {
    const surface = geometry.getAttribute(
        WEATHER_SURFACE_ATTRIBUTE_NAMES.surface,
    );
    const position = geometry.getAttribute('position');
    const index = geometry.index;
    assert.ok(index);
    const edges: [Vector3, Vector3][] = [];
    for (let offset = 0; offset < index.count; offset += 3) {
        const vertices = [0, 1, 2].map((i) => index.getX(offset + i));
        if (vertices.some((v) => surface.getX(v) !== WEATHER_SURFACE_SKIRT))
            continue;
        const points = vertices.map((v) =>
            new Vector3().fromBufferAttribute(position, v),
        );
        edges.push([
            points.reduce((a, b) => a.clone().min(b)),
            points.reduce((a, b) => a.clone().max(b)),
        ]);
    }
    return edges;
}

// Whether a skirt runs along the whole segment from `from` to `to`.
function skirted(
    edges: readonly [Vector3, Vector3][],
    from: [number, number, number],
    to: [number, number, number],
) {
    const on = ([a, b]: [Vector3, Vector3], p: Vector3) =>
        Math.abs(a.distanceTo(p) + p.distanceTo(b) - a.distanceTo(b)) < 1e-5;
    return edges.some(
        (edge) =>
            on(edge, new Vector3(...from)) && on(edge, new Vector3(...to)),
    );
}

test('a snowed field merges its faces and keeps one skirt along each side', () => {
    const source = snowedBlocks(grid(5));
    const result = greedyBlockGeometry(source, {
        uv: 'unused',
        strips: 'lift',
        neighbors: [coverage(source)],
    });
    // 12 box triangles and 32 skirt triangles per tile.
    assert.equal(source.index?.count, 25 * 44 * 3);
    assert.equal(skirtEdges(source).length, 25 * 32);
    // Six merged faces, and along each of the 4 sides one skirt (two
    // triangles) for the top, the top and bottom of the side and the bottom,
    // each as long as the side.
    const edges = skirtEdges(result);
    assert.equal(edges.length, 4 * 4 * 2);
    assert.equal(result.index?.count, (12 + edges.length) * 3);
    for (const [a, b] of edges) assert.ok(Math.abs(a.distanceTo(b) - 5) < 1e-5);
    for (const y of [0.2, -0.2]) {
        assert.ok(skirted(edges, [-0.5, y, -0.5], [4.5, y, -0.5]));
        assert.ok(skirted(edges, [4.5, y, -0.5], [4.5, y, 4.5]));
    }
    const mesh = new Mesh(result, new MeshBasicMaterial());
    for (const [x, , z] of grid(5))
        assert.ok(Math.abs((hit(mesh, x, z)?.point.y ?? 0) - 0.2) < 1e-6);
});

test('a snowed field keeps the skirts where its faces end, around a hole too', () => {
    const cells = grid(5).filter(([x, , z]) => x !== 2 || z !== 2);
    const source = snowedBlocks(cells);
    const edges = skirtEdges(
        greedyBlockGeometry(source, {
            uv: 'unused',
            strips: 'lift',
            neighbors: [coverage(source)],
        }),
    );
    for (const [from, to] of [
        [
            [1.5, 0.2, 1.5],
            [1.5, 0.2, 2.5],
        ],
        [
            [2.5, 0.2, 1.5],
            [2.5, 0.2, 2.5],
        ],
        [
            [1.5, 0.2, 1.5],
            [2.5, 0.2, 1.5],
        ],
        [
            [1.5, 0.2, 2.5],
            [2.5, 0.2, 2.5],
        ],
    ] satisfies [number, number, number][][])
        assert.ok(skirted(edges, from, to), `no skirt from ${from} to ${to}`);
    // The joint between the first two tiles lies inside a merged face.
    assert.equal(skirted(edges, [0.5, 0.2, -0.4], [0.5, 0.2, 0.4]), false);
    // The hole splits the top into four faces; their seams keep skirts.
    assert.ok(edges.length < skirtEdges(source).length / 6);
});

test('a snowed field drops the skirts that snow never lifts', () => {
    // The bottom stays put, as on a bridged ramp (`aSnowLayer` 0 below).
    const box = new BoxGeometry(1, 0.4, 1);
    const position = box.getAttribute('position');
    box.setAttribute(
        WEATHER_SURFACE_ATTRIBUTE_NAMES.snowLayer,
        new Float32BufferAttribute(
            Array.from({ length: position.count }, (_, i) =>
                position.getY(i) < 0 ? 0 : 1,
            ),
            1,
        ),
    );
    const source = snowedBlocks(grid(3), box);
    const edges = skirtEdges(
        greedyBlockGeometry(source, {
            uv: 'unused',
            strips: 'lift',
            neighbors: [coverage(source)],
        }),
    );
    assert.ok(edges.length > 0);
    assert.ok(edges.every(([a, b]) => a.y > 0 && b.y > 0));
});

test('a snowed tile with nothing to merge keeps every skirt', () => {
    const source = snowedBlocks([[0, 0, 0]]);
    assert.equal(
        greedyBlockGeometry(source, {
            uv: 'unused',
            strips: 'lift',
            neighbors: [coverage(source)],
        }),
        source,
    );
});

async function modelGeometry(file: string, node?: string) {
    const bytes = await readFile(
        new URL(
            `../../../../apps/garden/public/assets/models/${file}.glb`,
            import.meta.url,
        ),
    );
    const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        '',
    );
    const meshes: Mesh[] = [];
    scene.traverse((object) => {
        if (object instanceof Mesh) meshes.push(object);
    });
    const mesh = node ? meshes.find(({ name }) => name === node) : meshes[0];
    assert.ok(mesh);
    return mesh.geometry;
}

function zeroAreaTriangles(geometry: BufferGeometry) {
    const position = geometry.getAttribute('position');
    const index = geometry.index;
    assert.ok(index);
    let count = 0;
    for (let offset = 0; offset < index.count; offset += 3) {
        const [a, b, c] = [0, 1, 2].map((i) =>
            new Vector3().fromBufferAttribute(position, index.getX(offset + i)),
        );
        if (b.clone().sub(a).cross(c.clone().sub(a)).length() < 1e-9)
            count += 1;
    }
    return count;
}

const smoothstep = (from: number, to: number, value: number) => {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
};

// Snow lifts each vertex as the integrated ground snow does on the GPU
// (`weatherSnowVertexDisplacement` in scene/weatherSurfaceMaterial.ts), for
// full weather snow of one depth.
function liftSnow(geometry: BufferGeometry, thickness = 0.15, exponent = 3) {
    const lifted = geometry.clone();
    const position = lifted.getAttribute('position');
    const normal = lifted.getAttribute('normal');
    const layer = lifted.getAttribute(
        WEATHER_SURFACE_ATTRIBUTE_NAMES.snowLayer,
    );
    const topDistance = lifted.getAttribute(
        WEATHER_SURFACE_ATTRIBUTE_NAMES.snowTopDistance,
    );
    for (let vertex = 0; vertex < position.count; vertex++) {
        const n = new Vector3().fromBufferAttribute(normal, vertex).normalize();
        const alignment = Math.min(1, Math.max(0, n.y));
        const side = 1 - smoothstep(0.4, 0.85, alignment);
        const distance = topDistance.getX(vertex) * (1 - side);
        const band = Math.min(1, Math.max(0, 1 - distance / thickness));
        const shape = alignment ** exponent * (1 - side) + band * side;
        const depth = Math.min(1, Math.max(0, shape)) * thickness;
        const sideDepth = Math.min(depth, Math.max(0, depth - distance));
        const amount =
            (depth * (1 - side) + sideDepth * side) *
            Math.min(1, Math.max(0, layer.getX(vertex)));
        const direction = n
            .multiplyScalar(1 - side)
            .add(new Vector3(0, side, 0))
            .normalize();
        position.setXYZ(
            vertex,
            position.getX(vertex) + direction.x * amount,
            position.getY(vertex) + direction.y * amount,
            position.getZ(vertex) + direction.z * amount,
        );
    }
    return lifted;
}

// Where rays from above and from the four isometric sides first meet the
// snowed surface.
function snowedSurface(geometry: BufferGeometry, cells: readonly Cell[]) {
    const mesh = new Mesh(
        liftSnow(geometry),
        new MeshBasicMaterial({ side: DoubleSide }),
    );
    const xs = cells.map(([x]) => x);
    const zs = cells.map(([, , z]) => z);
    const hits: (number | undefined)[] = [];
    for (const direction of [
        new Vector3(0, -1, 0),
        new Vector3(-1, -1.3, -1).normalize(),
        new Vector3(1, -1.3, -1).normalize(),
        new Vector3(-1, -1.3, 1).normalize(),
        new Vector3(1, -1.3, 1).normalize(),
    ])
        for (
            let x = Math.min(...xs) - 1.5;
            x <= Math.max(...xs) + 1.5;
            x += 0.083
        )
            for (
                let z = Math.min(...zs) - 1.5;
                z <= Math.max(...zs) + 1.5;
                z += 0.083
            )
                hits.push(
                    new Raycaster(
                        new Vector3(x, 3, z).addScaledVector(direction, -1),
                        direction,
                    ).intersectObject(mesh)[0]?.distance,
                );
    return hits;
}

test('snowed ground lifts to the same surface merged as in tiles', async () => {
    const sand = await modelGeometry('BlockSand');
    const ramp = bridgeWeatherCreases(await modelGeometry('BlockSandAngle'));
    const corner = bridgeWeatherCreases(
        await modelGeometry('BlockTerrainCorner', 'Block_Sand_Corner_1'),
    );
    const reverseCorner = bridgeWeatherCreases(
        await modelGeometry(
            'BlockTerrainReverseCorner',
            'Block_Sand_Reverse_Corner_1',
        ),
    );
    const cases: [string, BufferGeometry, Cell[], number][] = [
        [
            'a field with a hole',
            new BoxGeometry(1, 0.4, 1),
            grid(5).filter(([x, , z]) => x !== 2 || z !== 2),
            0,
        ],
        ['a step', sand, [...grid(3), [1, 0.4, 1], [2, 0.4, 1]], 0],
        // Crease bridges between merged slopes and hidden sides, and the
        // joined hem along the toe.
        [
            'a row of ramps',
            ramp,
            Array.from({ length: 6 }, (_, z): Cell => [0, 0, z]),
            0,
        ],
        // Each ramp's back wall stands on the floor merged under the next
        // ramp's toe; its skirt still closes the wall's foot.
        [
            'a saw of ramps',
            ramp,
            Array.from({ length: 3 }, (_, x): Cell => [x, 0, 0]),
            0,
        ],
        [
            'corners',
            corner,
            Array.from({ length: 4 }, (_, z): Cell => [0, 0, z]),
            0,
        ],
        [
            'reverse corners',
            reverseCorner,
            Array.from({ length: 4 }, (_, z): Cell => [0, 0, z]),
            1,
        ],
    ];
    for (const [name, template, cells, rotation] of cases) {
        const tiles = createMergedChunkGeometry({
            geometry: createWeatherSurfaceGeometry(template),
            instances: cells.map((position) => ({ position, rotation })),
            localTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
            scale: undefined,
        });
        const merged = greedyBlockGeometry(tiles, {
            uv: 'unused',
            strips: 'lift',
            neighbors: [coverage(tiles)],
        });
        assert.ok((merged.index?.count ?? 0) < (tiles.index?.count ?? 0), name);
        const expected = snowedSurface(tiles, cells);
        const actual = snowedSurface(merged, cells);
        const differ = expected.filter(
            (distance, i) =>
                (distance === undefined) !== (actual[i] === undefined) ||
                Math.abs((distance ?? 0) - (actual[i] ?? 0)) > 1e-3,
        );
        assert.equal(differ.length, 0, name);
    }
});

test('ground without snow drops every zero-area strip', async () => {
    const ramp = bridgeWeatherCreases(await modelGeometry('BlockSandAngle'));
    const source = createMergedChunkGeometry({
        geometry: ramp,
        instances: Array.from({ length: 8 }, (_, z) => ({
            position: [0, 0, z] satisfies Cell,
            rotation: 0,
        })),
        localTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
        scale: undefined,
    });
    assert.ok(zeroAreaTriangles(source) > 0);
    const kept = greedyBlockGeometry(source, {
        uv: 'unused',
        neighbors: [coverage(source)],
    });
    const dropped = greedyBlockGeometry(source, {
        uv: 'unused',
        strips: 'drop',
        neighbors: [coverage(source)],
    });
    assert.equal(zeroAreaTriangles(kept), zeroAreaTriangles(source));
    assert.equal(zeroAreaTriangles(dropped), 0);
    assert.equal(
        dropped.index?.count,
        (kept.index?.count ?? 0) - zeroAreaTriangles(source) * 3,
    );
});

test('a wall standing on a merged floor keeps the skirt at its foot', async () => {
    // Each ramp's back wall stands on the bottom merged under the next
    // ramp, and snow lifts the wall off it. The skirt along the wall's foot
    // closes that gap, though its edge runs through the merged bottom.
    const ramp = bridgeWeatherCreases(await modelGeometry('BlockSandAngle'));
    const cells = Array.from({ length: 3 }, (_, x): Cell => [x, 0, 0]);
    const tiles = createMergedChunkGeometry({
        geometry: createWeatherSurfaceGeometry(ramp),
        instances: cells.map((position) => ({ position, rotation: 0 })),
        localTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
        scale: undefined,
    });
    const edges = skirtEdges(
        greedyBlockGeometry(tiles, {
            uv: 'unused',
            strips: 'lift',
            neighbors: [coverage(tiles)],
        }),
    );
    for (const x of [0.5, 1.5])
        assert.ok(skirted(edges, [x, -0.2, -0.5], [x, -0.2, 0.5]), `${x}`);
});
