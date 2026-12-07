import {
    type AnimalMovementSurface,
    canAnimalTraverseGroundSegment,
    createAnimalMovementSurfaceQuery,
} from '../animals/animalMovementTerrain';

export type CatPathCell = {
    x: number;
    z: number;
};

export type CatPathPoint = CatPathCell & {
    y: number;
};

export type CatPathSurface = CatPathPoint;

export type CatPathStatus = 'direct' | 'path' | 'unreachable';

export type CatPathResult = {
    blockedCellCount: number;
    distance: number;
    points: CatPathPoint[];
    startCell: CatPathCell;
    status: CatPathStatus;
    targetCell: CatPathCell;
    visitedCellCount: number;
};

export type CatPathEdgeTraversal = (
    from: CatPathCell,
    to: CatPathCell,
) => boolean;

type SearchNode = {
    cell: CatPathCell;
    costFromStart: number;
    estimatedTotalCost: number;
    previousKey: string | null;
};

type SearchBounds = {
    maxX: number;
    maxZ: number;
    minX: number;
    minZ: number;
};

const diagonalCost = Math.SQRT2;
const directPathSampleStep = 0.18;
const searchBoundsPadding = 2;
const cardinalDirections = [
    { x: 1, z: 0, cost: 1 },
    { x: -1, z: 0, cost: 1 },
    { x: 0, z: 1, cost: 1 },
    { x: 0, z: -1, cost: 1 },
];
const diagonalDirections = [
    { x: 1, z: 1, cost: diagonalCost },
    { x: 1, z: -1, cost: diagonalCost },
    { x: -1, z: 1, cost: diagonalCost },
    { x: -1, z: -1, cost: diagonalCost },
];
const searchDirections = [...cardinalDirections, ...diagonalDirections];

function cellKey(cell: CatPathCell) {
    return `${cell.x}:${cell.z}`;
}

function roundCell(point: Pick<CatPathPoint, 'x' | 'z'>): CatPathCell {
    return {
        x: Math.round(point.x),
        z: Math.round(point.z),
    };
}

function createSearchBounds(
    blockedCells: CatPathCell[],
    startCell: CatPathCell,
    targetCell: CatPathCell,
    traversableCells: CatPathCell[] | undefined,
): SearchBounds {
    const cells = [
        startCell,
        targetCell,
        ...blockedCells,
        ...(traversableCells ?? []),
    ];
    const xs = cells.map((cell) => cell.x);
    const zs = cells.map((cell) => cell.z);

    return {
        maxX: Math.max(...xs) + searchBoundsPadding,
        maxZ: Math.max(...zs) + searchBoundsPadding,
        minX: Math.min(...xs) - searchBoundsPadding,
        minZ: Math.min(...zs) - searchBoundsPadding,
    };
}

function isCellInsideBounds(cell: CatPathCell, bounds: SearchBounds) {
    return (
        cell.x >= bounds.minX &&
        cell.x <= bounds.maxX &&
        cell.z >= bounds.minZ &&
        cell.z <= bounds.maxZ
    );
}

function horizontalDistance(
    left: Pick<CatPathPoint, 'x' | 'z'>,
    right: Pick<CatPathPoint, 'x' | 'z'>,
) {
    return Math.hypot(left.x - right.x, left.z - right.z);
}

function pointDistance(left: CatPathPoint, right: CatPathPoint) {
    return horizontalDistance(left, right);
}

function pathDistance(points: CatPathPoint[]) {
    let distance = 0;
    for (let index = 1; index < points.length; index += 1) {
        const previous = points[index - 1];
        const current = points[index];
        if (!previous || !current) {
            continue;
        }
        distance += pointDistance(previous, current);
    }
    return distance;
}

function createSurfaceMap(
    surfaces: CatPathSurface[],
    from: CatPathPoint,
    to: CatPathPoint,
) {
    const surfaceByKey = new Map<string, CatPathSurface>();

    for (const surface of surfaces) {
        surfaceByKey.set(cellKey(roundCell(surface)), surface);
    }

    const startCell = roundCell(from);
    const targetCell = roundCell(to);
    if (!surfaceByKey.has(cellKey(startCell))) {
        surfaceByKey.set(cellKey(startCell), {
            x: startCell.x,
            y: from.y,
            z: startCell.z,
        });
    }
    if (!surfaceByKey.has(cellKey(targetCell))) {
        surfaceByKey.set(cellKey(targetCell), {
            x: targetCell.x,
            y: to.y,
            z: targetCell.z,
        });
    }

    return surfaceByKey;
}

