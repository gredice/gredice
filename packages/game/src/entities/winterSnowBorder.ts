import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';

// Quarter turns from +x. One turn of a block moves +x to -z, the side the
// neighbour lookup calls east.
const sides = ['n', 'e', 's', 'w'] as const;
const offsets = { n: [1, 0], e: [0, -1], s: [-1, 0], w: [0, 1] } as const;

// Each piece's two ends, A then B: the straight runs +x to -x, the bend
// +x to -z.
const ends = {
    WinterSnowBorder: [0, 2],
    WinterSnowBorderCurve: [0, 1],
} as const;

// Footings this close are the same level.
const footingTolerance = 0.001;

export type WinterSnowBorderName = keyof typeof ends;

export type WinterSnowBorderNeighbors = Partial<
    Record<
        (typeof sides)[number],
        { name: WinterSnowBorderName; rotation: number }
    >
>;

export function isWinterSnowBorder(name: string): name is WinterSnowBorderName {
    return Object.hasOwn(ends, name);
}

function quarter(turns: number) {
    return ((Math.round(turns) % 4) + 4) % 4;
}

/**
 * Finds the snow border beside each side of a piece that stands at the same
 * height. Borders on the same tile but on a different footing do not meet,
 * whatever their place in the stack.
 */
export function resolveWinterSnowBorderNeighbors(
    stacks: readonly GardenStack[] | undefined,
    stack: GardenStack,
    block: Block,
    getFootingHeight: (stack: GardenStack, block: Block) => number,
) {
    const footing = getFootingHeight(stack, block);
    const neighbors: WinterSnowBorderNeighbors = {};
    for (const side of sides) {
        const [dx, dz] = offsets[side];
        const next = stacks?.find(
            ({ position }) =>
                position.x === stack.position.x + dx &&
                position.z === stack.position.z + dz,
        );
        if (!next) continue;
        for (const other of next.blocks) {
            if (
                isWinterSnowBorder(other.name) &&
                Math.abs(getFootingHeight(next, other) - footing) <
                    footingTolerance
            ) {
                neighbors[side] = {
                    name: other.name,
                    rotation: other.rotation,
                };
                break;
            }
        }
    }
    return neighbors;
}

/**
 * Picks the mesh for a snow border: `Matte` joins a neighbour at both ends,
 * and the others round an end down to the ground where the run stops.
 */
export function getWinterSnowBorderVariant(
    name: WinterSnowBorderName,
    rotation: number,
    neighbors: WinterSnowBorderNeighbors,
) {
    const [openA, openB] = ends[name].map((end) => {
        const side = quarter(end + rotation);
        const neighbor = neighbors[sides[side]];
        return !(
            neighbor &&
            ends[neighbor.name].some(
                (other) =>
                    quarter(other + neighbor.rotation) === quarter(side + 2),
            )
        );
    });
    if (openA) return openB ? 'Ends' : 'EndA';
    return openB ? 'EndB' : 'Matte';
}
