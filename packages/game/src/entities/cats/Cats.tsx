import type { BlockData } from '@gredice/client';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnimationAction, Group, Material } from 'three';
import { MathUtils, type Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { isDraggedClick } from '../../controls/deferredClick';
import { useGameFlags } from '../../GameFlagsContext';
import { useBlockData } from '../../hooks/useBlockData';
import { useWeatherNow } from '../../hooks/useWeatherNow';
import {
    useSceneFrameElapsedTimeReader,
    useSceneTimeInvalidation,
} from '../../scene/SceneTime';
import type { Block } from '../../types/Block';
import type { Stack } from '../../types/Stack';
import {
    type AnimalDebugEntry,
    type AnimalPresenceEntry,
    type GameState,
    useGameState,
    useGameStateStore,
} from '../../useGameState';
import { getStackHeight } from '../../utils/getStackHeight';
import { useGameGLTF } from '../../utils/useGameGLTF';
import { useActorGroundingShadow } from '../animals/ActorGroundingShadows';
import {
    ActorSpeechBubble,
    useActorHoverSpeech,
} from '../animals/ActorSpeechBubble';
import {
    type AnimalDebugPathPoint,
    AnimalPathDebugIndicator,
    AnimalTargetDebugMarker,
} from '../animals/AnimalDebugIndicators';
import { AnimalPetHearts } from '../animals/AnimalPetHearts';
import { configureActorMeshShadows } from '../animals/actorMeshShadows';
import { catSpeechMessages } from '../animals/actorSpeechMessages';
import {
    animalAvatarFollowRepathSeconds,
    animalAvatarFollowSeconds,
    getAnimalAvatarFollowPosition,
    isFreshGardenAvatarPresence,
} from '../animals/animalAvatarFollowing';
import {
    type AnimalMovementSurface,
    canAnimalSettleAt,
    createAnimalBlockedCells,
    createAnimalMovementSurfaces,
    getAnimalMovementYAt,
    isAnimalGroundBlockName,
    isAnimalSwimmingAt,
    isAnimalWaterBlockName,
} from '../animals/animalMovementTerrain';
import {
    animalPresencePosition,
    animalPresenceUpdateIntervalSeconds,
    freshAnimalPresences,
    groundBirdEntries,
} from '../animals/animalPresence';
import { initializeAnimalAtHome } from '../animals/animalRuntimeLifecycle';
import {
    useFaunaFrame,
    useFaunaRenderFrame,
} from '../animals/FaunaRuntimeProvider';
import { rigidFaunaDetails } from '../animals/rigidFaunaBatches';
import { useFaunaActorCulling } from '../animals/useFaunaActorCulling';
import { useFaunaAnimations } from '../animals/useFaunaAnimations';
import { requestPathfinding } from '../pathfinding/pathfindingClient';
import { usePathfindingTask } from '../pathfinding/usePathfinding';
import {
    type CatBehavior,
    type CatWeather,
    getCatActivityRange,
    getCatDwellSeconds,
    isCatNight,
    pickCatBehavior,
    shouldCatSeekCover,
} from './catBehavior';
import type {
    CatPathCell,
    CatPathResult,
    CatPathSurface,
} from './catPathfinding';

type CatWeatherOverride = Partial<NonNullable<GameState['weather']>>;

type CatTarget = {
    id: string;
    behavior: CatBehavior;
    facingYaw?: number;
    lookAtPosition?: Vector3;
    position: Vector3;
    walkPosition?: Vector3;
};

type CatGroundSurface = AnimalMovementSurface;

type CatHabitat = {
    id: string;
    blockedCells: CatPathCell[];
    covers: CatTarget[];
    groundSurfaces: CatGroundSurface[];
    lowEntities: CatTarget[];
    pillow: CatTarget;
    roamAnchors: CatTarget[];
    seed: number;
};

type MovingCatState = {
    phase: 'moving';
    duration: number;
    from: Vector3;
    groundSurfaces: CatGroundSurface[];
    path: Vector3[];
    pathDistance: number;
    pathfinding: CatPathResult;
    startedAt: number;
    target: CatTarget;
    to: Vector3;
};

type SettledCatState = {
    phase: 'settled';
    dwellUntil: number;
    target: CatTarget;
};

type CatRuntimeState = MovingCatState | SettledCatState;

type CatAnimationName =
    | 'Cat_Idle'
    | 'Cat_Walk'
    | 'Cat_LyingIdle'
    | 'Cat_PreyWatch';

const catDebugBehaviors = [
    'pillow',
    'roam',
    'cover',
    'low-entity',
    'stalk-bird',
    'interact-dog',
] satisfies CatBehavior[];

const clearCatWeather = {
    cloudy: 0,
    foggy: 0,
    rainy: 0,
    snowy: 0,
    thundery: 0,
    windSpeed: 0,
} satisfies CatWeather;

// Keeps the party-toy cat no taller than the dog. Its head and ear top (0.40
// game units) matches the cat before the redesign, whose raised tail stood
// 0.10 above its ears, so by extent it is 19% lower; with its compact body it
// is also 22% shorter. Both are recorded exceptions to the 10% size rule
// (GAME_ART.md, "Animals"). The heart and speech-bubble heights, swim depth,
// gait cycle, walk bob and resting bob are in world units and scale with it,
// and so does the walk clip's playback ceiling, which is set against the gait
// cycle.
const catScale = 0.33;
const catPetHeartsOffsetY = 0.566;
const catSpeechBubbleOffsetY = 0.723;
const catGroundLift = 0.02;
const catPillowSurfaceYOffset = 0.24;
const catSwimDepth = 0.094;
const catWalkSpeedBlocksPerSecond = 0.75;
const catWalkCycleDistance = 0.71;
const catWalkAnimationFallbackDuration = 4 / 3;
const catWalkAnimationMinTimeScale = 0.25;
// 1.45 x 0.9 / 0.71: the walk clip keeps up with the cat up to the same speed
// (0.98 blocks per second, trips up to 8.3 blocks) as before the gait cycle
// shrank with the scale; past it the clip clamps and the walk bob runs ahead.
const catWalkAnimationMaxTimeScale = 1.84;
const catWalkBodyBobHeight = 0.0094;
// The breathing bob on the pillow or under cover: 0.006 x 0.33 / 0.42.
const catRestBobHeight = 0.0047;
const catWalkTurnDamping = 7.5;
const catIdleTurnDamping = 8.5;
const catWalkLookAheadProgress = 0.05;
const fullTurn = Math.PI * 2;
// Albedo of a cool slate that shows at value 0.56 and 0.64 on a sunlit face,
// the darkest the palette allows (GAME_ART.md); kept in step with Cat.glb.
const catDarkFurColor = '#454a59';
const catSoftDarkFurColor = '#4e5363';

const catPillowBlockNames = new Set(['CatPillow', 'Cat_Pillow']);
const treeBlockNames = new Set(['Tree', 'Pine', 'PineAdvent']);

const lowEntityYOffsets: Record<string, number> = {
    BaleHey: 0.5,
    Bucket: 0.56,
    Bush: 0.5,
    Composter: 0.62,
    DesertStoneMedium: 0.35,
    DesertStoneSmall: 0.22,
    PotBulbousNeck: 0.51,
    PotHourglass: 0.47,
    PotLowBowl: 0.26,
    PotNarrowFootBowl: 0.39,
    PotRoundedBowl: 0.43,
    PotSquatRidged: 0.42,
    PotStraightShortTub: 0.4,
    PotTallSlenderCone: 0.62,
    PotTallTapered: 0.54,
    PotWideLippedCup: 0.49,
    StoneMedium: 0.35,
    StoneSmall: 0.22,
    Stool: 0.42,
};

function hashString(value: string) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function createRandom(seed: number) {
    let state = seed >>> 0;
    return () => {
        state += 0x6d2b79f5;
        let result = state;
        result = Math.imul(result ^ (result >>> 15), result | 1);
        result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
        return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
    };
}

function horizontalDistance(left: Vector3, right: Vector3) {
    return Math.hypot(left.x - right.x, left.z - right.z);
}

function getCatGroundYFromHeight(height: number) {
    return height > 0 ? height + catGroundLift : 0;
}

function getCatWalkYAt(
    position: Pick<Vector3, 'x' | 'z'>,
    groundSurfaces: CatGroundSurface[],
) {
    return getAnimalMovementYAt(position, groundSurfaces);
}

function getTargetWalkPosition(target: CatTarget) {
    return (target.walkPosition ?? target.position).clone();
}

function candidatesInRange<T extends { position: Vector3 }>(
    candidates: T[],
    home: CatTarget,
    range: number,
) {
    return candidates.filter(
        (candidate) =>
            horizontalDistance(candidate.position, home.position) <= range,
    );
}

function pickCandidate<T>(candidates: T[], random: () => number) {
    if (candidates.length <= 0) {
        return null;
    }

    return candidates[Math.floor(random() * candidates.length)] ?? null;
}

function blockRotationToYaw(rotation: number) {
    return rotation * (Math.PI / 2) + Math.PI;
}

function isCatPillowBlockName(name: string) {
    return catPillowBlockNames.has(name);
}

function isTreeBlockName(name: string) {
    return treeBlockNames.has(name);
}

function getBlockHeight(
    blockData: BlockData[] | null | undefined,
    blockName: string,
) {
    return (
        blockData?.find((entity) => entity.information.name === blockName)
            ?.attributes.height ?? null
    );
}

function getLowEntityYOffset(
    blockData: BlockData[] | null | undefined,
    blockName: string,
) {
    const configuredOffset = lowEntityYOffsets[blockName];
    if (configuredOffset !== undefined) {
        return configuredOffset;
    }

    const blockHeight = getBlockHeight(blockData, blockName);
    if (blockHeight !== null && blockHeight >= 0.18 && blockHeight <= 0.68) {
        return blockHeight;
    }

    return null;
}

function targetForPillowBlock({
    block,
    blockData,
    stack,
}: {
    block: Block;
    blockData: BlockData[] | null | undefined;
    stack: Stack;
}) {
    const stackHeight = getStackHeight(blockData, stack, block);
    const pillowSurfaceHeight = Math.min(
        getBlockHeight(blockData, block.name) ?? catPillowSurfaceYOffset,
        catPillowSurfaceYOffset,
    );

    return {
        behavior: 'pillow',
        facingYaw: blockRotationToYaw(block.rotation),
        id: `pillow-${block.id}`,
        position: new Vector3(
            stack.position.x,
            stackHeight + pillowSurfaceHeight + catGroundLift,
            stack.position.z,
        ),
        walkPosition: new Vector3(
            stack.position.x,
            getCatGroundYFromHeight(stackHeight),
            stack.position.z,
        ),
    } satisfies CatTarget;
}

function targetForGroundStack(
    stack: Stack,
    blockData: BlockData[] | null | undefined,
) {
    const position = new Vector3(
        stack.position.x,
        getCatGroundYFromHeight(getStackHeight(blockData, stack)),
        stack.position.z,
    );

    return {
        behavior: 'roam',
        id: `roam-${stack.position.x}-${stack.position.z}`,
        position,
        walkPosition: position.clone(),
    } satisfies CatTarget;
}

function targetForCoverBlock({
    block,
    blockData,
    stack,
}: {
    block: Block;
    blockData: BlockData[] | null | undefined;
    stack: Stack;
}) {
    const seed = hashString(block.id);
    const angle = (seed / 4294967296) * fullTurn;
    const radius = 0.26 + ((seed >>> 5) % 9) * 0.012;
    const x = stack.position.x + Math.cos(angle) * radius;
    const z = stack.position.z + Math.sin(angle) * radius;
    const y = getCatGroundYFromHeight(getStackHeight(blockData, stack, block));
    const position = new Vector3(x, y, z);

    return {
        behavior: 'cover',
        facingYaw: Math.atan2(stack.position.x - x, stack.position.z - z),
        id: `cover-${block.id}`,
        position,
        walkPosition: position.clone(),
    } satisfies CatTarget;
}

function targetForLowEntityBlock({
    block,
    blockData,
    stack,
    yOffset,
}: {
    block: Block;
    blockData: BlockData[] | null | undefined;
    stack: Stack;
    yOffset: number;
}) {
    const stackHeight = getStackHeight(blockData, stack, block);

    return {
        behavior: 'low-entity',
        facingYaw: blockRotationToYaw(block.rotation),
        id: `low-entity-${block.id}`,
        position: new Vector3(
            stack.position.x,
            stackHeight + yOffset + catGroundLift,
            stack.position.z,
        ),
        walkPosition: new Vector3(
            stack.position.x,
            getCatGroundYFromHeight(stackHeight),
            stack.position.z,
        ),
    } satisfies CatTarget;
}

function createCatHabitats(
    stacks: Stack[] | undefined,
    blockData: BlockData[] | null | undefined,
) {
    const blockedCells = createAnimalBlockedCells(stacks);
    const groundSurfaces = createAnimalMovementSurfaces({
        blockData,
        groundLift: catGroundLift,
        stacks,
        swimDepth: catSwimDepth,
    });
    const pillows: CatTarget[] = [];
    const covers: CatTarget[] = [];
    const lowEntities: CatTarget[] = [];
    const roamAnchors: CatTarget[] = [];

    for (const stack of stacks ?? []) {
        for (const block of stack.blocks) {
            if (isCatPillowBlockName(block.name)) {
                pillows.push(targetForPillowBlock({ block, blockData, stack }));
            }
        }

        const topBlock = stack.blocks.at(-1);
        if (!topBlock) {
            continue;
        }

        if (isTreeBlockName(topBlock.name)) {
            covers.push(
                targetForCoverBlock({ block: topBlock, blockData, stack }),
            );
            continue;
        }

        if (
            stack.blocks.length === 1 &&
            isAnimalGroundBlockName(topBlock.name)
        ) {
            roamAnchors.push(targetForGroundStack(stack, blockData));
            continue;
        }

        if (
            !isCatPillowBlockName(topBlock.name) &&
            !isAnimalGroundBlockName(topBlock.name) &&
            !isAnimalWaterBlockName(topBlock.name)
        ) {
            const yOffset = getLowEntityYOffset(blockData, topBlock.name);
            if (yOffset !== null) {
                lowEntities.push(
                    targetForLowEntityBlock({
                        block: topBlock,
                        blockData,
                        stack,
                        yOffset,
                    }),
                );
            }
        }
    }

    return pillows.map((pillow) => ({
        id: `cat-${pillow.id}`,
        blockedCells,
        covers,
        groundSurfaces,
        lowEntities,
        pillow,
        roamAnchors,
        seed: hashString(pillow.id),
    }));
}

function movementDuration(distance: number) {
    return MathUtils.clamp(distance / catWalkSpeedBlocksPerSecond, 0.9, 8.5);
}

function movingCatHorizontalSpeed(runtime: MovingCatState) {
    if (runtime.duration <= 0) {
        return 0;
    }

    return runtime.pathDistance / runtime.duration;
}

function pathHorizontalDistance(path: Vector3[]) {
    let distance = 0;
    for (let index = 1; index < path.length; index += 1) {
        const previous = path[index - 1];
        const current = path[index];
        if (!previous || !current) {
            continue;
        }
        distance += horizontalDistance(previous, current);
    }
    return distance;
}

function vectorFromPathPoint(point: CatPathSurface) {
    return new Vector3(point.x, point.y, point.z);
}

function vectorPathFromResult(pathfinding: CatPathResult) {
    return pathfinding.points.map(vectorFromPathPoint);
}

function pathPositionAtDistance(path: Vector3[], distance: number) {
    if (path.length <= 0) {
        return new Vector3();
    }

    const firstPoint = path[0];
    if (!firstPoint || distance <= 0) {
        return firstPoint?.clone() ?? new Vector3();
    }

    let remainingDistance = distance;
    for (let index = 1; index < path.length; index += 1) {
        const from = path[index - 1];
        const to = path[index];
        if (!from || !to) {
            continue;
        }

        const segmentDistance = horizontalDistance(from, to);
        if (segmentDistance <= 0.0001) {
            continue;
        }

        if (remainingDistance <= segmentDistance) {
            return from.clone().lerp(to, remainingDistance / segmentDistance);
        }

        remainingDistance -= segmentDistance;
    }

    return path[path.length - 1]?.clone() ?? new Vector3();
}

function catWalkAnimationTimeScale(
    runtime: CatRuntimeState | null,
    action: AnimationAction | null | undefined,
) {
    if (runtime?.phase !== 'moving') {
        return 1;
    }

    const clipDuration =
        action?.getClip().duration ?? catWalkAnimationFallbackDuration;
    const speed = movingCatHorizontalSpeed(runtime);

    return MathUtils.clamp(
        (speed * clipDuration) / catWalkCycleDistance,
        catWalkAnimationMinTimeScale,
        catWalkAnimationMaxTimeScale,
    );
}

function faceYaw(
    group: Group,
    targetYaw: number,
    delta: number,
    turnDamping = catIdleTurnDamping,
) {
    const difference =
        MathUtils.euclideanModulo(
            targetYaw - group.rotation.y + Math.PI,
            fullTurn,
        ) - Math.PI;
    const turnAmount = 1 - Math.exp(-turnDamping * delta);
    group.rotation.y += difference * turnAmount;
}

function facePosition(
    group: Group,
    target: Vector3,
    delta: number,
    turnDamping = catIdleTurnDamping,
) {
    const directionX = target.x - group.position.x;
    const directionZ = target.z - group.position.z;
    if (Math.hypot(directionX, directionZ) <= 0.001) {
        return;
    }

    faceYaw(group, Math.atan2(directionX, directionZ), delta, turnDamping);
}

function createRoamTarget({
    habitat,
    random,
    range,
}: {
    habitat: CatHabitat;
    random: () => number;
    range: number;
}) {
    const anchors = candidatesInRange(
        habitat.roamAnchors,
        habitat.pillow,
        range,
    );
    const anchor = pickCandidate(anchors, random) ?? habitat.pillow;
    const anchorWalkPosition = getTargetWalkPosition(anchor);
    const radius = anchor === habitat.pillow ? 0.28 : 0.16 + random() * 0.18;
    const angle = random() * fullTurn;
    const position = new Vector3(
        anchorWalkPosition.x + Math.cos(angle) * radius,
        anchorWalkPosition.y,
        anchorWalkPosition.z + Math.sin(angle) * radius,
    );
    if (!canAnimalSettleAt(position, habitat.groundSurfaces)) {
        position.copy(anchorWalkPosition);
    }

    return {
        behavior: 'roam',
        facingYaw: angle,
        id: `roam-${anchor.id}-${Math.round(angle * 1000)}`,
        position,
        walkPosition: position.clone(),
    } satisfies CatTarget;
}

function getGroundBirdTargets({
    birdGroundEntries,
    habitat,
    range,
}: {
    birdGroundEntries: AnimalDebugEntry[];
    habitat: CatHabitat;
    range: number;
}) {
    return birdGroundEntries.filter((entry) => {
        const position = new Vector3(
            entry.position.x,
            entry.position.y,
            entry.position.z,
        );
        return horizontalDistance(position, habitat.pillow.position) <= range;
    });
}

function createStalkBirdTarget({
    birdGroundTargets,
    habitat,
    random,
}: {
    birdGroundTargets: AnimalDebugEntry[];
    habitat: CatHabitat;
    random: () => number;
}) {
    const targetBird = pickCandidate(birdGroundTargets, random);
    if (!targetBird) {
        return null;
    }

    const birdPosition = new Vector3(
        targetBird.position.x,
        targetBird.position.y,
        targetBird.position.z,
    );
    const approach = habitat.pillow.position.clone().sub(birdPosition);
    if (approach.lengthSq() <= 0.001) {
        const angle = random() * fullTurn;
        approach.set(Math.cos(angle), 0, Math.sin(angle));
    }
    approach.y = 0;
    approach.setLength(0.5 + random() * 0.18);

    const position = birdPosition.clone().add(approach);
    position.y = getCatWalkYAt(position, habitat.groundSurfaces);
    if (!canAnimalSettleAt(position, habitat.groundSurfaces)) {
        return null;
    }

    return {
        behavior: 'stalk-bird',
        facingYaw: Math.atan2(
            birdPosition.x - position.x,
            birdPosition.z - position.z,
        ),
        id: `stalk-bird-${targetBird.id}`,
        lookAtPosition: birdPosition,
        position,
        walkPosition: position.clone(),
    } satisfies CatTarget;
}

function getDogInteractionTargets({
    dogPresenceEntries,
    habitat,
    now,
    range,
}: {
    dogPresenceEntries: readonly AnimalPresenceEntry[];
    habitat: CatHabitat;
    now: number;
    range: number;
}) {
    return freshAnimalPresences({
        entries: dogPresenceEntries,
        now,
        species: 'Dog',
    }).filter(
        (entry) =>
            horizontalDistance(
                animalPresencePosition(entry),
                habitat.pillow.position,
            ) <= range,
    );
}

function createInteractDogTarget({
    dogInteractionTargets,
    habitat,
    random,
}: {
    dogInteractionTargets: AnimalPresenceEntry[];
    habitat: CatHabitat;
    random: () => number;
}) {
    const targetDog = pickCandidate(dogInteractionTargets, random);
    if (!targetDog) {
        return null;
    }

    const dogPosition = animalPresencePosition(targetDog);
    const approach = habitat.pillow.position.clone().sub(dogPosition);
    if (approach.lengthSq() <= 0.001) {
        const angle = random() * fullTurn;
        approach.set(Math.cos(angle), 0, Math.sin(angle));
    }
    approach.y = 0;
    approach.setLength(0.72 + random() * 0.22);

    const position = dogPosition.clone().add(approach);
    position.y = getCatWalkYAt(position, habitat.groundSurfaces);
    if (!canAnimalSettleAt(position, habitat.groundSurfaces)) {
        return null;
    }

    return {
        behavior: 'interact-dog',
        facingYaw: Math.atan2(
            dogPosition.x - position.x,
            dogPosition.z - position.z,
        ),
        id: `interact-dog-${targetDog.id}`,
        lookAtPosition: dogPosition,
        position,
        walkPosition: position.clone(),
    } satisfies CatTarget;
}

function chooseNextTarget({
    birdGroundEntries,
    dogPresenceEntries,
    habitat,
    now,
    random,
    timeOfDay,
    weather,
}: {
    birdGroundEntries: AnimalDebugEntry[];
    dogPresenceEntries: readonly AnimalPresenceEntry[];
    habitat: CatHabitat;
    now: number;
    random: () => number;
    timeOfDay: number;
    weather: CatWeather | null | undefined;
}) {
    const range = getCatActivityRange(timeOfDay, weather);
    const covers = candidatesInRange(habitat.covers, habitat.pillow, range);
    const lowEntities = candidatesInRange(
        habitat.lowEntities,
        habitat.pillow,
        range,
    );
    const roamAnchors = candidatesInRange(
        habitat.roamAnchors,
        habitat.pillow,
        range,
    );
    const birdGroundTargets = getGroundBirdTargets({
        birdGroundEntries,
        habitat,
        range,
    });
    const dogInteractionTargets = getDogInteractionTargets({
        dogPresenceEntries,
        habitat,
        now,
        range,
    });
    const behavior = pickCatBehavior({
        availability: {
            cover: covers.length > 0,
            'low-entity': lowEntities.length > 0,
            roam: roamAnchors.length > 0,
            'stalk-bird': birdGroundTargets.length > 0,
            'interact-dog': dogInteractionTargets.length > 0,
        },
        random,
        timeOfDay,
        weather,
    });

    if (behavior === 'cover') {
        return pickCandidate(covers, random) ?? habitat.pillow;
    }

    if (behavior === 'stalk-bird') {
        return (
            createStalkBirdTarget({ birdGroundTargets, habitat, random }) ??
            habitat.pillow
        );
    }

    if (behavior === 'interact-dog') {
        return (
            createInteractDogTarget({
                dogInteractionTargets,
                habitat,
                random,
            }) ?? habitat.pillow
        );
    }

    if (behavior === 'low-entity') {
        return pickCandidate(lowEntities, random) ?? habitat.pillow;
    }

    if (behavior === 'roam') {
        return createRoamTarget({ habitat, random, range });
    }

    return habitat.pillow;
}

function chooseManualNextTarget({
    birdGroundEntries,
    currentTarget,
    dogPresenceEntries,
    habitat,
    now,
    random,
    timeOfDay,
    weather,
}: {
    birdGroundEntries: AnimalDebugEntry[];
    currentTarget: CatTarget;
    dogPresenceEntries: readonly AnimalPresenceEntry[];
    habitat: CatHabitat;
    now: number;
    random: () => number;
    timeOfDay: number;
    weather: CatWeather | null | undefined;
}) {
    const target = chooseNextTarget({
        birdGroundEntries,
        dogPresenceEntries,
        habitat,
        now,
        random,
        timeOfDay,
        weather,
    });
    const canManuallyReturnToPillow =
        isCatNight(timeOfDay) || shouldCatSeekCover(timeOfDay, weather);

    if (
        (target.id !== currentTarget.id ||
            target.behavior !== currentTarget.behavior) &&
        (target.behavior !== 'pillow' || canManuallyReturnToPillow)
    ) {
        return target;
    }

    const range = getCatActivityRange(timeOfDay, weather);
    const covers = candidatesInRange(habitat.covers, habitat.pillow, range);
    const lowEntities = candidatesInRange(
        habitat.lowEntities,
        habitat.pillow,
        range,
    );
    const roamAnchors = candidatesInRange(
        habitat.roamAnchors,
        habitat.pillow,
        range,
    );
    const birdGroundTargets = getGroundBirdTargets({
        birdGroundEntries,
        habitat,
        range,
    });
    const dogInteractionTargets = getDogInteractionTargets({
        dogPresenceEntries,
        habitat,
        now,
        range,
    });
    const alternatives: CatTarget[] = [];

    if (currentTarget.behavior !== 'roam' && roamAnchors.length > 0) {
        alternatives.push(createRoamTarget({ habitat, random, range }));
    }

    if (currentTarget.behavior !== 'cover') {
        alternatives.push(...covers);
    }

    if (currentTarget.behavior !== 'stalk-bird') {
        const stalkTarget = createStalkBirdTarget({
            birdGroundTargets,
            habitat,
            random,
        });
        if (stalkTarget) {
            alternatives.push(stalkTarget);
        }
    }

    if (currentTarget.behavior !== 'interact-dog') {
        const interactTarget = createInteractDogTarget({
            dogInteractionTargets,
            habitat,
            random,
        });
        if (interactTarget) {
            alternatives.push(interactTarget);
        }
    }

    if (currentTarget.behavior !== 'low-entity') {
        alternatives.push(...lowEntities);
    }

    if (currentTarget.behavior !== 'pillow' && canManuallyReturnToPillow) {
        alternatives.push(habitat.pillow);
    }

    return pickCandidate(alternatives, random) ?? target;
}

function chooseDebugTarget({
    behavior,
    birdGroundEntries,
    dogPresenceEntries,
    habitat,
    now,
    random,
    timeOfDay,
    weather,
}: {
    behavior: string;
    birdGroundEntries: AnimalDebugEntry[];
    dogPresenceEntries: readonly AnimalPresenceEntry[];
    habitat: CatHabitat;
    now: number;
    random: () => number;
    timeOfDay: number;
    weather: CatWeather | null | undefined;
}) {
    const range = getCatActivityRange(timeOfDay, weather);

    if (behavior === 'pillow') {
        return habitat.pillow;
    }

    if (behavior === 'roam') {
        return createRoamTarget({ habitat, random, range });
    }

    if (behavior === 'cover') {
        return (
            pickCandidate(
                candidatesInRange(habitat.covers, habitat.pillow, range),
                random,
            ) ?? habitat.pillow
        );
    }

    if (behavior === 'low-entity') {
        return (
            pickCandidate(
                candidatesInRange(habitat.lowEntities, habitat.pillow, range),
                random,
            ) ?? habitat.pillow
        );
    }

    if (behavior === 'stalk-bird') {
        return (
            createStalkBirdTarget({
                birdGroundTargets: getGroundBirdTargets({
                    birdGroundEntries,
                    habitat,
                    range,
                }),
                habitat,
                random,
            }) ?? habitat.pillow
        );
    }

    if (behavior === 'interact-dog') {
        return (
            createInteractDogTarget({
                dogInteractionTargets: getDogInteractionTargets({
                    dogPresenceEntries,
                    habitat,
                    now,
                    range,
                }),
                habitat,
                random,
            }) ?? habitat.pillow
        );
    }

    return null;
}

async function makeMovingState({
    blockedCells,
    from,
    fromTarget,
    groundSurfaces,
    signal,
    priority,
    target,
}: {
    blockedCells?: CatPathCell[];
    from: Vector3;
    fromTarget?: CatTarget;
    groundSurfaces?: CatGroundSurface[];
    signal: AbortSignal;
    priority: 'background' | 'interaction';
    target: CatTarget;
}) {
    const walkFrom = fromTarget
        ? getTargetWalkPosition(fromTarget)
        : from.clone();
    const walkTo = getTargetWalkPosition(target);
    const resolvedGroundSurfaces = groundSurfaces ?? [];
    if (groundSurfaces) {
        walkFrom.y = getCatWalkYAt(walkFrom, groundSurfaces);
        walkTo.y = getCatWalkYAt(walkTo, groundSurfaces);
    }

    const pathfinding = await requestPathfinding(
        'cat',
        {
            allowBlockedTarget:
                target.behavior === 'pillow' ||
                target.behavior === 'cover' ||
                target.behavior === 'low-entity',
            blockedCells: blockedCells ?? [],
            from: walkFrom,
            surfaces: resolvedGroundSurfaces,
            to: walkTo,
        },
        signal,
        priority,
    );
    if (!pathfinding || pathfinding.status === 'unreachable') {
        return null;
    }

    const path = vectorPathFromResult(pathfinding);
    const pathDistance = Math.max(
        pathfinding.distance,
        pathHorizontalDistance(path),
    );

    return {
        phase: 'moving',
        duration: movementDuration(pathDistance),
        from: walkFrom,
        groundSurfaces: resolvedGroundSurfaces,
        path,
        pathDistance,
        pathfinding,
        startedAt: 0,
        target,
        to: walkTo,
    } satisfies MovingCatState;
}

function movingPositionAt(runtime: MovingCatState, progress: number) {
    const walkDistance = runtime.pathDistance * progress;
    const position = pathPositionAtDistance(runtime.path, walkDistance);
    const walkPhase = (walkDistance / catWalkCycleDistance) * fullTurn;

    position.y = getCatWalkYAt(position, runtime.groundSurfaces);
    position.y += Math.max(0, Math.sin(walkPhase * 2)) * catWalkBodyBobHeight;

    return position;
}

function makeSettledState({
    now,
    random,
    target,
    timeOfDay,
    weather,
}: {
    now: number;
    random: () => number;
    target: CatTarget;
    timeOfDay: number;
    weather: CatWeather | null | undefined;
}) {
    return {
        phase: 'settled',
        dwellUntil:
            now +
            getCatDwellSeconds({
                behavior: target.behavior,
                random,
                timeOfDay,
                weather,
            }),
        target,
    } satisfies SettledCatState;
}

function getCatAnimationName(runtime: CatRuntimeState): CatAnimationName {
    if (runtime.phase === 'moving') {
        return 'Cat_Walk';
    }

    if (
        runtime.target.behavior === 'pillow' ||
        runtime.target.behavior === 'cover'
    ) {
        return 'Cat_LyingIdle';
    }

    if (runtime.target.behavior === 'stalk-bird') {
        return 'Cat_PreyWatch';
    }

    return 'Cat_Idle';
}

function getCatDebugActivity(runtime: CatRuntimeState, swimming: boolean) {
    if (runtime.phase === 'moving') {
        if (swimming) {
            return `swimming to ${runtime.target.behavior}`;
        }

        return `walking to ${runtime.target.behavior}`;
    }

    if (runtime.target.behavior === 'pillow') {
        return 'napping on pillow';
    }

    if (runtime.target.behavior === 'cover') {
        return 'resting under cover';
    }

    if (runtime.target.behavior === 'stalk-bird') {
        return 'watching ground birds';
    }

    if (runtime.target.behavior === 'interact-dog') {
        return 'watching dog';
    }

    if (runtime.target.behavior === 'low-entity') {
        return 'perched on block';
    }

    return 'roaming';
}

function roundCatDebugCoordinate(value: number) {
    return Math.round(value * 100) / 100;
}

function roundCatDebugPoint(point: Vector3) {
    return {
        x: roundCatDebugCoordinate(point.x),
        y: roundCatDebugCoordinate(point.y),
        z: roundCatDebugCoordinate(point.z),
    };
}

function catDebugPathPoint(point: Vector3) {
    return [
        roundCatDebugCoordinate(point.x),
        roundCatDebugCoordinate(point.y),
        roundCatDebugCoordinate(point.z),
    ] satisfies AnimalDebugPathPoint;
}

function catDebugPathKey(path: Vector3[]) {
    return path.map((point) => catDebugPathPoint(point).join(':')).join('|');
}

function nextPathWaypoint(runtime: MovingCatState, position: Vector3) {
    return (
        runtime.path.find(
            (point) => horizontalDistance(point, position) > 0.12,
        ) ?? runtime.to
    );
}

function createCatDebugEntry({
    group,
    habitat,
    now,
    runtime,
}: {
    group: Group;
    habitat: CatHabitat;
    now: number;
    runtime: CatRuntimeState;
}): AnimalDebugEntry {
    return {
        id: habitat.id,
        species: 'Cat',
        label: habitat.pillow.id.replace(/^pillow-/, ''),
        phase: runtime.phase,
        behavior: runtime.target.behavior,
        activity: getCatDebugActivity(
            runtime,
            isAnimalSwimmingAt(group.position, habitat.groundSurfaces),
        ),
        targetId: runtime.target.id,
        debugBehaviors: catDebugBehaviors,
        pathfinding:
            runtime.phase === 'moving'
                ? {
                      blockedCellCount: runtime.pathfinding.blockedCellCount,
                      distance: roundCatDebugCoordinate(runtime.pathDistance),
                      nextWaypoint: roundCatDebugPoint(
                          nextPathWaypoint(runtime, group.position),
                      ),
                      status: runtime.pathfinding.status,
                      targetCell: runtime.pathfinding.targetCell,
                      visitedCellCount: runtime.pathfinding.visitedCellCount,
                      waypointCount: runtime.path.length,
                  }
                : undefined,
        position: roundCatDebugPoint(group.position),
        updatedAt: now,
    };
}

function getCatMaterialTint(materialName: string) {
    if (materialName.includes('Material.Cat.BlackFurSoft')) {
        return catSoftDarkFurColor;
    }

    if (materialName.includes('Material.Cat.BlackFur')) {
        return catDarkFurColor;
    }

    return null;
}

function cloneCatMaterial(material: Material) {
    const clone = material.clone();
    const tint = getCatMaterialTint(material.name);

    if (tint && clone instanceof MeshStandardMaterial) {
        clone.color.set(tint);
        clone.metalness = 0;
        clone.roughness = Math.max(clone.roughness, 0.82);
    }

    return clone;
}

function prepareCatMesh(object: Mesh) {
    object.frustumCulled = false;
    object.receiveShadow = true;
    object.material = Array.isArray(object.material)
        ? object.material.map(cloneCatMaterial)
        : cloneCatMaterial(object.material);
}

function Cat({
    habitat,
    weather,
}: {
    habitat: CatHabitat;
    weather: CatWeather | null | undefined;
}) {
    const gltf = useGameGLTF('Cat');
    const { enableDebugHudFlag = false } = useGameFlags();
    const readFrameElapsedSeconds = useSceneFrameElapsedTimeReader();
    const gameStateStore = useGameStateStore();
    const groupRef = useRef<Group>(null);
    const targetDebugRef = useRef<Group>(null);
    const randomRef = useRef(createRandom(habitat.seed));
    const runtimeRef = useRef<CatRuntimeState | null>(null);
    const pathTask = usePathfindingTask(habitat);
    const lastAnimalDebugUpdateRef = useRef(0);
    const lastAnimalPresenceUpdateRef = useRef(0);
    const lastDebugCommandSequenceRef = useRef(0);
    const lastPetRequestSequenceRef = useRef(0);
    const followAvatarUntilRef = useRef(Number.NEGATIVE_INFINITY);
    const nextFollowAvatarRepathAtRef = useRef(Number.NEGATIVE_INFINITY);
    const pathDebugKeyRef = useRef('');
    const activeAnimationRef = useRef<CatAnimationName>('Cat_LyingIdle');
    const [activeAnimation, setActiveAnimation] =
        useState<CatAnimationName>('Cat_LyingIdle');
    const [pathDebugPoints, setPathDebugPoints] = useState<
        AnimalDebugPathPoint[]
    >([]);
    const { message: speechMessage, showMessage: showSpeechMessage } =
        useActorHoverSpeech(catSpeechMessages);
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const animalPathfindingDebugVisible = useGameState(
        (state) => state.animalPathfindingDebugVisible,
    );
    const animalTargetsDebugVisible = useGameState(
        (state) => state.animalTargetsDebugVisible,
    );
    const animalDebugCommand = useGameState(
        (state) => state.animalDebugCommand,
    );
    const faunaWorld = useGameState((state) => state.faunaWorld);

    const catModel = useMemo(() => {
        const clone = gltf.scene.clone(true);
        const { primaryCasterCount } = configureActorMeshShadows(
            clone,
            prepareCatMesh,
        );
        return {
            primaryCasterCount,
            scene: clone,
        };
    }, [gltf.scene]);
    useFaunaActorCulling(catModel.scene, rigidFaunaDetails(gltf.scene, 'Cat'));
    const { actions } = useFaunaAnimations(gltf.animations, catModel.scene);
    const updateActorGroundingShadow = useActorGroundingShadow({
        id: `cat:${habitat.id}`,
        primaryCasterCount: catModel.primaryCasterCount,
        species: 'cat',
    });

    useEffect(() => {
        const action = actions[activeAnimation];
        if (!action) {
            return;
        }

        action.timeScale =
            activeAnimation === 'Cat_Walk'
                ? catWalkAnimationTimeScale(runtimeRef.current, action)
                : 1;
        action.reset().fadeIn(0.18).play();
        return () => {
            action.fadeOut(0.18);
        };
    }, [actions, activeAnimation]);

    useEffect(() => {
        initializeAnimalAtHome({
            actor: groupRef.current,
            home: habitat.pillow,
            runtimeInitialized: runtimeRef.current !== null,
        });
    }, [habitat.pillow]);

    useEffect(() => {
        if (!enableDebugHudFlag) {
            faunaWorld.removeDebug(habitat.id);
        }

        return () => faunaWorld.removeDebug(habitat.id);
    }, [enableDebugHudFlag, habitat.id, faunaWorld]);

    useEffect(
        () => () => faunaWorld.removePresence(habitat.id),
        [habitat.id, faunaWorld],
    );

    useEffect(() => {
        if (!animalTargetsDebugVisible && targetDebugRef.current) {
            targetDebugRef.current.visible = false;
        }
    }, [animalTargetsDebugVisible]);

    useEffect(() => {
        if (!animalPathfindingDebugVisible) {
            pathDebugKeyRef.current = '';
            setPathDebugPoints([]);
        }
    }, [animalPathfindingDebugVisible]);

    const syncDebugIndicators = (runtime: CatRuntimeState | null) => {
        const targetDebug = targetDebugRef.current;
        if (targetDebug) {
            targetDebug.visible = animalTargetsDebugVisible && runtime !== null;
            if (targetDebug.visible && runtime) {
                targetDebug.position.copy(runtime.target.position);
            }
        }

        const nextPathDebugKey =
            animalPathfindingDebugVisible && runtime?.phase === 'moving'
                ? catDebugPathKey(runtime.path)
                : '';

        if (nextPathDebugKey !== pathDebugKeyRef.current) {
            pathDebugKeyRef.current = nextPathDebugKey;
            setPathDebugPoints(
                animalPathfindingDebugVisible && runtime?.phase === 'moving'
                    ? runtime.path.map(catDebugPathPoint)
                    : [],
            );
        }
    };

    function handlePointerDown(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation();
    }

    function handlePointerOver(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation();
        showSpeechMessage();
    }

    function handleClick(event: ThreeEvent<MouseEvent>) {
        event.stopPropagation();
        if (isDraggedClick(event)) return;

        const group = groupRef.current;
        const runtime = runtimeRef.current;
        if (!group || !runtime) {
            return;
        }

        const random = randomRef.current;
        const now = readFrameElapsedSeconds();
        const target = chooseManualNextTarget({
            birdGroundEntries: groundBirdEntries(faunaWorld),
            currentTarget: runtime.target,
            dogPresenceEntries: faunaWorld.getSpeciesPresences('Dog'),
            habitat,
            now,
            random,
            timeOfDay,
            weather,
        });

        if (group.position.distanceTo(target.position) < 0.08) {
            pathTask.cancel();
            runtimeRef.current = makeSettledState({
                now,
                random,
                target,
                timeOfDay,
                weather,
            });
            return;
        }

        planMovement(
            target,
            group.position,
            runtime.phase === 'settled' ? runtime.target : undefined,
            'interaction',
        );
    }

    function stationaryTarget(from: Vector3): CatTarget {
        return {
            behavior: 'roam',
            id: `stop:${habitat.id}`,
            position: from
                .clone()
                .setY(getCatWalkYAt(from, habitat.groundSurfaces)),
        };
    }

    function planMovement(
        target: CatTarget,
        from: Vector3,
        fromTarget: CatTarget | undefined,
        priority: 'background' | 'interaction',
        fallback?: CatTarget,
    ) {
        const origin = from.clone();
        pathTask.start(
            (signal) =>
                makeMovingState({
                    blockedCells: habitat.blockedCells,
                    from: origin,
                    fromTarget,
                    groundSurfaces: habitat.groundSurfaces,
                    priority,
                    signal,
                    target,
                }),
            (movement, now) => {
                if (movement) {
                    runtimeRef.current = { ...movement, startedAt: now };
                } else {
                    runtimeRef.current = makeSettledState({
                        now,
                        random: randomRef.current,
                        target: fallback ?? stationaryTarget(origin),
                        timeOfDay,
                        weather,
                    });
                }
            },
        );
    }

    useFaunaFrame(({ elapsed: frameElapsed }, delta) => {
        const group = groupRef.current;
        if (!group) {
            return;
        }

        const now = frameElapsed;
        pathTask.apply(now);
        const random = randomRef.current;
        let runtime = runtimeRef.current;

        const setAnimation = (nextAnimation: CatAnimationName) => {
            if (activeAnimationRef.current === nextAnimation) {
                return;
            }
            activeAnimationRef.current = nextAnimation;
            setActiveAnimation(nextAnimation);
        };
        const syncWalkAnimationSpeed = (nextRuntime: CatRuntimeState) => {
            const walkAction = actions.Cat_Walk;
            if (walkAction) {
                walkAction.timeScale = catWalkAnimationTimeScale(
                    nextRuntime,
                    walkAction,
                );
            }
        };

        if (!runtime) {
            runtime = makeSettledState({
                now,
                random,
                target: habitat.pillow,
                timeOfDay,
                weather,
            });
            runtimeRef.current = runtime;
            group.position.copy(habitat.pillow.position);
            if (habitat.pillow.facingYaw !== undefined) {
                group.rotation.y = habitat.pillow.facingYaw;
            }
        }

        const terrainChange = pathTask.consumeTerrainChange();
        if (terrainChange && runtime.phase === 'moving') {
            const oldTarget = runtime.target;
            let target: CatTarget | undefined = oldTarget;
            if (oldTarget.behavior === 'pillow') target = habitat.pillow;
            if (oldTarget.behavior === 'cover')
                target = habitat.covers.find(
                    (cover) => cover.id === oldTarget.id,
                );
            if (oldTarget.behavior === 'low-entity')
                target = habitat.lowEntities.find(
                    (entity) => entity.id === oldTarget.id,
                );

            const stationary = stationaryTarget(group.position);
            runtime = makeSettledState({
                now,
                random,
                target: stationary,
                timeOfDay,
                weather,
            });
            runtimeRef.current = runtime;
            if (target && !terrainChange.interrupted)
                planMovement(
                    target,
                    group.position,
                    undefined,
                    'background',
                    stationary,
                );
        }

        const { gardenAvatarAnimalPetRequest, gardenAvatarPresence } =
            gameStateStore.getState();
        if (
            gardenAvatarAnimalPetRequest &&
            gardenAvatarAnimalPetRequest.sequence !==
                lastPetRequestSequenceRef.current
        ) {
            lastPetRequestSequenceRef.current =
                gardenAvatarAnimalPetRequest.sequence;
            if (
                gardenAvatarAnimalPetRequest.species === 'Cat' &&
                gardenAvatarAnimalPetRequest.targetId === habitat.id
            ) {
                followAvatarUntilRef.current = now + animalAvatarFollowSeconds;
                nextFollowAvatarRepathAtRef.current = Number.NEGATIVE_INFINITY;
            }
        }

        if (
            now < followAvatarUntilRef.current &&
            isFreshGardenAvatarPresence(gardenAvatarPresence, now) &&
            now >= nextFollowAvatarRepathAtRef.current
        ) {
            const followPosition =
                getAnimalAvatarFollowPosition(gardenAvatarPresence);
            const lookAtPosition = new Vector3(
                gardenAvatarPresence.position.x,
                gardenAvatarPresence.position.y + 0.85,
                gardenAvatarPresence.position.z,
            );
            const target = {
                behavior: 'follow-avatar',
                id: `avatar-follow:${habitat.id}`,
                lookAtPosition,
                position: followPosition,
            } satisfies CatTarget;
            planMovement(target, group.position, undefined, 'interaction', {
                ...target,
                position: group.position.clone(),
            });
            nextFollowAvatarRepathAtRef.current =
                now + animalAvatarFollowRepathSeconds;
        }

        if (
            animalDebugCommand &&
            animalDebugCommand.sequence !==
                lastDebugCommandSequenceRef.current &&
            animalDebugCommand.species === 'Cat'
        ) {
            lastDebugCommandSequenceRef.current = animalDebugCommand.sequence;

            if (
                !animalDebugCommand.targetId ||
                animalDebugCommand.targetId === habitat.id
            ) {
                const target = chooseDebugTarget({
                    behavior: animalDebugCommand.behavior,
                    birdGroundEntries: groundBirdEntries(faunaWorld),
                    dogPresenceEntries: faunaWorld.getSpeciesPresences('Dog'),
                    habitat,
                    now,
                    random,
                    timeOfDay,
                    weather,
                });

                if (target) {
                    if (group.position.distanceTo(target.position) < 0.08) {
                        pathTask.cancel();
                        runtime = makeSettledState({
                            now,
                            random,
                            target,
                            timeOfDay,
                            weather,
                        });
                    } else {
                        planMovement(
                            target,
                            group.position,
                            runtime.phase === 'settled'
                                ? runtime.target
                                : undefined,
                            'interaction',
                        );
                    }
                    runtimeRef.current = runtime;
                }
            }
        }

        if (pathTask.pending) {
            if (runtime.phase === 'moving') runtime.startedAt += delta;
            return;
        }

        syncDebugIndicators(runtime);

        if (runtime.phase === 'moving') {
            setAnimation(getCatAnimationName(runtime));
            syncWalkAnimationSpeed(runtime);
            const progress = MathUtils.clamp(
                (now - runtime.startedAt) / runtime.duration,
                0,
                1,
            );
            const nextPosition = movingPositionAt(runtime, progress);

            group.position.copy(nextPosition);
            facePosition(
                group,
                movingPositionAt(
                    runtime,
                    MathUtils.clamp(progress + catWalkLookAheadProgress, 0, 1),
                ),
                delta,
                catWalkTurnDamping,
            );
            group.rotation.x = 0;
            group.rotation.z = Math.sin(now * 8 + habitat.seed) * 0.018;

            if (progress < 1) {
                return;
            }

            group.position.copy(runtime.to);
            runtimeRef.current = makeSettledState({
                now,
                random,
                target: runtime.target,
                timeOfDay,
                weather,
            });
            return;
        }

        setAnimation(getCatAnimationName(runtime));
        syncWalkAnimationSpeed(runtime);
        group.position.copy(runtime.target.position);
        if (
            runtime.target.behavior === 'pillow' ||
            runtime.target.behavior === 'cover'
        ) {
            group.position.y +=
                Math.sin(now * 1.6 + habitat.seed) * catRestBobHeight;
        }
        group.rotation.x = 0;
        group.rotation.z =
            runtime.target.behavior === 'stalk-bird'
                ? Math.sin(now * 2.2 + habitat.seed) * 0.012
                : 0;

        if (runtime.target.lookAtPosition) {
            facePosition(group, runtime.target.lookAtPosition, delta);
        } else if (runtime.target.facingYaw !== undefined) {
            faceYaw(group, runtime.target.facingYaw, delta);
        }

        const shouldMoveToPillow =
            isCatNight(timeOfDay) && runtime.target.behavior !== 'pillow';
        const shouldMoveToCover =
            shouldCatSeekCover(timeOfDay, weather) &&
            runtime.target.behavior !== 'cover' &&
            runtime.target.behavior !== 'pillow';

        if (
            !shouldMoveToPillow &&
            !shouldMoveToCover &&
            now < runtime.dwellUntil
        ) {
            return;
        }

        const target = chooseNextTarget({
            birdGroundEntries: groundBirdEntries(faunaWorld),
            dogPresenceEntries: faunaWorld.getSpeciesPresences('Dog'),
            habitat,
            now,
            random,
            timeOfDay,
            weather,
        });
        if (group.position.distanceTo(target.position) < 0.08) {
            runtimeRef.current = makeSettledState({
                now,
                random,
                target,
                timeOfDay,
                weather,
            });
            return;
        }

        planMovement(
            target,
            group.position,
            runtime.target,
            'background',
            runtime.target,
        );
    }, groupRef);

    useFaunaFrame(({ elapsed: frameElapsed }) => {
        const group = groupRef.current;
        const runtime = runtimeRef.current;
        if (!group || !runtime) return;
        const now = frameElapsed;
        if (
            runtime &&
            group &&
            now - lastAnimalPresenceUpdateRef.current >=
                animalPresenceUpdateIntervalSeconds
        ) {
            lastAnimalPresenceUpdateRef.current = now;
            faunaWorld.reportPresence({
                id: habitat.id,
                species: 'Cat',
                behavior: runtime.target.behavior,
                position: roundCatDebugPoint(group.position),
                updatedAt: now,
            });
        }
    });

    useFaunaRenderFrame(({ elapsed: frameElapsed }) => {
        const runtime = runtimeRef.current;
        const group = groupRef.current;
        const now = frameElapsed;

        if (group && updateActorGroundingShadow) {
            updateActorGroundingShadow({
                actorY: group.position.y,
                receiverY: getCatWalkYAt(
                    group.position,
                    habitat.groundSurfaces,
                ),
                visible: group.visible && catModel.scene.visible,
                x: group.position.x,
                yaw: group.rotation.y,
                z: group.position.z,
            });
        }

        if (
            enableDebugHudFlag &&
            runtime &&
            group &&
            now - lastAnimalDebugUpdateRef.current >= 0.5
        ) {
            lastAnimalDebugUpdateRef.current = now;
            faunaWorld.reportDebug(
                createCatDebugEntry({ group, habitat, now, runtime }),
            );
        }
    });

    return (
        <>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: Three.js element is interactive */}
            <group
                ref={groupRef}
                scale={catScale}
                onPointerDown={handlePointerDown}
                onClick={handleClick}
                onPointerOver={handlePointerOver}
            >
                <primitive object={catModel.scene} />
            </group>
            <AnimalPetHearts
                actorRef={groupRef}
                offsetY={catPetHeartsOffsetY}
                targetId={habitat.id}
            />
            {speechMessage ? (
                <ActorSpeechBubble
                    actorRef={groupRef}
                    message={speechMessage}
                    offsetY={catSpeechBubbleOffsetY}
                />
            ) : null}
            <AnimalTargetDebugMarker ref={targetDebugRef} color="#38bdf8" />
            <AnimalPathDebugIndicator
                color="#38bdf8"
                points={pathDebugPoints}
                visible={animalPathfindingDebugVisible}
            />
        </>
    );
}

