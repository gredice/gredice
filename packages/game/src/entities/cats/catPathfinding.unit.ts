import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnimalMovementSurface } from '../animals/animalMovementTerrain';
import type { CatPathCell, CatPathSurface } from './catPathfinding';
import { findCatPath } from './catPathfinding';

function createSurfaces({
    maxX,
    maxZ,
    minX,
    minZ,
}: {
    maxX: number;
    maxZ: number;
    minX: number;
    minZ: number;
}) {
    const surfaces: CatPathSurface[] = [];

    for (let x = minX; x <= maxX; x += 1) {
        for (let z = minZ; z <= maxZ; z += 1) {
            surfaces.push({ x, y: 0.42, z });
        }
    }

    return surfaces;
}

test('keeps direct cat movement when no cells block the segment', () => {
    const path = findCatPath({
        blockedCells: [],
        from: { x: -2, y: 0.42, z: 0 },
        surfaces: createSurfaces({ minX: -2, maxX: 2, minZ: -1, maxZ: 1 }),
        to: { x: 2, y: 0.42, z: 0 },
    });

    assert.equal(path.status, 'direct');
    assert.equal(path.points.length, 2);
    assert.equal(path.visitedCellCount, 0);
});

test('routes cats through an early passage instead of through blocking entities', () => {
    const blockedCells: CatPathCell[] = [
        { x: -1, z: 0 },
        { x: 0, z: 0 },
        { x: 1, z: 0 },
    ];
    const path = findCatPath({
        blockedCells,
        from: { x: -2, y: 0.42, z: 0 },
        surfaces: createSurfaces({ minX: -2, maxX: 2, minZ: -1, maxZ: 1 }),
        to: { x: 2, y: 0.42, z: 0 },
    });

    assert.equal(path.status, 'path');
    assert.ok(path.visitedCellCount > 0);
    assert.ok(path.points.length > 2);
    assert.equal(
        path.points.some(
            (point) =>
                blockedCells.some(
                    (cell) =>
                        Math.round(point.x) === cell.x &&
                        Math.round(point.z) === cell.z,
                ) &&
                point.x !== -2 &&
                point.x !== 2,
        ),
        false,
    );
});

test('allows the cat to start or finish on an occupied target cell', () => {
    const path = findCatPath({
        blockedCells: [
            { x: -2, z: 0 },
            { x: 2, z: 0 },
            { x: 0, z: 0 },
        ],
        from: { x: -2, y: 0.42, z: 0 },
        surfaces: createSurfaces({ minX: -2, maxX: 2, minZ: -1, maxZ: 1 }),
        to: { x: 2, y: 0.42, z: 0 },
    });

    assert.equal(path.status, 'path');
    assert.deepEqual(path.startCell, { x: -2, z: 0 });
    assert.deepEqual(path.targetCell, { x: 2, z: 0 });
});

test('routes through implicit open terrain when listed surfaces are sparse', () => {
    const path = findCatPath({
        blockedCells: [
            { x: -1, z: -1 },
            { x: -1, z: 0 },
            { x: -1, z: 1 },
            { x: 0, z: -1 },
            { x: 0, z: 0 },
            { x: 0, z: 1 },
            { x: 1, z: -1 },
            { x: 1, z: 0 },
            { x: 1, z: 1 },
        ],
        from: { x: -2, y: 0.42, z: 0 },
        surfaces: [
            { x: -2, y: 0.42, z: 0 },
            { x: 2, y: 0.42, z: 0 },
        ],
        to: { x: 2, y: 0.42, z: 0 },
    });

    assert.equal(path.status, 'path');
    assert.ok(path.points.length > 2);
    assert.ok(path.points.some((point) => Math.abs(point.z) >= 2));
});

test('reports an unreachable target without crossing its blocked enclosure', () => {
    const from = { x: -3, y: 0.42, z: 0 };
    const path = findCatPath({
        blockedCells: [
            { x: -1, z: -1 },
            { x: -1, z: 0 },
            { x: -1, z: 1 },
            { x: 0, z: -1 },
            { x: 0, z: 1 },
            { x: 1, z: -1 },
            { x: 1, z: 0 },
            { x: 1, z: 1 },
        ],
        from,
        surfaces: [from, { x: 0, y: 0.42, z: 0 }],
        to: { x: 0, y: 0.42, z: 0 },
    });

    assert.equal(path.status, 'unreachable');
    assert.deepEqual(path.points, [from]);
    assert.equal(path.distance, 0);
});

