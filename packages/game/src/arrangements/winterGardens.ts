import { normalizeGardenBlockRotation } from '@gredice/js/gardenBlocks';
import {
    type winterCollectionNames,
    winterTerrainNames,
} from '@gredice/js/winterCollection';
import { Vector3 } from 'three';
import type { entityNameMap } from '../entities/entityNameMap';
import { rotateQuarter } from '../entities/terrainRim/terrainShapes';
import type { Stack } from '../types/Stack';

// Each cell lists the stack from the ground up.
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
    // The lake has a stepped shoreline. Keep the stall behind the penguin's
    // uninterrupted five-tile run.
    lake: [
        // Climb west from the ice onto the raised shore.
        [-3, -1, 'Block_Snow', 'WinterCliff'],
        [-2, -1, 'Block_Snow', ['WinterSnowSteps', 2]],
        [-1, -1, 'WinterMagicIce'],
        [0, -1, 'WinterLakeIce'],
        [1, -1, 'WinterLakeIce'],
        [2, -1, 'WinterCliff', ['WinterFox', 3]],
        [3, -1, 'WinterCliff'],
        [-3, 0, 'WinterCliff', 'WinterRobin'],
        [-2, 0, 'WinterLakeIce'],
        [-1, 0, 'WinterMagicIce'],
        [0, 0, 'WinterLakeIce'],
        [1, 0, 'WinterLakeIce'],
        [2, 0, 'WinterMagicIce', ['WinterPenguin', 3]],
        [3, 0, 'WinterCliff', 'WinterAdventWreath'],
        [-3, 1, 'WinterCliff', 'WinterHollyPot'],
        [-2, 1, 'WinterCliff', 'WinterSled'],
        [-1, 1, 'WinterCliff', 'WinterIceLantern'],
        [0, 1, 'WinterCliff', 'WinterFrituleStall'],
        [1, 1, 'WinterCliff', ['WinterRoeDeer', 3]],
        [2, 1, 'WinterCliff', 'WinterFir'],
        [3, 1, 'WinterCliff', ['WinterSnowHare', 3]],
    ],
} satisfies Record<string, Cell[]>;

export type WinterGardenId = keyof typeof layouts;
export type WinterModelName = (typeof winterCollectionNames)[number];
export const winterGardens = [
    { id: 'snow', label: 'Snježne igre' },
    { id: 'doorstep', label: 'Zimski ulaz' },
    { id: 'slope', label: 'Sanjkalište i jezero' },
    { id: 'woodland', label: 'Šumski gosti' },
    { id: 'market', label: 'Adventski sajam' },
    { id: 'grove', label: 'Životinje u šumarku' },
    { id: 'lake', label: 'Zaleđeno jezero' },
] satisfies { id: WinterGardenId; label: string }[];

export function winterGardenStorageKey(id: WinterGardenId) {
    return `gredice.debug.sandbox.winter.${id}.v1`;
}

function fillSnow(cells: Cell[]): Cell[] {
    // Fill unspecified positions in the square gardens with plain snow.
    return Array.from({ length: 25 }, (_, index): Cell => {
        const x = (index % 5) - 2;
        const z = Math.floor(index / 5) - 2;
        return cells.find(([cx, cz]) => cx === x && cz === z) ?? [x, z];
    });
}

export function createWinterGarden(id: WinterGardenId): Stack[] {
    const cells = layouts[id];
    return createStacks(id, id === 'lake' ? cells : fillSnow(cells));
}

export function createWinterModelGarden(
    name: WinterModelName,
    rotation: number,
): Stack[] {
    const turn = normalizeGardenBlockRotation(rotation);
    const cells = modelCells(name, turn);
    return createStacks(`model:${name}:${turn}`, fillSnow(cells));
}

// Keep the selected piece centred. Add only the supports or destinations
// needed to try its movement, connections or lighting.
function modelCells(name: WinterModelName, turn: number): Cell[] {
    const model: Piece = [name, turn];
    const center: Cell = [0, 0, model];
    const [x, z] = rotateQuarter([1, 0], turn);
    switch (name) {
        case 'WinterSledTrack_Angle': {
            const track: Piece = ['WinterSledTrack', (turn + 1) % 4];
            return [
                [-x, -z, track],
                [0, 0, 'Block_Snow', model],
                [x, z, 'Block_Snow', track],
            ];
        }
        case 'WinterSnowSteps':
            return [
                [0, 0, 'Block_Snow', model],
                [x, z, 'Block_Snow', 'WinterCliff'],
            ];
        case 'WinterCliff':
            return [[0, 0, 'Block_Snow', model]];
        case 'WinterGate':
            return [[-x, -z, 'Fence'], center, [x, z, 'Fence']];
        case 'WinterPenguin': {
            const [dx, dz] = rotateQuarter([0, 1], turn);
            return [
                [0, 0, 'WinterLakeIce', model],
                [dx, dz, 'WinterLakeIce'],
                [2 * dx, 2 * dz, 'WinterLakeIce'],
            ];
        }
        case 'WinterRobin':
            return [center, [1, 1, 'BirdFeeder']];
        case 'WinterOwl':
            return [center, [1, 1, 'WinterHollowTree']];
        case 'WinterWoodpecker':
            return [center, [1, 1, ['WinterHollowTree', 0]]];
        case 'WinterRoeDeer':
            return [center, [2, 1, 'Pine']];
        case 'WinterStoat':
            return [center, [-1, 0, 'WinterSnowBorder'], [1, 1, 'FallenLog']];
        case 'WinterReindeer':
            return [center, [2, 1, 'GiftBox_RedWhite']];
        default:
            return [center];
    }
}

function createStacks(id: string, cells: Cell[]): Stack[] {
    return cells.map(([x, z, ...pieces]) => {
        const first = pieces[0];
        const base = Array.isArray(first) ? first[0] : first;
        if (
            !base ||
            (base !== 'Block_Snow' && !winterTerrainNames.includes(base))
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