function resolveCatWeather({
    gameWeather,
    weatherDisabled,
    weatherNow,
    weatherOverride,
}: {
    gameWeather: GameState['weather'];
    weatherDisabled: boolean;
    weatherNow: CatWeather | null | undefined;
    weatherOverride: CatWeatherOverride | undefined;
}) {
    if (weatherDisabled) {
        return clearCatWeather;
    }

    if (weatherOverride) {
        return { ...clearCatWeather, ...weatherOverride };
    }

    if (!weatherNow && !gameWeather) {
        return undefined;
    }

    return { ...clearCatWeather, ...weatherNow, ...gameWeather };
}

export function Cats({
    farmId,
    stacks,
    weather,
    weatherDisabled = false,
}: {
    farmId?: number | null;
    stacks: Stack[] | undefined;
    weather?: CatWeatherOverride;
    weatherDisabled?: boolean;
}) {
    const { data: blockData } = useBlockData();
    const gameWeather = useGameState((state) => state.weather);
    const { data: weatherNow } = useWeatherNow(
        !weatherDisabled && !weather,
        farmId,
    );
    const catWeather = resolveCatWeather({
        gameWeather,
        weatherDisabled,
        weatherNow,
        weatherOverride: weather,
    });
    const habitats = useMemo(
        () => createCatHabitats(stacks, blockData),
        [blockData, stacks],
    );
    useSceneTimeInvalidation('fauna:cats', habitats.length > 0);

    if (habitats.length <= 0) {
        return null;
    }

    return (
        <>
            {habitats.map((habitat) => (
                <Cat key={habitat.id} habitat={habitat} weather={catWeather} />
            ))}
        </>
    );
}