function isSameCell(left: CatPathCell, right: CatPathCell) {
    return left.x === right.x && left.z === right.z;
}

type WalkableGrid = {
    allowedBlockedKeys: Set<string>;
    blockedKeys: Set<string>;
    bounds: SearchBounds;
    traversableKeys: Set<string> | null;
};

function canWalkCell(
    grid: WalkableGrid,
    cell: CatPathCell,
    allowBlockedEndpoint = true,
) {
    const key = cellKey(cell);
    return (
        isCellInsideBounds(cell, grid.bounds) &&
        (grid.traversableKeys === null || grid.traversableKeys.has(key)) &&
        (!grid.blockedKeys.has(key) ||
            (allowBlockedEndpoint && grid.allowedBlockedKeys.has(key)))
    );
}

function canWalkBetweenCells(
    grid: WalkableGrid,
    from: CatPathCell,
    to: CatPathCell,
    canTraverseEdge?: CatPathEdgeTraversal,
) {
    return (
        canWalkCell(grid, to) &&
        (from.x === to.x ||
            from.z === to.z ||
            (canWalkCell(grid, { x: to.x, z: from.z }, false) &&
                canWalkCell(grid, { x: from.x, z: to.z }, false))) &&
        (!canTraverseEdge || canTraverseEdge(from, to))
    );
}

function canWalkSegment(
    grid: WalkableGrid,
    from: CatPathCell,
    to: CatPathCell,
    canTraverseEdge?: CatPathEdgeTraversal,
) {
    const distance = horizontalDistance(from, to);
    const steps = Math.max(1, Math.ceil(distance / directPathSampleStep));
    let previousCell = roundCell(from);

    for (let step = 1; step <= steps; step += 1) {
        const progress = step / steps;
        const cell = roundCell({
            x: from.x + (to.x - from.x) * progress,
            z: from.z + (to.z - from.z) * progress,
        });

        if (
            !isSameCell(cell, previousCell) &&
            !canWalkBetweenCells(grid, previousCell, cell, canTraverseEdge)
        ) {
            return false;
        }
        previousCell = cell;
    }

    return true;
}

function heuristic(left: CatPathCell, right: CatPathCell) {
    const dx = Math.abs(left.x - right.x);
    const dz = Math.abs(left.z - right.z);
    const diagonal = Math.min(dx, dz);
    const straight = Math.max(dx, dz) - diagonal;
    return diagonal * diagonalCost + straight;
}

function findLowestCostOpenNode(
    openKeys: Set<string>,
    nodesByKey: Map<string, SearchNode>,
) {
    let selectedNode: SearchNode | null = null;
    let selectedKey: string | null = null;

    for (const key of openKeys) {
        const node = nodesByKey.get(key);
        if (!node) {
            continue;
        }

        if (
            !selectedNode ||
            node.estimatedTotalCost < selectedNode.estimatedTotalCost ||
            (node.estimatedTotalCost === selectedNode.estimatedTotalCost &&
                node.costFromStart < selectedNode.costFromStart)
        ) {
            selectedNode = node;
            selectedKey = key;
        }
    }

    return selectedNode && selectedKey
        ? { key: selectedKey, node: selectedNode }
        : null;
}

function reconstructPath(
    targetKey: string,
    nodesByKey: Map<string, SearchNode>,
) {
    const cells: CatPathCell[] = [];
    let currentKey: string | null = targetKey;

    while (currentKey) {
        const node = nodesByKey.get(currentKey);
        if (!node) {
            break;
        }

        cells.push(node.cell);
        currentKey = node.previousKey;
    }

    return cells.reverse();
}

