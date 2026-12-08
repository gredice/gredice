import type { Vector3 } from 'three';
import {
    type AnimalMovementCell,
    type AnimalMovementSurface,
    createAnimalMovementSurfaceQuery,
} from '../animals/animalMovementTerrain';
import {
    type CatPathCell,
    type CatPathResult,
    findCatPath,
} from '../cats/catPathfinding';

const rabbitMaximumStepHeight = 0.2;
const minimumFleeDistanceGain = 0.35;

export type RabbitNavigationPoint = {
    x: number;
    y: number;
    z: number;
};

type RabbitPathInput = {
    blockedCells: AnimalMovementCell[];
    from: RabbitNavigationPoint;
    groundSurfaces: AnimalMovementSurface[];
    to: RabbitNavigationPoint;
};

const cardinalDirections = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
];

function roundCell({ x, z }: CatPathCell): CatPathCell {
    return { x: Math.round(x), z: Math.round(z) };
}

function cellKey({ x, z }: CatPathCell) {
    return `${x}:${z}`;
}

function horizontalDistance(
    left: Pick<RabbitNavigationPoint, 'x' | 'z'>,
    right: Pick<RabbitNavigationPoint, 'x' | 'z'>,
) {
    return Math.hypot(left.x - right.x, left.z - right.z);
}

function createRabbitTerrain({
    blockedCells,
    groundSurfaces,
}: Pick<RabbitPathInput, 'blockedCells' | 'groundSurfaces'>) {
    const traversableCells = groundSurfaces
        .filter((surface) => surface.kind === 'ground')
        .map(roundCell);
    let querySurface:
        | ReturnType<typeof createAnimalMovementSurfaceQuery>
        | undefined;
    return {
        blockedCells,
        blockedTargetKeys: new Set(
            blockedCells.map((cell) => cellKey(roundCell(cell))),
        ),
        groundSurfaces,
        traversableCells,
        getSurface(position: CatPathCell) {
            querySurface ??= createAnimalMovementSurfaceQuery(groundSurfaces);
            return querySurface(position);
        },
    };
}

type RabbitTerrain = ReturnType<typeof createRabbitTerrain>;

function createRabbitReachability(
    from: RabbitNavigationPoint,
    terrain: RabbitTerrain,
) {
    const start = roundCell(from);
    const startKey = cellKey(start);
    const walkable = new Set(terrain.traversableCells.map(cellKey));
    // Both side cells must be traversable for a diagonal, so a four-way flood
    // fill has the same connectivity. A supported, occupied start may depart.
    const pending = walkable.has(startKey) ? [start] : [];
    const reached = new Set(pending.map(cellKey));
    for (const cell of terrain.blockedCells) walkable.delete(cellKey(cell));
    let cursor = 0;

    return (target: RabbitNavigationPoint) => {
        const targetKey = cellKey(roundCell(target));
        if (targetKey !== startKey && !walkable.has(targetKey)) return false;
        // Continue the same flood fill across candidates while their order and
        // the route solver's height and footprint checks remain authoritative.
        while (cursor < pending.length && !reached.has(targetKey)) {
            const current = pending[cursor++];
            if (!current) break;
            for (const direction of cardinalDirections) {
                const next = {
                    x: current.x + direction.x,
                    z: current.z + direction.z,
                };
                const key = cellKey(next);
                if (!walkable.has(key) || reached.has(key)) continue;
                reached.add(key);
                pending.push(next);
            }
        }
        return reached.has(targetKey);
    };
}

function unreachablePath(
    base: CatPathResult,
    from: RabbitNavigationPoint,
): CatPathResult {
    return {
        ...base,
        distance: 0,
        points: [from],
        status: 'unreachable',
    };
}

function findRabbitPathOnTerrain(
    from: RabbitNavigationPoint,
    to: RabbitNavigationPoint,
    terrain: RabbitTerrain,
) {
    const targetCell = cellKey(roundCell(to));
    const startCell = cellKey(roundCell(from));
    const path = findCatPath(
        {
            allowBlockedTarget: targetCell === startCell,
            blockedCells: terrain.blockedCells,
            from,
            maxGroundStepHeight: rabbitMaximumStepHeight,
            surfaces: terrain.groundSurfaces,
            to,
            traversableCells: terrain.traversableCells,
        },
        terrain.getSurface,
    );

    if (terrain.blockedTargetKeys.has(targetCell) && targetCell !== startCell) {
        return unreachablePath(path, from);
    }

    return path;
}

export function findRabbitPath(input: RabbitPathInput) {
    return findRabbitPathOnTerrain(
        input.from,
        input.to,
        createRabbitTerrain(input),
    );
}

export function findRabbitFleePath({
    avatar,
    blockedCells,
    candidates,
    from,
    groundSurfaces,
    home,
    homeRange,
}: {
    avatar: Pick<Vector3, 'x' | 'z'>;
    blockedCells: AnimalMovementCell[];
    candidates: RabbitNavigationPoint[];
    from: RabbitNavigationPoint;
    groundSurfaces: AnimalMovementSurface[];
    home: Pick<Vector3, 'x' | 'z'>;
    homeRange: number;
}) {
    const currentAvatarDistance = horizontalDistance(from, avatar);
    const rankedCandidates = candidates
        .filter(
            (candidate) =>
                horizontalDistance(candidate, home) <= homeRange &&
                horizontalDistance(candidate, avatar) >=
                    currentAvatarDistance + minimumFleeDistanceGain,
        )
        .sort(
            (left, right) =>
                horizontalDistance(right, avatar) -
                horizontalDistance(left, avatar),
        );

    return findRabbitPathToCandidate({
        blockedCells,
        candidates: rankedCandidates,
        from,
        groundSurfaces,
    });
}

export function findRabbitPathToCandidate({
    candidates,
    ...input
}: Omit<RabbitPathInput, 'to'> & {
    candidates: RabbitNavigationPoint[];
}) {
    const terrain = createRabbitTerrain(input);
    const canReach =
        candidates.length > 1
            ? createRabbitReachability(input.from, terrain)
            : undefined;
    for (const to of candidates) {
        if (canReach && !canReach(to)) continue;
        const path = findRabbitPathOnTerrain(input.from, to, terrain);
        if (path.status !== 'unreachable') return path;
    }
    return null;
}
