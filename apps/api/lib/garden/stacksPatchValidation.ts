import {
    canStackBlockOnBlock,
    getEffectiveGardenStackBlockHeight,
    getGardenBlockFootprintOffsets,
    getGardenStackHeightByBlockIds,
    isWaterOrSwampBlockName,
    requiresWaterOrSwampSupport,
    type GardenBlockDataLike as SharedGardenBlockDataLike,
} from '@gredice/js/gardenBlocks';

type StackPosition = {
    x: number;
    y: number;
    index?: number;
};

type GardenStack = {
    positionX: number;
    positionY: number;
    blocks: string[];
};

type BlockDataLike = SharedGardenBlockDataLike;

type OccupiedCell = {
    blockId: string;
    blockName: string;
    topHeight: number;
};

type ValidationResult =
    | { valid: true }
    | {
          valid: false;
          error: string;
      };

function findStackByPosition(stacks: GardenStack[], x: number, y: number) {
    return stacks.find(
        (candidate) => candidate.positionX === x && candidate.positionY === y,
    );
}

function cellKey(x: number, y: number) {
    return `${x}|${y}`;
}

type BlockGeometry = {
    blockDataByName: Map<string, BlockDataLike>;
    blockNameById: Map<string, string>;
    blockRotationById?: Map<string, number | null | undefined>;
};

function visitOccupiedCells(
    stack: GardenStack,
    { blockDataByName, blockNameById, blockRotationById }: BlockGeometry,
    ignoredBlockId: string | undefined,
    visit: (key: string, cell: OccupiedCell) => void,
) {
    let topHeight = 0;
    let supportBlockName: string | undefined;
    for (const blockId of stack.blocks) {
        const blockName = blockNameById.get(blockId);
        if (!blockName || blockId === ignoredBlockId) continue;

        const blockData = blockDataByName.get(blockName);
        topHeight += getEffectiveGardenStackBlockHeight({
            blockHeight: blockData?.attributes?.height ?? 0,
            blockName,
            supportBlockName,
        });
        supportBlockName = blockName;
        const cell = { blockId, blockName, topHeight };

        for (const offset of getGardenBlockFootprintOffsets(
            blockData,
            blockRotationById?.get(blockId) ?? 0,
        )) {
            visit(
                cellKey(stack.positionX + offset.x, stack.positionY + offset.y),
                cell,
            );
        }
    }
}

function createOccupiedCells(
    stacks: GardenStack[],
    geometry: BlockGeometry,
    ignoredBlockId: string,
) {
    const occupiedCells = new Map<string, OccupiedCell[]>();
    for (const stack of stacks) {
        visitOccupiedCells(stack, geometry, ignoredBlockId, (key, cell) => {
            const existing = occupiedCells.get(key);
            if (existing) existing.push(cell);
            else occupiedCells.set(key, [cell]);
        });
    }
    return occupiedCells;
}

function getTopOccupiedCell(
    occupiedCells: Map<string, OccupiedCell[]>,
    x: number,
    y: number,
) {
    const cells = occupiedCells.get(cellKey(x, y));
    if (!cells?.length) {
        return null;
    }

    // A collapsed water block is logically above its support at the same height.
    return cells.reduce((topCell, cell) =>
        cell.topHeight >= topCell.topHeight ? cell : topCell,
    );
}

export function validateStackPlacement(params: {
    blockIds: string[];
    blockNameById: Map<string, string>;
    blockDataByName: Map<string, BlockDataLike>;
}): ValidationResult {
    const { blockIds, blockNameById, blockDataByName } = params;
    const bottomBlockId = blockIds[0];
    const bottomBlockName = bottomBlockId
        ? blockNameById.get(bottomBlockId)
        : undefined;
    if (bottomBlockName && requiresWaterOrSwampSupport(bottomBlockName)) {
        return {
            valid: false,
            error: `Invalid stack placement: block ${bottomBlockId} requires water or swamp support`,
        };
    }

    for (let index = 1; index < blockIds.length; index++) {
        const belowBlockId = blockIds[index - 1];
        const aboveBlockId = blockIds[index];

        const belowBlockName = blockNameById.get(belowBlockId);
        if (!belowBlockName) {
            return {
                valid: false,
                error: `Invalid stack placement: unknown block ${belowBlockId} below ${aboveBlockId}`,
            };
        }

        const belowBlockData = blockDataByName.get(belowBlockName);
        const aboveBlockName = blockNameById.get(aboveBlockId);
        if (!aboveBlockName) {
            return {
                valid: false,
                error: `Invalid stack placement: unknown block ${aboveBlockId} above ${belowBlockId}`,
            };
        }

        const aboveBlockData = blockDataByName.get(aboveBlockName);
        if (
            !canStackBlockOnBlock({
                aboveBlockData,
                aboveBlockName,
                belowBlockData,
                belowBlockName,
            })
        ) {
            return {
                valid: false,
                error: `Invalid stack placement: block ${belowBlockId} cannot support block ${aboveBlockId}`,
            };
        }
    }

    return { valid: true };
}

