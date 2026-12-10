import type { Block } from '../../types/Block';
import type { Stack } from '../../types/Stack';
import { blocksEqual } from './retainedGardenScene';
import type { CompiledChunkSource } from './useCompiledChunk';

export const smallTerrainEditPlacementLimit = 8;
export const smallTerrainEditTriangleLimit = 4096;
// Publishing a packet can synchronously recheck faces in nearby chunks.
const immediateTerrainEditPacketLimit = 3;
const immediateTerrainEditTriangleLimit = 8192;

const editCommitBudgets = new WeakMap<
    object,
    WeakMap<readonly Stack[], { packets: number; triangles: number }>
>();

/** Reserve the immediate path only for a bounded set of packets per scene edit. */
export function reserveImmediateTerrainEditCommit(
    root: object,
    edit: readonly Stack[],
    triangles: number,
) {
    let edits = editCommitBudgets.get(root);
    if (!edits) {
        edits = new WeakMap();
        editCommitBudgets.set(root, edits);
    }
    let budget = edits.get(edit);
    if (!budget) {
        budget = { packets: 0, triangles: 0 };
        edits.set(edit, budget);
    }
    if (
        budget.packets >= immediateTerrainEditPacketLimit ||
        budget.triangles + triangles > immediateTerrainEditTriangleLimit
    )
        return false;
    budget.packets++;
    budget.triangles += triangles;
    return true;
}

function stackKey({ position: { x, y, z } }: Stack) {
    return `${x}|${y}|${z}`;
}

/** Align ordered blocks so an insertion does not count the blocks it shifts. */
function countBlockEdits(
    before: readonly Block[],
    after: readonly Block[],
    limit: number,
) {
    if (before === after) return 0;

    let start = 0;
    let beforeEnd = before.length;
    let afterEnd = after.length;
    while (
        start < beforeEnd &&
        start < afterEnd &&
        blocksEqual(before[start], after[start])
    ) {
        start++;
    }
    while (
        start < beforeEnd &&
        start < afterEnd &&
        blocksEqual(before[beforeEnd - 1], after[afterEnd - 1])
    ) {
        beforeEnd--;
        afterEnd--;
    }

    const oldLength = beforeEnd - start;
    const newLength = afterEnd - start;
    if (!oldLength || !newLength) return Math.max(oldLength, newLength);

    const overLimit = limit + 1;
    if (Math.abs(oldLength - newLength) > limit) return overLimit;

    // Only align entries within the budget. Reuse two rows even for tall stacks.
    let previous = new Uint8Array(newLength + 1).fill(overLimit);
    let next = new Uint8Array(newLength + 1).fill(overLimit);
    for (let column = 0; column <= Math.min(limit, newLength); column++) {
        previous[column] = column;
    }
    for (let row = 1; row <= oldLength; row++) {
        const first = Math.max(1, row - limit);
        const last = Math.min(newLength, row + limit);
        next[first - 1] = first === 1 ? Math.min(row, overLimit) : overLimit;
        if (last < newLength) next[last + 1] = overLimit;
        let best = next[first - 1];
        for (let column = first; column <= last; column++) {
            const substitution = Number(
                !blocksEqual(
                    before[start + row - 1],
                    after[start + column - 1],
                ),
            );
            const cost = Math.min(
                previous[column] + 1,
                next[column - 1] + 1,
                previous[column - 1] + substitution,
            );
            next[column] = cost;
            best = Math.min(best, cost);
        }
        if (best > limit) return overLimit;
        const spare = previous;
        previous = next;
        next = spare;
    }
    return previous[newLength];
}

/** Qualifies a small set of changes anywhere in one retained garden revision. */
export function isSmallTerrainEdit(
    previous: Stack[] | undefined,
    current: Stack[] | undefined,
) {
    if (!previous || !current || previous === current) return false;

    const oldByPosition = new Map<string, Stack>();
    for (const stack of previous) {
        const key = stackKey(stack);
        if (oldByPosition.has(key)) return false;
        oldByPosition.set(key, stack);
    }

    const seen = new Set<string>();
    let changed = 0;
    for (const stack of current) {
        const key = stackKey(stack);
        if (seen.has(key)) return false;
        seen.add(key);
        const before = oldByPosition.get(key);
        oldByPosition.delete(key);
        if (before === stack) continue;
        changed += before
            ? countBlockEdits(
                  before.blocks,
                  stack.blocks,
                  smallTerrainEditPlacementLimit - changed,
              )
            : stack.blocks.length;
        if (changed > smallTerrainEditPlacementLimit) return false;
    }
    for (const { blocks } of oldByPosition.values()) {
        changed += blocks.length;
        if (changed > smallTerrainEditPlacementLimit) return false;
    }
    return changed > 0;
}

export function synchronousTerrainEditTriangleCount(
    sources: readonly CompiledChunkSource[],
) {
    let triangles = 0;
    for (const { geometry, instances } of sources) {
        const indexCount =
            geometry.index?.count ??
            geometry.getAttribute('position')?.count ??
            0;
        triangles += Math.ceil(indexCount / 3) * instances.length;
        if (triangles > smallTerrainEditTriangleLimit) return undefined;
    }
    return triangles || undefined;
}
