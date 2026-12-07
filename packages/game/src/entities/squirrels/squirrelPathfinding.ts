import {
    type AnimalMovementSurface,
    createAnimalMovementSurfaceQuery,
} from '../animals/animalMovementTerrain';
import {
    type CatPathCell,
    type CatPathPoint,
    type CatPathResult,
    findCatPath,
} from '../cats/catPathfinding';

import { pathHorizontalDistance } from './squirrelMovement';

export type SquirrelPathCell = CatPathCell;
export type SquirrelPathPoint = CatPathPoint;
export type SquirrelPathResult = CatPathResult;

const pathValidationStep = 0.14;
const squirrelMaximumStepHeight = 0.26;
type SurfaceQuery = ReturnType<typeof createAnimalMovementSurfaceQuery>;

// Habitat builders publish new arrays on terrain changes. Keep the index and
// derived blockers only as long as their immutable inputs remain reachable.
const terrainBySurfaces = new WeakMap<
    readonly AnimalMovementSurface[],
    {
        blockers: WeakMap<
            readonly SquirrelPathCell[],
            { cells: SquirrelPathCell[]; keys: Set<string> }
        >;
        groundSurfaces: SquirrelPathPoint[];
        querySurface: SurfaceQuery;
    }
>();

function cellKey(cell: Pick<SquirrelPathCell, 'x' | 'z'>) {
    return `${Math.round(cell.x)}:${Math.round(cell.z)}`;
}

function createStrictBlockedCells({
    blockedCells,
    surfaces,
}: {
    blockedCells: readonly SquirrelPathCell[];
    surfaces: readonly AnimalMovementSurface[];
}) {
    const groundCells = new Set(
        surfaces
            .filter((surface) => surface.kind === 'ground')
            .map((surface) => cellKey(surface)),
    );
    const xs = surfaces.map((surface) => Math.round(surface.x));
    const zs = surfaces.map((surface) => Math.round(surface.z));
    if (xs.length === 0 || zs.length === 0) {
        return [...blockedCells];
    }

    const minX = Math.min(...xs) - 1;
    const maxX = Math.max(...xs) + 1;
    const minZ = Math.min(...zs) - 1;
    const maxZ = Math.max(...zs) + 1;
    const blockedByKey = new Map(
        blockedCells.map((cell) => [cellKey(cell), cell]),
    );

    for (let x = minX; x <= maxX; x += 1) {
        for (let z = minZ; z <= maxZ; z += 1) {
            const key = cellKey({ x, z });
            if (!groundCells.has(key)) {
                blockedByKey.set(key, { x, z });
            }
        }
    }

    return Array.from(blockedByKey.values());
}

function isPathGroundSafe({
    blockedKeys,
    points,
    querySurface,
}: {
    blockedKeys?: ReadonlySet<string>;
    points: SquirrelPathCell[];
    querySurface: SurfaceQuery;
}) {
    let previousSurfaceY: number | null = null;

    for (let index = 1; index < points.length; index += 1) {
        const from = points[index - 1];
        const to = points[index];
        if (!from || !to) {
            continue;
        }
        const distance = Math.hypot(to.x - from.x, to.z - from.z);
        const steps = Math.max(1, Math.ceil(distance / pathValidationStep));

        for (let step = 0; step <= steps; step += 1) {
            const progress = step / steps;
            const position = {
                x: from.x + (to.x - from.x) * progress,
                z: from.z + (to.z - from.z) * progress,
            };
            const surface = querySurface(position);
            if (
                surface?.kind !== 'ground' ||
                (step > 0 &&
                    step < steps &&
                    blockedKeys?.has(cellKey(position))) ||
                (previousSurfaceY !== null &&
                    Math.abs(surface.y - previousSurfaceY) >
                        squirrelMaximumStepHeight)
            ) {
                return false;
            }
            previousSurfaceY = surface.y;
        }
    }

    return true;
}

function getSquirrelTerrain(surfaces: readonly AnimalMovementSurface[]) {
    let terrain = terrainBySurfaces.get(surfaces);
    if (!terrain) {
        terrain = {
            blockers: new WeakMap(),
            groundSurfaces: surfaces
                .filter((surface) => surface.kind === 'ground')
                .map(({ x, y, z }) => ({ x, y, z })),
            querySurface: createAnimalMovementSurfaceQuery(surfaces),
        };
        terrainBySurfaces.set(surfaces, terrain);
    }
    return terrain;
}

export function getSquirrelSurfaceQuery(
    surfaces: readonly AnimalMovementSurface[],
) {
    return getSquirrelTerrain(surfaces).querySurface;
}

export function findSquirrelPath({
    blockedCells,
    from,
    surfaces,
    to,
}: {
    blockedCells: readonly SquirrelPathCell[];
    from: SquirrelPathPoint;
    surfaces: readonly AnimalMovementSurface[];
    to: SquirrelPathPoint;
}): SquirrelPathResult {
    const terrain = getSquirrelTerrain(surfaces);
    let blockers = terrain.blockers.get(blockedCells);
    if (!blockers) {
        const cells = createStrictBlockedCells({ blockedCells, surfaces });
        blockers = { cells, keys: new Set(cells.map(cellKey)) };
        terrain.blockers.set(blockedCells, blockers);
    }

    const { groundSurfaces, querySurface } = terrain;
    const path = findCatPath({
        blockedCells: blockers.cells,
        canTraverseEdge: (edgeFrom, edgeTo) =>
            isPathGroundSafe({ points: [edgeFrom, edgeTo], querySurface }),
        from,
        surfaces: groundSurfaces,
        to,
    });

    if (
        path.status === 'unreachable' ||
        isPathGroundSafe({
            blockedKeys: blockers.keys,
            points: path.points,
            querySurface,
        })
    ) {
        return path;
    }

    return {
        ...path,
        distance: 0,
        points: [from],
        status: 'unreachable',
    };
}

export function findSquirrelPathToCandidate({
    candidates,
    ...input
}: Omit<Parameters<typeof findSquirrelPath>[0], 'to'> & {
    candidates: SquirrelPathPoint[];
}) {
    for (const [index, to] of candidates.entries()) {
        const path = findSquirrelPath({ ...input, to });
        if (
            path.status !== 'unreachable' &&
            pathHorizontalDistance(path.points) > 0.02
        ) {
            return { index, path };
        }
    }
    return null;
}
