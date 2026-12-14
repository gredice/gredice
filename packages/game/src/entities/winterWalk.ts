import type { BlockData } from '@gredice/client';
import { fallenLog } from '@gredice/js/fallenLog';
import { getGardenBlockFootprintOffsets } from '@gredice/js/gardenBlocks';
import { isWinterIce } from '@gredice/js/winterCollection';
import { type Group, MathUtils, Vector3 } from 'three';
import { visualDayNightTimes } from '../scene/visualDayNight';
import type { Stack } from '../types/Stack';
import { getStackHeight } from '../utils/stackHeightCore';
import {
    createAnimalBlockedCells,
    isAnimalGroundBlockName,
} from './animals/animalMovementTerrain';
import type { WinterSpecies } from './winterWildlife';

const directions = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
];
const key = (x: number, z: number) => `${x}:${z}`;
const flat = (name: string) =>
    isAnimalGroundBlockName(name) &&
    !/Angle|Corner|Stairs|Steps|SteppingStones/.test(name);

export function isWinterDawn(time: number) {
    return (
        time >= visualDayNightTimes.dawnLightStart &&
        time < visualDayNightTimes.dawnLightEnd
    );
}

type Step = { point: Vector3; distance: number; previous?: Step };
type Target = { kind: 'log' | 'drift' | 'pine' | 'gift'; point: Vector3 };

export type WinterWalk = {
    species: WinterSpecies;
    points: Vector3[];
    heading: number;
    look: number;
    pause: number;
    duration: number;
    returnDuration: number;
};