test('strict traversal never routes through dry or missing habitat cells', () => {
    const wetlandCells = [
        { x: -2, z: 0 },
        { x: -1, z: 0 },
        { x: 1, z: 0 },
        { x: 2, z: 0 },
    ];
    const path = findCatPath({
        blockedCells: [],
        from: { x: -2, y: 0.42, z: 0 },
        surfaces: wetlandCells.map((cell) => ({ ...cell, y: 0.42 })),
        to: { x: 2, y: 0.42, z: 0 },
        traversableCells: wetlandCells,
    });

    assert.equal(path.status, 'unreachable');
    assert.deepEqual(path.points, [{ x: -2, y: 0.42, z: 0 }]);
});

test('strict traversal uses only the connected eligible habitat detour', () => {
    const wetlandCells = [
        { x: -2, z: 0 },
        { x: -1, z: 0 },
        { x: -1, z: 1 },
        { x: 0, z: 1 },
        { x: 1, z: 1 },
        { x: 1, z: 0 },
        { x: 2, z: 0 },
    ];
    const path = findCatPath({
        blockedCells: [{ x: 0, z: 0 }],
        from: { x: -2, y: 0.42, z: 0 },
        surfaces: wetlandCells.map((cell) => ({ ...cell, y: 0.42 })),
        to: { x: 2, y: 0.42, z: 0 },
        traversableCells: wetlandCells,
    });

    assert.equal(path.status, 'path');
    assert.equal(
        path.points.every((point) =>
            wetlandCells.some(
                (cell) => cell.x === point.x && cell.z === point.z,
            ),
        ),
        true,
    );
});

test('strict direct traversal cannot cut diagonally across missing habitat corners', () => {
    const endpoints = [
        { x: 0, z: 0 },
        { x: 1, z: 1 },
    ];
    const path = findCatPath({
        blockedCells: [],
        from: { x: 0, y: 0.42, z: 0 },
        surfaces: endpoints.map((cell) => ({ ...cell, y: 0.42 })),
        to: { x: 1, y: 0.42, z: 1 },
        traversableCells: endpoints,
    });

    assert.equal(path.status, 'unreachable');
    assert.deepEqual(path.points, [{ x: 0, y: 0.42, z: 0 }]);
});

test('rejects unsupported strict endpoints, including a same-cell destination', () => {
    const from = { x: 0, y: 0, z: 0 };
    const supported = { x: 1, y: 0, z: 0 };
    const input = {
        blockedCells: [],
        from,
        surfaces: [supported],
        traversableCells: [supported],
    };
    assert.equal(
        findCatPath({ ...input, to: supported }).status,
        'unreachable',
    );
    assert.equal(
        findCatPath({ ...input, to: { ...from, x: 0.2 } }).status,
        'unreachable',
    );
    assert.equal(
        findCatPath({ ...input, from: supported, to: from }).status,
        'unreachable',
    );
});

test('can leave an occupied start while requiring an unblocked destination', () => {
    const from = { x: 0, y: 0, z: 0 };
    const to = { x: 1, y: 0, z: 0 };
    const surfaces = [from, to];
    const input = { allowBlockedTarget: false, from, to, surfaces };
    assert.equal(
        findCatPath({ ...input, blockedCells: [from] }).status,
        'direct',
    );
    assert.equal(
        findCatPath({ ...input, blockedCells: [to] }).status,
        'unreachable',
    );
    assert.equal(
        findCatPath({ ...input, blockedCells: [from], to: from }).status,
        'unreachable',
    );
});

test('routes ground-only movement around a cliff that is too high to step', () => {
    const surfaces: AnimalMovementSurface[] = [
        { kind: 'ground', x: 0, y: 0, z: 0 },
        { kind: 'ground', x: 1, y: 1.2, z: 0 },
        { kind: 'ground', x: 2, y: 0, z: 0 },
        { kind: 'ground', x: 0, y: 0, z: 1 },
        { kind: 'ground', x: 1, y: 0, z: 1 },
        { kind: 'ground', x: 2, y: 0, z: 1 },
    ];
    const [from, cliff, to] = surfaces;
    assert.ok(from && cliff && to);
    const input = {
        blockedCells: [],
        from,
        maxGroundStepHeight: 0.42,
        surfaces,
        traversableCells: surfaces,
    };
    assert.equal(findCatPath({ ...input, to: cliff }).status, 'unreachable');
    const detour = findCatPath({ ...input, to });
    assert.equal(detour.status, 'path');
    assert.ok(detour.points.some((point) => point.z === 1));
});
