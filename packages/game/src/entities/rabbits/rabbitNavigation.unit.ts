import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnimalMovementSurface } from '../animals/animalMovementTerrain';
import {
    findRabbitFleePath,
    findRabbitPath,
    findRabbitPathToCandidate,
} from './rabbitNavigation';

function groundGrid({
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
    const surfaces: AnimalMovementSurface[] = [];
    for (let x = minX; x <= maxX; x += 1) {
        for (let z = minZ; z <= maxZ; z += 1) {
            surfaces.push({ kind: 'ground', x, y: 0.02, z });
        }
    }
    return surfaces;
}

test('rabbit routes its hops around blockers', () => {
    const path = findRabbitPath({
        blockedCells: [
            { x: -1, z: 0 },
            { x: 0, z: 0 },
            { x: 1, z: 0 },
        ],
        from: { x: -2, y: 0.02, z: 0 },
        groundSurfaces: groundGrid({
            minX: -2,
            maxX: 2,
            minZ: -1,
            maxZ: 1,
        }),
        to: { x: 2, y: 0.02, z: 0 },
    });

    assert.equal(path.status, 'path');
    assert.ok(path.points.some((point) => Math.abs(point.z) === 1));
});

test('rabbit never crosses or settles in missing terrain', () => {
    const from = { x: -2, y: 0.02, z: 0 };
    const to = { x: 2, y: 0.02, z: 0 };
    const path = findRabbitPath({
        blockedCells: [],
        from,
        groundSurfaces: [
            { kind: 'ground', ...from },
            { kind: 'ground', ...to },
        ],
        to,
    });

    assert.equal(path.status, 'unreachable');
    assert.deepEqual(path.points, [from]);
});

test('rabbit never settles on a blocking entity', () => {
    const path = findRabbitPath({
        blockedCells: [{ x: 1, z: 0 }],
        from: { x: 0, y: 0.02, z: 0 },
        groundSurfaces: groundGrid({
            minX: 0,
            maxX: 1,
            minZ: 0,
            maxZ: 0,
        }),
        to: { x: 1, y: 0.02, z: 0 },
    });

    assert.equal(path.status, 'unreachable');
});

test('flee path increases avatar distance while respecting an obstacle wall', () => {
    const surfaces = groundGrid({ minX: -2, maxX: 3, minZ: -2, maxZ: 2 });
    const path = findRabbitFleePath({
        avatar: { x: -1, z: 0 },
        blockedCells: [
            { x: 1, z: -1 },
            { x: 1, z: 0 },
            { x: 1, z: 1 },
        ],
        candidates: [
            { x: 3, y: 0.02, z: 0 },
            { x: 0, y: 0.02, z: 2 },
        ],
        from: { x: 0, y: 0.02, z: 0 },
        groundSurfaces: surfaces,
        home: { x: 0, z: 0 },
        homeRange: 5.5,
    });

    assert.ok(path);
    assert.notEqual(path.status, 'unreachable');
    assert.ok(path.points.some((point) => Math.abs(point.z) >= 2));
});

test('ordered rabbit candidates skip a pinched corner and can leave an occupied start', () => {
    const from = { x: 0, y: 0.02, z: 0 };
    const left = { ...from, x: -1 };
    const right = { ...from, x: 1 };
    const diagonal = { ...from, x: 2, z: 1 };
    const groundSurfaces = [from, left, right, diagonal].map(
        (point): AnimalMovementSurface => ({ ...point, kind: 'ground' }),
    );
    const inputs = {
        candidates: [{ ...from, x: 6 }, diagonal, right, left],
        from,
        groundSurfaces,
    };

    const path = findRabbitPathToCandidate({ ...inputs, blockedCells: [from] });
    assert.deepEqual(path?.points.at(-1), right);

    const afterEdit = findRabbitPathToCandidate({
        ...inputs,
        blockedCells: [from, right],
    });
    assert.deepEqual(afterEdit?.points.at(-1), left);
});

test('rabbit hops over a half step and detours around a cliff', () => {
    const from = { x: 0, y: 0.02, z: 0 };
    const to = { ...from, x: 2 };
    const groundSurfaces = groundGrid({
        minX: 0,
        maxX: 2,
        minZ: 0,
        maxZ: 1,
    });
    const route = (height: number) =>
        findRabbitPath({
            blockedCells: [],
            from,
            groundSurfaces: groundSurfaces.map((surface) =>
                surface.x === 1 && surface.z === 0
                    ? { ...surface, y: height }
                    : surface,
            ),
            to,
        });

    assert.equal(route(0.22).status, 'direct');
    const detour = route(1.02);
    assert.equal(detour.status, 'path');
    assert.ok(detour.points.some((point) => point.z === 1));
});