export function validateSpanningBlockMove(params: {
    stacks: GardenStack[];
    fromPath: string;
    toPath: string;
    movedBlockId: string;
    blockNameById: Map<string, string>;
    blockDataByName: Map<string, BlockDataLike>;
    blockRotationById?: Map<string, number | null | undefined>;
    parsePath: (path: string) => StackPosition;
}): ValidationResult {
    const {
        stacks,
        fromPath,
        toPath,
        movedBlockId,
        blockNameById,
        blockDataByName,
        blockRotationById,
        parsePath,
    } = params;

    const movedBlockName = blockNameById.get(movedBlockId);
    if (!movedBlockName) {
        return { valid: true };
    }

    const movedBlockData = blockDataByName.get(movedBlockName);
    const footprintOffsets = getGardenBlockFootprintOffsets(
        movedBlockData,
        blockRotationById?.get(movedBlockId) ?? 0,
    );
    if (footprintOffsets.length <= 1) {
        return { valid: true };
    }

    const sourcePosition = parsePath(fromPath);
    if (sourcePosition.index === undefined) {
        return { valid: true };
    }

    const destinationPosition = parsePath(toPath);
    const occupiedCells = createOccupiedCells(
        stacks,
        { blockDataByName, blockNameById, blockRotationById },
        movedBlockId,
    );

    return validateFootprintSupports({
        blockDataByName,
        movedBlockName,
        movedBlockData,
        footprintOffsets,
        destinationPosition,
        getSupport: (x, y) => {
            const top = getTopOccupiedCell(occupiedCells, x, y);
            if (top) return { top, height: top.topHeight };
            const stack = findStackByPosition(stacks, x, y);
            const blocks =
                stack?.blocks.filter((id) => id !== movedBlockId) ?? [];
            return {
                top: null,
                height: getGardenStackHeightByBlockIds(
                    blocks,
                    blockNameById,
                    blockDataByName,
                ),
            };
        },
    });
}

function validateFootprintSupports({
    movedBlockName,
    movedBlockData,
    footprintOffsets,
    destinationPosition,
    blockDataByName,
    getSupport,
}: {
    movedBlockName: string;
    movedBlockData: BlockDataLike | undefined;
    footprintOffsets: ReturnType<typeof getGardenBlockFootprintOffsets>;
    destinationPosition: StackPosition;
    blockDataByName: Map<string, BlockDataLike>;
    getSupport: (
        x: number,
        y: number,
    ) => { top: OccupiedCell | null; height: number };
}): ValidationResult {
    let firstFootprintHeight: number | null = null;
    for (const offset of footprintOffsets) {
        const x = destinationPosition.x + offset.x;
        const y = destinationPosition.y + offset.y;
        const { top: topOccupiedCell, height: footprintHeight } = getSupport(
            x,
            y,
        );
        if (
            requiresWaterOrSwampSupport(movedBlockName) &&
            (!topOccupiedCell ||
                !isWaterOrSwampBlockName(topOccupiedCell.blockName))
        ) {
            return {
                valid: false,
                error: `Invalid block placement: ${movedBlockName} requires water or swamp under every footprint cell`,
            };
        }
        if (
            topOccupiedCell &&
            !canStackBlockOnBlock({
                aboveBlockData: movedBlockData,
                aboveBlockName: movedBlockName,
                belowBlockData: blockDataByName.get(topOccupiedCell.blockName),
                belowBlockName: topOccupiedCell.blockName,
            })
        ) {
            return {
                valid: false,
                error: `Invalid block placement: block ${topOccupiedCell.blockId} cannot support ${movedBlockName}`,
            };
        }

        if (firstFootprintHeight === null) {
            firstFootprintHeight = footprintHeight;
        } else if (Math.abs(firstFootprintHeight - footprintHeight) > 0.0001) {
            return {
                valid: false,
                error: 'Invalid block placement: all spanned cells must be on the same level',
            };
        }
    }

    return { valid: true };
}

