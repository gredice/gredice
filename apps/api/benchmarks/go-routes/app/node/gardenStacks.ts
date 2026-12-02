import {
    canStackBlockOnBlock,
    type GardenBlockDataLike,
    type GardenBlockGridPosition,
    type GardenBlockStack,
    getEffectiveGardenStackBlockHeight,
    getGardenBlockFootprintOffsets,
    isWaterOrSwampBlockName,
    requiresWaterOrSwampSupport,
} from '@gredice/js/gardenBlocks';
import { validateSpanningBlockMove } from '../../../../lib/garden/stacksPatchValidation';
import fixture from '../../internal/workloads/garden-stacks.json';

type Move = (typeof fixture.moves)[number];
type OccupiedCell = {
    id: string;
    name: string;
    height: number;
    stackIndex: number;
};

function key(position: GardenBlockGridPosition) {
    return `${position.x}|${position.y}`;
}

export function createGardenStacksBenchmark() {
    const stacksByKey = new Map<string, GardenBlockStack>();
    const blockNameById = new Map<string, string>();
    const blockRotationById = new Map<string, number>();
    const blockDataByName = new Map<string, GardenBlockDataLike>(
        Object.entries(fixture.blockData),
    );
    for (let x = 0; x < fixture.gridSize; x++) {
        for (let y = 0; y < fixture.gridSize; y++) {
            const id = `floor-${x}-${y}`;
            stacksByKey.set(key({ x, y }), {
                positionX: x,
                positionY: y,
                blocks: [id],
            });
            blockNameById.set(id, 'Block_Grass');
        }
    }
    for (const { x, y, blocks } of fixture.stacks) {
        stacksByKey.set(key({ x, y }), {
            positionX: x,
            positionY: y,
            blocks: blocks.map((block) => block.id),
        });
        for (const block of blocks) {
            blockNameById.set(block.id, block.name);
            if (block.rotation !== undefined) {
                blockRotationById.set(block.id, block.rotation);
            }
        }
    }
    const stacks = [...stacksByKey.values()];
    const cases = fixture.moves.map((move) => ({
        ...move,
        source: {
            ...move.from,
            index: stacksByKey
                .get(key(move.from))
                ?.blocks.indexOf(move.blockId),
        },
    }));
    const moves = Array.from({ length: fixture.repeats }, () => cases).flat();

    const attributes = { blockNameById, blockRotationById, blockDataByName };

    function current() {
        return moves.map((move) => ({
            name: move.name,
            ...validateSpanningBlockMove({
                ...attributes,
                stacks,
                movedBlockId: move.blockId,
                fromPath: 'from',
                toPath: 'to',
                parsePath: (path) => (path === 'from' ? move.source : move.to),
            }),
        }));
    }

    function addStackCells(
        cells: Map<string, OccupiedCell[]>,
        stack: GardenBlockStack,
        stackIndex: number,
        ignore?: string,
    ) {
        let height = 0;
        let supportBlockName: string | undefined;
        for (const id of stack.blocks) {
            const name = blockNameById.get(id);
            if (!name || id === ignore) continue;
            const data = blockDataByName.get(name);
            height += getEffectiveGardenStackBlockHeight({
                blockHeight: data?.attributes?.height ?? 0,
                blockName: name,
                supportBlockName,
            });
            supportBlockName = name;
            const occupied = { id, name, height, stackIndex };
            for (const offset of getGardenBlockFootprintOffsets(
                data,
                blockRotationById.get(id),
            )) {
                const position = key({
                    x: stack.positionX + offset.x,
                    y: stack.positionY + offset.y,
                });
                const atPosition = cells.get(position);
                if (atPosition) atPosition.push(occupied);
                else cells.set(position, [occupied]);
            }
        }
    }

    function highest(
        cells: OccupiedCell[] | undefined,
        ignoreStack: number,
        highestCell?: OccupiedCell,
    ) {
        for (const cell of cells ?? []) {
            if (cell.stackIndex === ignoreStack) continue;
            if (
                !highestCell ||
                cell.height > highestCell.height ||
                (cell.height === highestCell.height &&
                    cell.stackIndex >= highestCell.stackIndex)
            ) {
                highestCell = cell;
            }
        }
        return highestCell;
    }

    function validateIndexedMove(
        move: Move,
        cells: Map<string, OccupiedCell[]>,
        stackIndexes: Map<string, number>,
    ) {
        const name = blockNameById.get(move.blockId);
        if (!name) return { valid: true };
        const data = blockDataByName.get(name);
        const offsets = getGardenBlockFootprintOffsets(
            data,
            blockRotationById.get(move.blockId),
        );
        if (offsets.length <= 1) return { valid: true };

        const sourceKey = key(move.from);
        const source = stacksByKey.get(sourceKey);
        const sourceIndex = stackIndexes.get(sourceKey) ?? -1;
        const replacement = new Map<string, OccupiedCell[]>();
        if (source)
            addStackCells(replacement, source, sourceIndex, move.blockId);

        let firstHeight: number | undefined;
        for (const offset of offsets) {
            const position = key({
                x: move.to.x + offset.x,
                y: move.to.y + offset.y,
            });
            const top = highest(
                replacement.get(position),
                -1,
                highest(cells.get(position), sourceIndex),
            );
            if (
                requiresWaterOrSwampSupport(name) &&
                (!top || !isWaterOrSwampBlockName(top.name))
            ) {
                return {
                    valid: false,
                    error: `Invalid block placement: ${name} requires water or swamp under every footprint cell`,
                };
            }
            if (
                top &&
                !canStackBlockOnBlock({
                    aboveBlockData: data,
                    aboveBlockName: name,
                    belowBlockData: blockDataByName.get(top.name),
                    belowBlockName: top.name,
                })
            ) {
                return {
                    valid: false,
                    error: `Invalid block placement: block ${top.id} cannot support ${name}`,
                };
            }
            // Every block footprint contains its own anchor.
            const height = top?.height ?? 0;
            if (firstHeight === undefined) firstHeight = height;
            else if (Math.abs(firstHeight - height) > 0.0001) {
                return {
                    valid: false,
                    error: 'Invalid block placement: all spanned cells must be on the same level',
                };
            }
        }
        return { valid: true };
    }

    function indexed() {
        const cells = new Map<string, OccupiedCell[]>();
        const stackIndexes = new Map<string, number>();
        for (const [index, stack] of stacks.entries()) {
            stackIndexes.set(
                key({ x: stack.positionX, y: stack.positionY }),
                index,
            );
            addStackCells(cells, stack, index);
        }
        return moves.map((move) => ({
            name: move.name,
            ...validateIndexedMove(move, cells, stackIndexes),
        }));
    }

    return { current, indexed };
}
