import type { BlockData } from '@gredice/client';
import { getGardenBlockFootprintOffsets } from '@gredice/js/gardenBlocks';
import { winterAnimalNames } from '@gredice/js/winterCollection';
import { type BufferGeometry, Color, type Group, Vector3 } from 'three';
import { inheritModelLodRadius } from '../scene/modelLod/modelLod';
import type { Season } from '../scene/seasonState';
import type { Stack } from '../types/Stack';
import { getStackHeight } from '../utils/stackHeightCore';
import {
    type AnimalFlightObstacle,
    isAnimalFlightSegmentClear,
} from './animals/animalFlightSafety';

import type { FaunaWorld } from './animals/faunaWorld';

export type WinterSpecies = (typeof winterAnimalNames)[number];

// These are the scales validated by the winter animal builders. The fox is
// dog-sized, and small birds keep the size their perch contacts were built for.
export const winterAnimalModelScales = {
    WinterFox: 0.68,
    WinterOwl: 0.55,
    WinterPenguin: 1,
    WinterReindeer: 1,
    WinterRobin: 0.66,
    WinterRoeDeer: 1,
    WinterStoat: 1,
    WinterWoodpecker: 0.54,
} satisfies Record<WinterSpecies, number>;

export function getWinterSpecies(name: string) {
    return winterAnimalNames.find((species) => name === species);
}

// In the exported tree's Y-up local space the sawn branch supports the
// feet, while the inner bark ring frames the eyes at the hollow entrance.
export const winterHollowTreeAnchors = {
    landing: [0.372, 0.63, 0.253],
    lookout: [0, 0.85, 0.239],
} as const;
type Anchor = readonly [number, number, number];
const perches = new Map<
    string,
    { species: 'WinterRobin' | 'WinterOwl'; anchor: Anchor; lookout?: Anchor }
>([
    ['BirdFeeder', { species: 'WinterRobin', anchor: [0, 0.835, 0.306] }],
    ['WinterHollyPot', { species: 'WinterRobin', anchor: [0, 0.598, 0.024] }],
    [
        'WinterHollowTree',
        {
            species: 'WinterOwl',
            anchor: winterHollowTreeAnchors.landing,
            lookout: winterHollowTreeAnchors.lookout,
        },
    ],
]);
const up = new Vector3(0, 1, 0);
type WinterBird = 'WinterRobin' | 'WinterOwl' | 'WinterWoodpecker';

// Starting side and height in local scene axes. The contact against the
// actual surface is measured from the loaded bark and foot meshes.
export const woodpeckerTrunkAnchors = {
    Tree: [0, 0.19, 0.219],
    WinterHollowTree: [0, 0.16, -0.365],
} as const;
export type WoodpeckerTrunk = keyof typeof woodpeckerTrunkAnchors;
export const woodpeckerClimbingFootPitch = -0.6;

function getPerch(
    name: string,
    species: WinterBird,
):
    | {
          anchor: Anchor;
          primary: boolean;
          lookout?: Anchor;
          trunk?: WoodpeckerTrunk;
      }
    | undefined {
    if (species === 'WinterWoodpecker') {
        if (name === 'Tree' || name === 'WinterHollowTree')
            return {
                anchor: woodpeckerTrunkAnchors[name],
                primary: true,
                trunk: name,
            };
        return;
    }
    const perch = perches.get(name);
    if (perch?.species === species)
        return { anchor: perch.anchor, primary: true, lookout: perch.lookout };
    if (name === 'Fence')
        return { anchor: [0, 0.55, 0] as const, primary: false };
    // The white picket tapers. The wider owl's feet meet its sloping
    // shoulders below the narrow point where the robin can stand.
    if (name === 'WhiteFence')
        return {
            anchor: [0, species === 'WinterOwl' ? 0.665 : 0.705, 0] as const,
            primary: false,
        };
}

// Unlike an open-air flight, the low approach also has to clear terraces
// and each occupied tile of wide decorations. Exclude the airborne actor.
export function winterFlightObstacles(
    stacks: Stack[],
    data: BlockData[],
    owner?: string,
) {
    const definitions = new Map(
        data.map((block) => [block.information.name, block]),
    );
    const obstacles: AnimalFlightObstacle[] = [];
    for (const stack of stacks) {
        const top = stack.blocks.at(-1);
        if (!top) continue;
        const support = top.id === owner ? stack.blocks.at(-2) : top;
        if (!support) continue;
        const topY = getStackHeight(
            data,
            stack,
            support === top ? undefined : top,
        );
        if (topY <= 0.4) continue;
        const offsets = getGardenBlockFootprintOffsets(
            definitions.get(support.name),
            support.rotation,
        );
        for (const offset of offsets) {
            obstacles.push({
                x: stack.position.x + offset.x,
                z: stack.position.z + offset.y,
                topY,
                blockIds: [support.id],
            });
        }
    }
    return obstacles;
}