// Only level, fully supported cells are eligible. Use the same footprint and
// gate rules as other animals, including the rotated second half of a log.
export function planWinterWalk(
    species: WinterSpecies,
    stacks: Stack[],
    data: BlockData[],
    home: Stack | undefined,
    rotation: number,
    lifted?: string,
): WinterWalk | undefined {
    if (
        ![
            'WinterFox',
            'WinterRoeDeer',
            'WinterReindeer',
            'WinterStoat',
        ].includes(species)
    )
        return;
    const owner = home?.blocks.at(-1);
    if (home && (!owner || owner.name !== species || owner.id === lifted))
        return;
    const coordinateFoxes = !home || species === 'WinterFox';
    const foxIds = coordinateFoxes
        ? stacks.flatMap((stack) => {
              const fox = stack.blocks.at(-1);
              return fox?.name === 'WinterFox' ? [fox.id] : [];
          })
        : [];
    const blocked = new Set(
        createAnimalBlockedCells(stacks, {
            blockData: data,
            ignoredBlockIds: owner ? [...foxIds, owner.id] : foxIds,
            blockWater: true,
        }).map(({ x, z }) => key(x, z)),
    );
    const ground = new Map<string, Vector3>();
    const targets: Target[] = [];
    const occupied = new Set<string>();
    const foxes: { id: string; start: Vector3; rotation: number }[] = [];
    const patrols: {
        species: WinterSpecies;
        start: Vector3;
        rotation: number;
    }[] = [];
    const ice: string[] = [];
    for (const stack of stacks) {
        const { x, z } = stack.position;
        const top = stack.blocks.at(-1);
        if (!top || stack.blocks.some((block) => block.id === lifted)) continue;
        const cellKey = key(x, z);
        occupied.add(cellKey);
        const support = stack.blocks.at(-2);
        if (coordinateFoxes && top.name === 'WinterFox') {
            if (support && flat(support.name) && !blocked.has(cellKey))
                foxes.push({
                    id: top.id,
                    start: new Vector3(x, getStackHeight(data, stack, top), z),
                    rotation: top.rotation,
                });
            // Each fox owns its home even when it has left on its patrol.
            continue;
        }
        if (!home) {
            // Visitors must leave travel lanes free for placed animals.
            if (isWinterIce(top.name)) ice.push(cellKey);
            if (
                (top.name === 'WinterStoat' || top.name === 'WinterReindeer') &&
                support &&
                flat(support.name)
            ) {
                patrols.push({
                    species: top.name,
                    start: new Vector3(x, getStackHeight(data, stack, top), z),
                    rotation: top.rotation,
                });
            }
        }
        const cell = top.id === owner?.id ? support : top;
        if (!cell) continue;
        if (flat(cell.name) && !blocked.has(cellKey)) {
            ground.set(
                cellKey,
                new Vector3(
                    x,
                    getStackHeight(
                        data,
                        stack,
                        top.id === owner?.id ? top : undefined,
                    ),
                    z,
                ),
            );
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
            targets.push({
                kind,
                point: new Vector3(x + offset.x, y, z + offset.y),
            });
    }
    const terrain = { ground, targets, occupied };
    // Reserve whole routes in the same order for every actor. This keeps
    // opposite patrols apart regardless of their individual launch times.
    foxes.sort((a, b) => a.id.localeCompare(b.id));
    for (const fox of foxes) {
        const route = findWinterWalk(
            'WinterFox',
            terrain,
            fox.start,
            fox.rotation,
        );
        if (owner?.id === fox.id) return route;
        for (const point of route?.points ?? [])
            ground.delete(key(point.x, point.z));
    }
    if (home) {
        const start = ground.get(key(home.position.x, home.position.z));
        if (!start) return;
        return findWinterWalk(species, terrain, start, rotation);
    }
    // Compute the real patrols on the same terrain before excluding their
    // routes. Reserving only current positions allows head-on collisions.
    const reserved = patrols.flatMap(
        (patrol) =>
            findWinterWalk(
                patrol.species,
                terrain,
                patrol.start,
                patrol.rotation,
            )?.points ?? [],
    );
    for (const point of reserved) ground.delete(key(point.x, point.z));
    for (const cell of ice) ground.delete(cell);
    return findWinterWalk(species, terrain, undefined, rotation);
}

function findWinterWalk(
    species: WinterSpecies,
    {
        ground,
        targets,
        occupied,
    }: {
        ground: Map<string, Vector3>;
        targets: Target[];
        occupied: Set<string>;
    },
    home: Vector3 | undefined,
    rotation: number,
): WinterWalk | undefined {
    const adjacent = (point: Vector3, kind: Target['kind']) =>
        targets.find(
            (target) =>
                target.kind === kind &&
                Math.abs(target.point.y - point.y) < 0.001 &&
                Math.abs(target.point.x - point.x) +
                    Math.abs(target.point.z - point.z) ===
                    1,
        );
    const edge = (point: Vector3) =>
        directions.some(
            ([dx, dz]) => !occupied.has(key(point.x + dx, point.z + dz)),
        );
    const starts = home
        ? [home]
        : Array.from(ground.values()).filter((point) =>
              adjacent(point, 'pine'),
          );
    const queue: Step[] = [];
    const seen = new Set<string>();
    for (const point of starts) {
        if (!point) continue;
        queue.push({ point, distance: 0 });
        seen.add(key(point.x, point.z));
    }
    let best: Step | undefined;
    let lookAt: Target | undefined;
    let score = -Infinity;
    for (const step of queue) {
        const { point, distance } = step;
        const gift = species === 'WinterReindeer' && adjacent(point, 'gift');
        const cover =
            species === 'WinterStoat' &&
            (adjacent(point, 'log') ?? adjacent(point, 'drift'));
        const pine =
            species === 'WinterRoeDeer' && home && adjacent(point, 'pine');
        // Favour a long patrol along an exposed border, but choose the nearest
        // reachable gift and the opposite cover for a darting stoat.
        const target = gift || cover || pine;
        const weight =
            species === 'WinterFox'
                ? (edge(point) ? 20 : 0) + distance
                : target
                  ? (target.kind === 'log' ? 20 : 10) - distance
                  : !home && !adjacent(point, 'pine')
                    ? distance
                    : -Infinity;
        if (weight > score && (distance > 0 || target)) {
            best = step;
            lookAt = target || undefined;
            score = weight;
        }
        if (distance >= (!home ? 3 : species === 'WinterFox' ? 6 : 8)) continue;
        for (let i = 0; i < 4; i++) {
            const [dx, dz] = directions[(i + rotation + 4) % 4];
            const cell = key(point.x + dx, point.z + dz);
            const next = ground.get(cell);
            if (!next || seen.has(cell) || Math.abs(next.y - point.y) > 0.001)
                continue;
            seen.add(cell);
            queue.push({ point: next, distance: distance + 1, previous: step });
        }
    }
    if (!best || (!home && best.distance < 2)) return;
    const points: Vector3[] = [];
    for (let step: Step | undefined = best; step; step = step.previous)
        points.unshift(step.point);
    const end = best.point;
    const heading = (rotation * Math.PI) / 2;
    const previous = best.previous?.point;
    const look = lookAt
        ? Math.atan2(lookAt.point.x - end.x, lookAt.point.z - end.z)
        : previous
          ? Math.atan2(end.x - previous.x, end.z - previous.z)
          : heading;
    const speed =
        species === 'WinterStoat'
            ? 2.8
            : species === 'WinterRoeDeer'
              ? 0.78
              : 0.93;
    return {
        species,
        points,
        heading,
        look,
        pause: species === 'WinterFox' ? 6 : 3.4,
        duration: best.distance / speed,
        returnDuration:
            best.distance / (species === 'WinterRoeDeer' ? 2.45 : speed),
    };
}

export function blendYaw(from: number, to: number, amount: number) {
    return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;
}

export function walkWinterAnimal(actor: Group, walk: WinterWalk, age: number) {
    const { points, duration, returnDuration, look, species, pause, heading } =
        walk;
    const count = points.length - 1;
    const deer = species === 'WinterRoeDeer';
    const stoat = species === 'WinterStoat';
    const lead = stoat ? 1.8 : 0.85;
    const t = (age % (lead + duration + pause + returnDuration + 1.6)) - lead;
    const back = t > duration + pause - 0.55;
    const travel = back ? t - duration - pause : t;
    const length = back ? returnDuration : duration;
    const step = count ? count * MathUtils.clamp(travel / length, 0, 1) : 0;
    const progress = back ? count - step : step;
    const index = Math.max(0, Math.min(count - 1, Math.floor(progress)));
    const start = points[index],
        end = points[index + 1] ?? start;
    actor.position.lerpVectors(start, end, progress - index);
    const turn = (i: number) =>
        Math.atan2(
            points[i + 1].x - points[i].x,
            points[i + 1].z - points[i].z,
        ) + (back ? Math.PI : 0);
    let yaw = count ? turn(index) : look;
    if (count) {
        if (progress - index < 0.24 && index > 0)
            yaw = blendYaw(
                turn(index - 1),
                yaw,
                MathUtils.smoothstep(progress - index, -0.24, 0.24),
            );
        if (progress - index > 0.76 && index < count - 1)
            yaw = blendYaw(
                yaw,
                turn(index + 1),
                MathUtils.smoothstep(progress - index, 0.76, 1.24),
            );
        yaw = blendYaw(
            back ? look : heading,
            yaw,
            MathUtils.smoothstep(travel, -0.55, 0),
        );
        yaw = blendYaw(
            yaw,
            back ? heading : look,
            MathUtils.smoothstep(travel, length, length + 0.5),
        );
    }
    actor.rotation.set(0, yaw, 0);
    const moving = travel >= 0 && travel < length;
    const bound = deer && back && moving ? Math.sin(Math.PI * (step % 1)) : 0;
    const rest =
        MathUtils.smoothstep(t - duration, 0.4, 1.15) *
        (1 - MathUtils.smoothstep(t - duration, pause - 1.3, pause - 0.58));
    actor.position.y += bound * 0.23;
    if (stoat) {
        // Tuck in at the edge of cover. Keep the nose inside the supported
        // cell and let the rig fold its legs without flattening the tail.
        actor.position.x += 0.074 * rest * Math.sin(look);
        actor.position.z += 0.074 * rest * Math.cos(look);
    }
    return {
        stride:
            step *
            Math.PI *
            (species === 'WinterFox' ? 1 / 0.22 : stoat ? 5 : 3),
        moving,
        bound,
        rest,
    };
}