function findCellPath({
    canTraverseEdge,
    grid,
    startCell,
    targetCell,
}: {
    canTraverseEdge?: CatPathEdgeTraversal;
    grid: WalkableGrid;
    startCell: CatPathCell;
    targetCell: CatPathCell;
}) {
    const startKey = cellKey(startCell);
    const targetKey = cellKey(targetCell);
    const openKeys = new Set([startKey]);
    const closedKeys = new Set<string>();
    const nodesByKey = new Map<string, SearchNode>([
        [
            startKey,
            {
                cell: startCell,
                costFromStart: 0,
                estimatedTotalCost: heuristic(startCell, targetCell),
                previousKey: null,
            },
        ],
    ]);

    while (openKeys.size > 0) {
        const current = findLowestCostOpenNode(openKeys, nodesByKey);
        if (!current) {
            break;
        }

        if (current.key === targetKey) {
            return {
                cells: reconstructPath(current.key, nodesByKey),
                visitedCellCount: closedKeys.size + 1,
            };
        }

        openKeys.delete(current.key);
        closedKeys.add(current.key);

        for (const direction of searchDirections) {
            const neighborCell = {
                x: current.node.cell.x + direction.x,
                z: current.node.cell.z + direction.z,
            };
            const neighborKey = cellKey(neighborCell);

            if (closedKeys.has(neighborKey)) {
                continue;
            }

            if (
                !canWalkBetweenCells(
                    grid,
                    current.node.cell,
                    neighborCell,
                    canTraverseEdge,
                )
            ) {
                continue;
            }

            const candidateCost = current.node.costFromStart + direction.cost;
            const existingNode = nodesByKey.get(neighborKey);
            if (existingNode && candidateCost >= existingNode.costFromStart) {
                continue;
            }

            nodesByKey.set(neighborKey, {
                cell: neighborCell,
                costFromStart: candidateCost,
                estimatedTotalCost:
                    candidateCost + heuristic(neighborCell, targetCell),
                previousKey: current.key,
            });
            openKeys.add(neighborKey);
        }
    }

    return {
        cells: null,
        visitedCellCount: closedKeys.size,
    };
}

function simplifyCellPath(cells: CatPathCell[]) {
    if (cells.length <= 2) {
        return cells;
    }

    const simplified: CatPathCell[] = [];
    let previousDirection: CatPathCell | null = null;

    for (let index = 0; index < cells.length; index += 1) {
        const previous = cells[index - 1];
        const current = cells[index];
        const next = cells[index + 1];
        if (!current) {
            continue;
        }

        if (!previous || !next) {
            simplified.push(current);
            continue;
        }

        const direction = {
            x: Math.sign(current.x - previous.x),
            z: Math.sign(current.z - previous.z),
        };
        const nextDirection = {
            x: Math.sign(next.x - current.x),
            z: Math.sign(next.z - current.z),
        };
        if (
            !previousDirection ||
            direction.x !== previousDirection.x ||
            direction.z !== previousDirection.z ||
            direction.x !== nextDirection.x ||
            direction.z !== nextDirection.z
        ) {
            simplified.push(current);
        }
        previousDirection = direction;
    }

    return simplified;
}

function pointForCell(
    cell: CatPathCell,
    surfaceByKey: Map<string, CatPathSurface>,
) {
    const surface = surfaceByKey.get(cellKey(cell));
    return {
        x: cell.x,
        y: surface?.y ?? 0,
        z: cell.z,
    };
}

function cellsToPoints({
    cells,
    from,
    surfaceByKey,
    to,
}: {
    cells: CatPathCell[];
    from: CatPathPoint;
    surfaceByKey: Map<string, CatPathSurface>;
    to: CatPathPoint;
}) {
    const points: CatPathPoint[] = [from];

    for (let index = 1; index < cells.length - 1; index += 1) {
        const cell = cells[index];
        if (cell) {
            points.push(pointForCell(cell, surfaceByKey));
        }
    }

    points.push(to);
    return points;
}

function isAnimalGroundSurface(
    surface: CatPathSurface,
): surface is AnimalMovementSurface {
    return 'kind' in surface && surface.kind === 'ground';
}

type CatPathInput = {
    /** Homes and perch approaches can explicitly permit an occupied endpoint. */
    allowBlockedTarget?: boolean;
    blockedCells: CatPathCell[];
    canTraverseEdge?: CatPathEdgeTraversal;
    from: CatPathPoint;
    /** Maximum height discontinuity for ground-only movement. */
    maxGroundStepHeight?: number;
    surfaces: CatPathSurface[];
    to: CatPathPoint;
    /** Omit to permit the Garden base plane between explicit surfaces. */
    traversableCells?: CatPathCell[];
};

