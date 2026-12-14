import type { resolveEntityNeighbors } from './helpers/useEntityNeighbors';

// Quarter turns from +x. One turn of a block moves +x to -z, the side the
// neighbour lookup calls east.
const sides = ['n', 'e', 's', 'w'] as const;

// Each piece's two ends, A then B: the straight runs +x to -x, the bend
// +x to -z.
const ends = {
    WinterSnowBorder: [0, 2],
    WinterSnowBorderCurve: [0, 1],
} as const;

export type WinterSnowBorderName = keyof typeof ends;

type Neighbors = ReturnType<typeof resolveEntityNeighbors>;

export function isWinterSnowBorder(name: string): name is WinterSnowBorderName {
    return Object.hasOwn(ends, name);
}

function quarter(turns: number) {
    return ((Math.round(turns) % 4) + 4) % 4;
}

/**
 * Picks the mesh for a snow border: `Matte` joins a neighbour at both ends,
 * and the others round an end down to the ground where the run stops.
 */
export function getWinterSnowBorderVariant(
    name: WinterSnowBorderName,
    rotation: number,
    neighbors: Record<WinterSnowBorderName, Neighbors>,
) {
    const [openA, openB] = ends[name].map((end) => {
        const side = quarter(end + rotation);
        return !Object.entries(ends).some(
            ([kind, kindEnds]) =>
                isWinterSnowBorder(kind) &&
                neighbors[kind][sides[side]] &&
                kindEnds.some(
                    (other) =>
                        quarter(other + neighbors[kind][`${sides[side]}r`]) ===
                        quarter(side + 2),
                ),
        );
    });
    if (openA) return openB ? 'Ends' : 'EndA';
    return openB ? 'EndB' : 'Matte';
}
