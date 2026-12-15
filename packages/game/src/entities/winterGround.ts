import type { BlockData } from '@gredice/client';
import { fallenLog } from '@gredice/js/fallenLog';
import { getGardenBlockFootprintOffsets } from '@gredice/js/gardenBlocks';
import { isWinterIce } from '@gredice/js/winterCollection';
import { Vector3 } from 'three';
import type { Stack } from '../types/Stack';
import { getStackHeight } from '../utils/stackHeightCore';
import {
    createAnimalBlockedCells,
    isAnimalGroundBlockName,
} from './animals/animalMovementTerrain';
import { getWinterSpecies } from './winterWildlife';

export const winterDirections = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
] as const;

export const winterCellKey = ({ x, z }: { x: number; z: number }) =>
    `${Math.round(x)}:${Math.round(z)}`;

const flat = (name: string) =>
    isAnimalGroundBlockName(name) &&
    !/Angle|Corner|Stairs|Steps|SteppingStones/.test(name);

export type WinterTarget = {
    kind: 'log' | 'drift' | 'pine' | 'gift';
    point: Vector3;
};

export type WinterGround = {
    /** Level, clear cells an animal can stand on, with their surface. */
    cells: Map<string, Vector3>;
    /** The cells of those that a nose or a whole stoat can dive into. */
    snow: Set<string>;
    ice: Set<string>;
    targets: WinterTarget[];
    /** Every cell that holds anything, to tell where the garden ends. */
    occupied: Set<string>;
    /** The block each level cell stands on. */
    blocks: Map<string, string>;
};

/**
 * Reads the garden for an animal on foot. The home tile of a winter animal is
 * not in its way, its own or another's: the claims below keep two of them off
 * the same tile. A stack with a block lifted out of it is not
 * there until the block lands.
 */
export function readWinterGround(
    stacks: Stack[],
    data: BlockData[],
    lifted?: string,
): WinterGround {
    const isAnimal = ({ name }: Stack['blocks'][number]) =>
        getWinterSpecies(name) !== undefined;
    const blocked = new Set(
        createAnimalBlockedCells(stacks, {
            blockData: data,
            ignoredBlockIds: stacks.flatMap(({ blocks }) =>
                blocks.filter(isAnimal).map(({ id }) => id),
            ),
            blockWater: true,
        }).map(winterCellKey),
    );
    const ground: WinterGround = {
        cells: new Map(),
        snow: new Set(),
        ice: new Set(),
        targets: [],
        occupied: new Set(),
        blocks: new Map(),
    };
    for (const stack of stacks) {
        const { x, z } = stack.position;
        const top = stack.blocks.at(-1);
        if (!top || stack.blocks.some((block) => block.id === lifted)) continue;
        const key = winterCellKey(stack.position);
        ground.occupied.add(key);
        const home = isAnimal(top);
        const cell = home ? stack.blocks.at(-2) : top;
        if (!cell) continue;
        if (flat(cell.name)) {
            if (blocked.has(key)) continue;
            const y = getStackHeight(data, stack, home ? top : undefined);
            ground.cells.set(key, new Vector3(x, y, z));
            ground.blocks.set(key, cell.id);
            if (
                cell.name === 'Block_Snow' ||
                cell.name === 'Block_Snow_Falling'
            )
                ground.snow.add(key);
            if (isWinterIce(cell.name)) ground.ice.add(key);
            continue;
        }
        const kind = cell.name.startsWith('GiftBox_')
            ? 'gift'
            : cell.name === 'FallenLog'
              ? 'log'
              : cell.name.startsWith('WinterSnowBorder')
                ? 'drift'
                : cell.name === 'Pine' || cell.name === 'PineAdvent'
                  ? 'pine'
                  : undefined;
        if (!kind) continue;
        const y = getStackHeight(data, stack, cell);
        const offsets =
            kind === 'log'
                ? getGardenBlockFootprintOffsets(fallenLog, cell.rotation)
                : [{ x: 0, y: 0 }];
        for (const offset of offsets)
            ground.targets.push({
                kind,
                point: new Vector3(x + offset.x, y, z + offset.y),
            });
    }
    return ground;
}

/** The target of one of these kinds beside a cell, level with it. */
export function winterTargetBeside(
    ground: WinterGround,
    point: Vector3,
    ...kinds: WinterTarget['kind'][]
) {
    return ground.targets.find(
        (target) =>
            kinds.includes(target.kind) &&
            Math.abs(target.point.y - point.y) < 0.001 &&
            Math.abs(target.point.x - point.x) +
                Math.abs(target.point.z - point.z) ===
                1,
    );
}

export function isWinterEdge(ground: WinterGround, { x, z }: Vector3) {
    return winterDirections.some(
        ([dx, dz]) =>
            !ground.occupied.has(winterCellKey({ x: x + dx, z: z + dz })),
    );
}

export type WinterStep = {
    point: Vector3;
    distance: number;
    previous?: WinterStep;
};

/** Every level cell within `range` steps of `from`, the nearest first. */
export function winterReach(
    ground: WinterGround,
    from: Vector3,
    range: number,
    open: (key: string, point: Vector3) => boolean = () => true,
) {
    const steps: WinterStep[] = [{ point: from, distance: 0 }];
    const seen = new Set([winterCellKey(from)]);
    for (const step of steps) {
        if (step.distance >= range) continue;
        for (const [dx, dz] of winterDirections) {
            const key = winterCellKey({
                x: step.point.x + dx,
                z: step.point.z + dz,
            });
            const point = ground.cells.get(key);
            if (
                !point ||
                seen.has(key) ||
                Math.abs(point.y - step.point.y) > 0.001 ||
                !open(key, point)
            )
                continue;
            seen.add(key);
            steps.push({ point, distance: step.distance + 1, previous: step });
        }
    }
    return steps;
}

export function winterRoute(step: WinterStep) {
    const points: Vector3[] = [];
    for (let at: WinterStep | undefined = step; at; at = at.previous)
        points.unshift(at.point);
    return points;
}

/**
 * Who stands on or is walking to which cell. An animal takes the whole route
 * before it sets off and gives the cells back when it arrives, so two of them
 * never meet, whatever time each one started.
 */
export function createWinterClaims() {
    const owners = new Map<string, string>();
    return {
        isFree: (key: string, id: string) => (owners.get(key) ?? id) === id,
        claim(id: string, keys: Iterable<string>) {
            this.release(id);
            for (const key of keys) if (!owners.has(key)) owners.set(key, id);
        },
        release(id: string) {
            for (const [key, owner] of owners)
                if (owner === id) owners.delete(key);
        },
    };
}

export type WinterClaims = ReturnType<typeof createWinterClaims>;

const claimsByGarden = new WeakMap<object, WinterClaims>();

/** The claims every animal of one garden shares, kept with its fauna world. */
export function winterClaimsOf(garden: object) {
    let claims = claimsByGarden.get(garden);
    if (!claims) {
        claims = createWinterClaims();
        claimsByGarden.set(garden, claims);
    }
    return claims;
}
