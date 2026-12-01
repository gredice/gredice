import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';

/** The magic snow block: snow keeps falling over the snow it lies in. */
export const magicSnowBlockName = 'Block_Snow_Falling';

const snowBlockNames: ReadonlySet<string> = new Set([
    'Block_Snow',
    'Block_Snow_Angle',
    'Block_Snow_Corner',
    'Block_Snow_Reverse_Corner',
    magicSnowBlockName,
]);

/** One local snowfall: the area it covers, in tiles, and the block it is from. */
export type MagicSnowfallArea<TStack extends GardenStack = GardenStack> = {
    /** The magic block the snowfall belongs to and takes its height from. */
    block: Block;
    stack: TStack;
    /** Centre of the area, in world units. */
    x: number;
    z: number;
    width: number;
    depth: number;
};

function cellKey(x: number, z: number) {
    return `${x}|${z}`;
}

/**
 * The local snowfalls of a garden. Snow falls over the whole patch of snow a
 * magic block lies in: the snow blocks joined to it side by side, taken as
 * their bounding rectangle. A patch gets one snowfall however many magic
 * blocks it holds, from the first of them by x and then z, so flakes never
 * double up.
 */
export function resolveMagicSnowfallAreas<TStack extends GardenStack>(
    stacks: readonly TStack[] | undefined,
): MagicSnowfallArea<TStack>[] {
    if (!stacks?.length) return [];
    const snowStacks = new Map<string, TStack>();
    for (const stack of stacks) {
        if (stack.blocks.some((block) => snowBlockNames.has(block.name))) {
            snowStacks.set(cellKey(stack.position.x, stack.position.z), stack);
        }
    }

    const areas: MagicSnowfallArea<TStack>[] = [];
    const visited = new Set<string>();
    for (const [startKey, start] of snowStacks) {
        if (visited.has(startKey)) continue;
        visited.add(startKey);
        const patch: TStack[] = [];
        const queue = [start];
        for (let stack = queue.pop(); stack; stack = queue.pop()) {
            patch.push(stack);
            const { x, z } = stack.position;
            for (const [nextX, nextZ] of [
                [x + 1, z],
                [x - 1, z],
                [x, z + 1],
                [x, z - 1],
            ]) {
                const key = cellKey(nextX, nextZ);
                const next = snowStacks.get(key);
                if (!next || visited.has(key)) continue;
                visited.add(key);
                queue.push(next);
            }
        }

        const [source] = patch
            .filter((stack) =>
                stack.blocks.some((block) => block.name === magicSnowBlockName),
            )
            .sort(
                (left, right) =>
                    left.position.x - right.position.x ||
                    left.position.z - right.position.z,
            );
        const block = source?.blocks.find(
            (candidate) => candidate.name === magicSnowBlockName,
        );
        if (!source || !block) continue;

        const xs = patch.map((stack) => stack.position.x);
        const zs = patch.map((stack) => stack.position.z);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minZ = Math.min(...zs);
        const maxZ = Math.max(...zs);
        areas.push({
            block,
            stack: source,
            // Tiles are centred on their position.
            x: (minX + maxX) / 2,
            z: (minZ + maxZ) / 2,
            width: maxX - minX + 1,
            depth: maxZ - minZ + 1,
        });
    }
    return areas;
}

/** Flakes and field size of a snowfall over `width` by `depth` tiles. */
export function magicSnowfallField(width: number, depth: number) {
    return {
        count: Math.min(200, 50 * width * depth),
        // A little wider than the patch, so flakes drift past its edge.
        size: Math.max(width, depth) * 1.2,
    };
}