type IndexedSupport = OccupiedCell & { order: number };

/**
 * Index by supporting stack so a move can replace the source contribution
 * without changing the order used to break equal-height ties.
 */
export function createSequentialSpanningBlockIndex(
    stacks: Iterable<GardenStack>,
    geometry: BlockGeometry,
) {
    for (const block of geometry.blockDataByName.values()) {
        const height = block.attributes?.height;
        if (
            height !== undefined &&
            height !== null &&
            !Number.isFinite(height)
        ) {
            return null;
        }
    }

    const orderByStack = new Map<GardenStack, number>();
    const cellsByStack = new Map<GardenStack, Set<string>>();
    const supports = new Map<string, Map<GardenStack, IndexedSupport>>();
    const placed = new Set<string>();

    function update(stack: GardenStack) {
        for (const key of cellsByStack.get(stack) ?? []) {
            const contributors = supports.get(key);
            contributors?.delete(stack);
            if (contributors?.size === 0) supports.delete(key);
        }
        let order = orderByStack.get(stack);
        if (order === undefined) {
            order = orderByStack.size;
            orderByStack.set(stack, order);
        }
        const stackOrder = order;
        const keys = new Set<string>();
        visitOccupiedCells(stack, geometry, undefined, (key, cell) => {
            keys.add(key);
            let contributors = supports.get(key);
            if (!contributors) {
                contributors = new Map();
                supports.set(key, contributors);
            }
            const previous = contributors.get(stack);
            if (!previous || cell.topHeight >= previous.topHeight) {
                contributors.set(stack, { ...cell, order: stackOrder });
            }
        });
        cellsByStack.set(stack, keys);
    }

    for (const stack of stacks) {
        for (const blockId of stack.blocks) {
            if (placed.has(blockId)) return null;
            placed.add(blockId);
        }
        update(stack);
    }

    function validate(
        movedBlockId: string,
        source: GardenStack,
        destination: StackPosition,
    ): ValidationResult {
        const movedBlockName = geometry.blockNameById.get(movedBlockId);
        if (!movedBlockName) return { valid: true };
        const movedBlockData = geometry.blockDataByName.get(movedBlockName);
        const footprintOffsets = getGardenBlockFootprintOffsets(
            movedBlockData,
            geometry.blockRotationById?.get(movedBlockId) ?? 0,
        );
        if (footprintOffsets.length <= 1) return { valid: true };
        const sourceOrder = orderByStack.get(source) ?? 0;
        const replacements = new Map<string, IndexedSupport>();
        visitOccupiedCells(source, geometry, movedBlockId, (key, cell) => {
            const previous = replacements.get(key);
            if (!previous || cell.topHeight >= previous.topHeight) {
                replacements.set(key, { ...cell, order: sourceOrder });
            }
        });

        return validateFootprintSupports({
            blockDataByName: geometry.blockDataByName,
            movedBlockName,
            movedBlockData,
            footprintOffsets,
            destinationPosition: destination,
            getSupport: (x, y) => {
                const key = cellKey(x, y);
                let top = replacements.get(key) ?? null;
                for (const [stack, candidate] of supports.get(key) ?? []) {
                    if (
                        stack !== source &&
                        (!top ||
                            candidate.topHeight > top.topHeight ||
                            (candidate.topHeight === top.topHeight &&
                                candidate.order > top.order))
                    ) {
                        top = candidate;
                    }
                }
                // A recognized support block always occupies its own anchor.
                return { top, height: top?.topHeight ?? 0 };
            },
        });
    }

    return { update, validate };
}
