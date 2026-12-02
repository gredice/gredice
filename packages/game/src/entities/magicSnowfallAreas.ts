import type { LocalSnowField } from '../scene/Snow/snowParticles';
import type { WeatherTierCaps } from '../scene/weather/weatherTierCaps';
import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';

/** The magic snow block: snow keeps falling over the snow it lies in. */
export const magicSnowBlockName = 'Block_Snow_Falling';

/** The blocks a patch of snow is made of. */
export const snowBlockNames = [
    'Block_Snow',
    'Block_Snow_Angle',
    'Block_Snow_Corner',
    'Block_Snow_Reverse_Corner',
    magicSnowBlockName,
] as const;

const snowBlockNameSet: ReadonlySet<string> = new Set(snowBlockNames);

/** One local snowfall: the area it covers, in tiles, and the block it is from. */
export type MagicSnowfallArea<TStack extends GardenStack = GardenStack> = {
    /** The magic block the snowfall belongs to and takes its height from. */
    block: Block;
    /** Where `block` is in the blocks of `stack`. */
    blockIndex: number;
    stack: TStack;
    /**
     * The block is being carried. The area is its own tile, where it was
     * picked up; whoever draws it moves it with the block.
     */
    lifted: boolean;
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
 *
 * A block that is being carried (`isLifted`) has left its patch: the patch is
 * worked out without it, and a carried magic block takes a snowfall of one
 * tile along with it.
 */
export function resolveMagicSnowfallAreas<TStack extends GardenStack>(
    stacks: readonly TStack[] | undefined,
    isLifted?: (stack: TStack, block: Block, blockIndex: number) => boolean,
): MagicSnowfallArea<TStack>[] {
    if (!stacks?.length) return [];
    const snowStacks = new Map<string, TStack>();
    const areas: MagicSnowfallArea<TStack>[] = [];
    const isPlaced = (stack: TStack, block: Block, blockIndex: number) =>
        !isLifted?.(stack, block, blockIndex);
    for (const stack of stacks) {
        stack.blocks.forEach((block, blockIndex) => {
            if (!snowBlockNameSet.has(block.name)) return;
            if (isPlaced(stack, block, blockIndex)) {
                snowStacks.set(
                    cellKey(stack.position.x, stack.position.z),
                    stack,
                );
            } else if (block.name === magicSnowBlockName) {
                areas.push({
                    block,
                    blockIndex,
                    stack,
                    lifted: true,
                    x: stack.position.x,
                    z: stack.position.z,
                    width: 1,
                    depth: 1,
                });
            }
        });
    }

    const isPlacedMagicBlock =
        (stack: TStack) => (block: Block, index: number) =>
            block.name === magicSnowBlockName && isPlaced(stack, block, index);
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
            .filter((stack) => stack.blocks.some(isPlacedMagicBlock(stack)))
            .sort(
                (left, right) =>
                    left.position.x - right.position.x ||
                    left.position.z - right.position.z,
            );
        const blockIndex = source
            ? source.blocks.findIndex(isPlacedMagicBlock(source))
            : -1;
        const block = source?.blocks[blockIndex];
        if (!source || !block) continue;

        const xs = patch.map((stack) => stack.position.x);
        const zs = patch.map((stack) => stack.position.z);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minZ = Math.min(...zs);
        const maxZ = Math.max(...zs);
        areas.push({
            block,
            blockIndex,
            stack: source,
            lifted: false,
            // Tiles are centred on their position.
            x: (minX + maxX) / 2,
            z: (minZ + maxZ) / 2,
            width: maxX - minX + 1,
            depth: maxZ - minZ + 1,
        });
    }
    return areas;
}

/** Every number of the magic snow block's local snowfall, in one place. */
export const magicSnowfallStyle = {
    /**
     * Flakes per world unit³ of the field box at snow multiplier 1: about
     * 4.5 × normal snowfall at snowy 1 on a 1280 × 800 view at zoom 100 (520
     * flakes in a 14.3 × 10 × 10 box, 0.36 per unit³). The field is small
     * and most of it is the fade margin, so at the weather's density a patch
     * of one tile would show a handful of flakes and not read as snowing.
     */
    density: 1.6,
    /**
     * Height of the field above the top of the block, in world units: low
     * enough that the flakes stay with the patch on screen.
     */
    height: 3.5,
    /**
     * Flakes fade out across this margin round the patch, in tiles; they
     * are full over the patch itself.
     */
    edgeFade: 1.5,
    /** A landing flake fades out over this height above the block top. */
    landingFade: 0.6,
    /** A new flake fades in over this band below the top of the field. */
    ceilingFade: 0.8,
    /**
     * The most disc and icon flakes one snowfall draws, on any patch, at
     * snow multiplier 1; a lower tier draws its share of them.
     */
    discCapacity: 420,
    iconCapacity: 60,
} as const;

/**
 * The field and the flakes of a snowfall over `width` by `depth` tiles, the
 * same flakes as normal snowfall (GAME_ART.md "Weather > Snow"): a box in
 * world units that stands on the top of the block, the patch plus the fade
 * margin on every side, with `density` flakes per unit³ × the tier's snow
 * multiplier, of which the tier's icon share are icon flakes, up to the
 * capacities.
 */
export function magicSnowfallField(
    width: number,
    depth: number,
    caps: Pick<WeatherTierCaps, 'iconFlakeShare' | 'snowMultiplier'>,
) {
    const style = magicSnowfallStyle;
    const field: LocalSnowField = {
        box: [
            Math.max(0, width) + 2 * style.edgeFade,
            style.height,
            Math.max(0, depth) + 2 * style.edgeFade,
        ],
        edgeFade: style.edgeFade,
        landingFade: style.landingFade,
        ceilingFade: style.ceilingFade,
    };
    const [boxWidth, boxHeight, boxDepth] = field.box;
    const multiplier = Math.min(1, Math.max(0, caps.snowMultiplier));
    const total = Math.round(
        style.density * boxWidth * boxHeight * boxDepth * multiplier,
    );
    const iconFlakes = Math.min(
        Math.round(style.iconCapacity * multiplier),
        Math.round(total * caps.iconFlakeShare),
    );
    const discs = Math.min(
        Math.round(style.discCapacity * multiplier),
        total - iconFlakes,
    );
    return { field, discs, iconFlakes, total: discs + iconFlakes };
}