export function winterPerches(
    stacks: Stack[],
    blockData: BlockData[],
    night: boolean,
    species: WinterBird = night ? 'WinterOwl' : 'WinterRobin',
    lifted?: string,
    owner?: string,
) {
    if (night !== (species === 'WinterOwl')) return [];

    const candidates = stacks.flatMap((stack) => {
        const block = stack.blocks.at(-1);
        if (!block || stack.blocks.some((piece) => piece.id === lifted))
            return [];
        const perch = getPerch(block.name, species);
        if (!perch) return [];
        const yaw = (block.rotation * Math.PI) / 2;
        const base = stack.position
            .clone()
            .setY(getStackHeight(blockData, stack, block));
        const worldAnchor = (anchor: Anchor) =>
            new Vector3(...anchor).applyAxisAngle(up, yaw).add(base);
        const position = worldAnchor(perch.anchor);
        const lookout = perch.lookout ? worldAnchor(perch.lookout) : undefined;
        const outward =
            yaw +
            (species === 'WinterWoodpecker' && block.name === 'WinterHollowTree'
                ? Math.PI
                : 0);
        const approach = new Vector3(0, 0.48, 0.65)
            .applyAxisAngle(up, outward)
            .add(position);
        return [
            {
                species,
                primary: perch.primary,
                trunk: perch.trunk,
                blockId: block.id,
                position,
                lookout,
                yaw: outward + (species === 'WinterWoodpecker' ? Math.PI : 0),
                approach,
            },
        ];
    });
    if (!candidates.length) return [];
    const obstacles = winterFlightObstacles(stacks, blockData, owner);
    return candidates
        .sort((a, b) => Number(b.primary) - Number(a.primary))
        .filter(({ approach, position, blockId }) =>
            isAnimalFlightSegmentClear({
                from: approach,
                to: position,
                obstacles,
                ignoredBlockIds: new Set([blockId]),
            }),
        );
}

export type WinterPerch = ReturnType<typeof winterPerches>[number];

export function chooseWinterPerch(
    perches: WinterPerch[],
    cycle: number,
    world: FaunaWorld,
    id: string,
    previous?: WinterPerch,
) {
    // Older birds report their intended landing via debug entries, while newer
    // species publish their position in the shared spatial index.
    const nearby = (center: Vector3) =>
        world
            .queryPresences({ center, radius: 0.28 })
            .some((entry) => entry.id !== id);
    const occupied = (target: WinterPerch) =>
        world
            .getDebugEntries()
            .some(
                (entry) =>
                    entry.id !== id &&
                    entry.targetId === `entity-${target.blockId}`,
            ) ||
        nearby(target.position) ||
        (target.lookout && nearby(target.lookout));
    if (previous && perches.includes(previous) && !occupied(previous))
        return previous;
    for (let offset = 0; offset < perches.length; offset++) {
        const next = perches[(cycle + offset) % perches.length];
        if (!occupied(next)) return next;
    }
    return undefined;
}

// The stoat's two coats as linear vertex colours: the animal white fur and
// brown roles (GAME_ART.md, "Animals") as assets/scripts/party_style.py solves
// them (`screen_to_albedo` of #f2ddbe and #c46c3a). The winter coat is what
// assets/scripts/party_animals/winterstoat.py paints; the unit test checks
// it against the exported model.
const stoatWinterCoat = new Color(0.3356, 0.2743, 0.1969);
const stoatWarmCoat = new Color(0.185, 0.0594, 0.0257);
const stoatWarmGeometries = new WeakMap<BufferGeometry, BufferGeometry>();

// The stoat alone moults: its white fur turns brown outside winter. The
// muzzle and paws (the white fur shade), the nose and the tail tip keep their
// colour. Eyes and glints are separate joints and never recoloured.
export function winterAnimalGeometry(
    source: BufferGeometry,
    species: WinterSpecies,
    season: Season,
) {
    if (species !== 'WinterStoat' || season === 'winter') return source;
    const cached = stoatWarmGeometries.get(source);
    if (cached) return cached;
    if (!source.hasAttribute('color')) return source;
    const geometry = source.clone();
    const colors = geometry.getAttribute('color');
    const fur = stoatWinterCoat;
    const warm = stoatWarmCoat;
    const color = new Color();
    for (let i = 0; i < colors.count; i++) {
        color.fromBufferAttribute(colors, i);
        if (
            Math.abs(color.r - fur.r) < 0.01 &&
            Math.abs(color.g - fur.g) < 0.01 &&
            Math.abs(color.b - fur.b) < 0.01
        ) {
            colors.setXYZ(i, warm.r, warm.g, warm.b);
        }
    }
    inheritModelLodRadius(geometry, source);
    stoatWarmGeometries.set(source, geometry);
    const dispose = () => {
        source.removeEventListener('dispose', dispose);
        stoatWarmGeometries.delete(source);
        geometry.dispose();
    };
    source.addEventListener('dispose', dispose);
    return geometry;
}

// Small motions stay inside the supporting tile. All ages are in scene seconds.
export function poseWinterAnimal(
    group: Group,
    species: WinterSpecies,
    age: number,
    ice: boolean,
) {
    const t = age % 6;
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    switch (species) {
        case 'WinterFox': {
            const phase = Math.min(1, t / 3.8) * 2 * Math.PI;
            group.position.set(
                -0.135 * Math.cos(phase),
                0,
                0.135 * Math.sin(phase),
            );
            group.rotation.y = phase;
            break;
        }
        case 'WinterRobin':
            group.position.y =
                t < 0.76 ? 0.085 * Math.abs(Math.sin((Math.PI * t) / 0.38)) : 0;
            group.rotation.y = 0.39 * Math.sin(age * 2);
            break;
        case 'WinterStoat':
            group.rotation.y = 0.23 * Math.sin(age * 2);
            break;
        case 'WinterPenguin': {
            const sway = Math.sin(4 * age);
            group.rotation.z = 0.16 * sway;
            group.position.y = Math.abs(sway) * 0.017;
            if (ice) group.position.x = 0.15 * Math.sin(1.5 * age);
            break;
        }
    }
}