export function findCatPath(
    {
        allowBlockedTarget = true,
        blockedCells,
        canTraverseEdge,
        from,
        maxGroundStepHeight,
        surfaces,
        to,
        traversableCells,
    }: CatPathInput,
    querySurface?: ReturnType<typeof createAnimalMovementSurfaceQuery>,
): CatPathResult {
    const startCell = roundCell(from);
    const targetCell = roundCell(to);
    const startKey = cellKey(startCell);
    const targetKey = cellKey(targetCell);
    const blockedKeys = new Set(blockedCells.map(cellKey));
    const grid: WalkableGrid = {
        allowedBlockedKeys: new Set(
            allowBlockedTarget ? [startKey, targetKey] : [startKey],
        ),
        blockedKeys,
        bounds: createSearchBounds(
            blockedCells,
            startCell,
            targetCell,
            traversableCells,
        ),
        traversableKeys: traversableCells
            ? new Set(traversableCells.map(cellKey))
            : null,
    };
    const blockedCellCount = blockedKeys.size;
    const failure = (visitedCellCount: number): CatPathResult => ({
        blockedCellCount,
        distance: 0,
        points: [from],
        startCell,
        status: 'unreachable',
        targetCell,
        visitedCellCount,
    });

    if (
        !canWalkCell(grid, startCell) ||
        !canWalkCell(grid, targetCell, allowBlockedTarget)
    ) {
        return failure(0);
    }

    const queryGround =
        maxGroundStepHeight === undefined
            ? undefined
            : (querySurface ??
              createAnimalMovementSurfaceQuery(
                  surfaces.filter(isAnimalGroundSurface),
              ));
    const hasGroundSupport = (left: CatPathCell, right: CatPathCell) =>
        !queryGround ||
        canAnimalTraverseGroundSegment({
            from: left,
            maxStepHeight: maxGroundStepHeight,
            querySurface: queryGround,
            to: right,
        });

    function segmentIsWalkable(left: CatPathCell, right: CatPathCell) {
        return (
            canWalkSegment(grid, left, right, canTraverseEdge) &&
            hasGroundSupport(left, right)
        );
    }

    if (segmentIsWalkable(from, to)) {
        const points = [from, to];
        return {
            blockedCellCount,
            distance: pathDistance(points),
            points,
            startCell,
            status: 'direct',
            targetCell,
            visitedCellCount: 0,
        };
    }

    function canTraverseSearchEdge(left: CatPathCell, right: CatPathCell) {
        return (
            (!canTraverseEdge || canTraverseEdge(left, right)) &&
            hasGroundSupport(
                isSameCell(left, startCell) ? from : left,
                isSameCell(right, targetCell) ? to : right,
            )
        );
    }
    const cellPath = findCellPath({
        canTraverseEdge:
            canTraverseEdge || queryGround ? canTraverseSearchEdge : undefined,
        grid,
        startCell,
        targetCell,
    });
    if (!cellPath.cells) {
        return failure(cellPath.visitedCellCount);
    }

    const surfaceByKey = createSurfaceMap(surfaces, from, to);
    let points = cellsToPoints({
        cells: simplifyCellPath(cellPath.cells),
        from,
        surfaceByKey,
        to,
    });

    // A turn is planned between cell centers. Check the actual fractional
    // endpoints and each segment retained by the simplifier before following it.
    function pointsAreWalkable(candidate: CatPathPoint[]) {
        return candidate.every((point, index) => {
            const previous = candidate[index - 1];
            return !previous || segmentIsWalkable(previous, point);
        });
    }
    if (!pointsAreWalkable(points)) {
        points = [
            from,
            ...cellPath.cells.map((cell) => pointForCell(cell, surfaceByKey)),
            to,
        ];
        if (!pointsAreWalkable(points)) {
            return failure(cellPath.visitedCellCount);
        }
    }

    return {
        blockedCellCount,
        distance: pathDistance(points),
        points,
        startCell,
        status: 'path',
        targetCell,
        visitedCellCount: cellPath.visitedCellCount,
    };
}
