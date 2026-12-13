import { Vector3 } from 'three';
import type { entityNameMap } from '../entities/entityNameMap';
import type { Stack } from '../types/Stack';

// Each cell lists the stack from the ground up. Unspecified cells are snow.
// The camera starts in the -X, -Z corner, so faces look toward that corner.
type Name = keyof typeof entityNameMap;
type Piece = Name | [name: Name, rotation: number];
type Cell = [x: number, z: number, ...layers: Piece[]];

const layouts = {
    snow: [
        [1, 1, 'WinterSnowFort'],
        [2, 1, 'WinterIceBricks'],
        [0, 1, 'WinterIceBricks'],
        [1, 0, ['WinterSnowHare', 3]],
        [-1, 1, 'WinterSkis'],
        [-2, 1, 'Pine'],
        [-1, -1, ['WinterSled', 3]],
        [0, -2, 'WinterSnowballs'],
        [2, 2, 'Pine'],
        [1, -2, 'WinterSnowBorder'],
        [2, -1, ['WinterSnowBorder', 1]],
        [2, -2, ['WinterSnowBorderCurve', 2]],
    ],
    doorstep: [
        [-2, 0, 'Fence'],
        [-1, 0, 'Fence'],
        [0, 0, 'WinterGate'],
        [1, 0, 'Fence'],
        [2, 0, 'Fence'],
        [-1, -1, 'WinterIceLantern'],
        [1, -1, 'WinterHollyPot'],
        [0, -1, 'WinterSteppingStones'],
        [0, -2, 'WinterSteppingStones'],
        [-1, 1, 'OutletDisplayTable', 'WinterWheat'],
        [1, 1, 'WinterFir'],
        [2, 1, 'WinterBerryShrub'],
        [-2, 2, 'WinterColdFrame'],
        [1, 2, 'WinterSnowdrops'],
        [-2, -1, ['WinterPostbox', 3]],
    ],
    slope: [
        // The curve opens to -X and +Z. The slope rises toward +X.
        [1, 2, 'Block_Snow', 'WinterSledTrack'],
        [1, 1, 'Block_Snow', ['WinterSledTrackCurve', 2]],
        [0, 1, 'Block_Snow', ['WinterSledTrack_Angle', 0]],
        [-1, 1, ['WinterSledTrack', 1]],
        [-2, 1, ['WinterSled', 3]],
        [2, 1, 'WinterCliff', 'WinterCliff', 'WinterIceBricks'],
        [2, 2, 'WinterCliff', 'WinterCliff', 'WinterSnowFort'],
        [2, 0, 'WinterCliff', 'WinterCliff'],
        [1, 0, 'Block_Snow', ['WinterSnowSteps', 0]],
        [-1, 0, 'WinterSkates'],
        [2, -2, 'WinterCliff', 'WinterIceSwan'],
        [-2, -2, 'WinterCliff'],
        [-2, -1, 'WinterLakeIce', 'WinterPenguin'],
        [-1, -1, 'WinterLakeIce'],
        [0, -1, 'WinterMagicIce'],
        [1, -1, 'WinterLakeIce'],
        [2, -1, 'WinterLakeIce'],
        [-1, -2, 'WinterLakeIce'],
        [0, -2, 'WinterLakeIce'],
        [1, -2, 'WinterMagicIce'],
    ],
    woodland: [
        [2, 2, 'Pine'],
        [0, 2, 'Pine'],
        [-2, 2, 'Pine'],
        [1, 1, ['WinterHollowTree', 2]],
        [-1, 1, 'BirdFeeder'],
        [-1, 2, 'WinterHollyPot'],
        [2, 0, 'Fence'],
        [2, -1, 'Fence'],
        [-2, -2, 'WinterFox'],
        [-1, -1, 'WinterSnowdrops'],
        [1, -2, 'WinterSnowBorder'],
    ],
    market: [
        [2, 1, 'WinterFrituleStall'],
        [0, 2, 'WinterLicitarStand'],
        [-2, 2, 'WinterPostbox'],
        [2, -1, ['WinterCocoaTable', 3]],
        [-1, 0, 'OutletDisplayTable', 'WinterMandarins'],
        [1, 1, 'WinterAdventWreath'],
        [1, -2, 'WinterLogReindeer'],
        [-2, 0, 'GiftBox_RedWhite'],
        [-2, -2, 'WinterReindeer'],
        [1, 2, 'WinterFir'],
        [-1, -2, 'WinterIceLantern'],
    ],
    grove: [
        [-2, 2, 'Pine'],
        [2, 2, 'Pine'],
        [1, 1, ['WinterHollowTree', 3]],
        [-1, 1, 'WinterRoeDeer'],
        [0, 2, 'WinterWoodpecker'],
        [2, 0, 'WinterOwl'],
        [-2, 0, 'WinterRobin'],
        [0, -1, 'FallenLog'],
        [-2, -2, 'WinterSnowBorder'],
        [-1, -2, 'WinterStoat'],
        [1, -2, 'WinterWheelbarrow'],
    ],
} satisfies Record<string, Cell[]>;

export type WinterGardenId = keyof typeof layouts;
export const winterGardens = [
    { id: 'snow', label: 'Snježne igre' },
    { id: 'doorstep', label: 'Zimski ulaz' },
    { id: 'slope', label: 'Sanjkalište i jezero' },
    { id: 'woodland', label: 'Šumski gosti' },
    { id: 'market', label: 'Adventski sajam' },
    { id: 'grove', label: 'Životinje u šumarku' },
] satisfies { id: WinterGardenId; label: string }[];

export function winterGardenStorageKey(id: WinterGardenId) {
    return `gredice.debug.sandbox.winter.${id}.v1`;
}

export function createWinterGarden(id: WinterGardenId): Stack[] {
    const cells: Cell[] = layouts[id];
    return Array.from({ length: 25 }, (_, index) => {
        const x = (index % 5) - 2;
        const z = Math.floor(index / 5) - 2;
        const cell = cells.find(([cx, cz]) => cx === x && cz === z);
        const [, , ...pieces]: Cell = cell ?? [x, z];
        const first = pieces[0];
        const base = Array.isArray(first) ? first[0] : first;
        if (
            !base ||
            ![
                'Block_Snow',
                'WinterCliff',
                'WinterLakeIce',
                'WinterMagicIce',
                'WinterSledTrack',
                'WinterSnowSteps',
            ].includes(base)
        )
            pieces.unshift('Block_Snow');
        return {
            position: new Vector3(x, 0, z),
            blocks: pieces.map((piece, level) => {
                const [name, rotation] = Array.isArray(piece)
                    ? piece
                    : [piece, level === 0 ? 0 : 2];
                return {
                    id: `winter:${id}:${x}:${z}:${level}`,
                    name,
                    rotation,
                };
            }),
        };
    });
}
