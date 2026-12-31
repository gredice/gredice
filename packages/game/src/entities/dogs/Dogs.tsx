import type { BlockData } from '@gredice/client';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnimationAction, Group, Material, Object3D } from 'three';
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
import { dogSpeechMessages } from '../animals/actorSpeechMessages';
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
import { useFaunaActorCulling } from '../animals/useFaunaActorCulling';
import { useFaunaAnimations } from '../animals/useFaunaAnimations';
import { requestPathfinding } from '../pathfinding/pathfindingClient';
import { usePathfindingTask } from '../pathfinding/usePathfinding';
import {
    type DogBehavior,
    type DogWeather,
    getDogActivityRange,
    getDogDwellSeconds,
    isDogNight,
    pickDogBehavior,
    shouldDogSeekCover,
} from './dogBehavior';
import type {
    DogPathCell,
    DogPathResult,
    DogPathSurface,
} from './dogPathfinding';

type DogWeatherOverride = Partial<NonNullable<GameState['weather']>>;

type DogTarget = {
    id: string;
    behavior: DogBehavior;
    facingYaw?: number;
    lookAtPosition?: Vector3;
    position: Vector3;
    walkPosition?: Vector3;
};

type DogGroundSurface = AnimalMovementSurface;

type DogHabitat = {
    id: string;
    blockedCells: DogPathCell[];
    covers: DogTarget[];
    groundSurfaces: DogGroundSurface[];
    lowEntities: DogTarget[];
    dogHouse: DogTarget;
    roamAnchors: DogTarget[];
    seed: number;
};

type MovingDogState = {
    phase: 'moving';
    duration: number;
    from: Vector3;
    groundSurfaces: DogGroundSurface[];
    path: Vector3[];
    pathDistance: number;
    pathfinding: DogPathResult;
    startedAt: number;
    target: DogTarget;
    to: Vector3;
};

type SettledDogState = {
    phase: 'settled';
    dwellUntil: number;
    target: DogTarget;
};

type DogRuntimeState = MovingDogState | SettledDogState;

type DogRigNode = {
    object: Object3D | null;
    basePositionY: number;
    basePositionZ: number;
    baseRotationX: number;
    baseRotationZ: number;
};

type DogRigParts = {
    frontLeftLeg: DogRigNode;
    frontLeftPaw: DogRigNode;
    frontRightLeg: DogRigNode;
    frontRightPaw: DogRigNode;
    rearLeftLeg: DogRigNode;
    rearLeftPaw: DogRigNode;
    rearRightLeg: DogRigNode;
    rearRightPaw: DogRigNode;
    walkPhase: number;
    walkPoseAmount: number;
};

type DogAnimationName =
    | 'Dog_Idle'
    | 'Dog_Walk'
    | 'Dog_LyingIdle'
    | 'Dog_PreyWatch';

const dogDebugBehaviors = [
    'doghouse',
    'roam',
    'cover',
    'low-entity',
    'chase-bird',
    'interact-cat',
] satisfies DogBehavior[];

const clearDogWeather = {
    cloudy: 0,
    foggy: 0,
    rainy: 0,
    snowy: 0,
    thundery: 0,
    windSpeed: 0,
} satisfies DogWeather;

const dogScale = 0.46;
const dogSpeechBubbleOffsetY = 1.13;
const dogGroundLift = 0.02;
const dogHouseDoorOffset = 0.46;
// At night the dog lies 0.11 in front of the house centre: any deeper and its
// tail tip pokes out through the round vent in the back wall.
const dogHouseNightRestInset = 0.35;
const dogSwimDepth = 0.16;
const dogWalkSpeedBlocksPerSecond = 0.9;
const dogWalkCycleDistance = 0.82;
const dogWalkAnimationFallbackDuration = 32 / 24;
const dogWalkAnimationMinTimeScale = 0.5;
const dogWalkAnimationMaxTimeScale = 1.65;
const dogWalkBodyBobHeight = 0.016;
const dogWalkTurnDamping = 9;
const dogIdleTurnDamping = 10;
const dogWalkLookAheadProgress = 0.06;
const dogWalkRollAmount = 0.02;
const dogWalkLegPoseDamping = 12;
const dogWalkLegSwing = 0.3;
const dogWalkFootLift = 0.045;
const dogVisualYawOffset = Math.PI;
const fullTurn = Math.PI * 2;
const dogDarkFurColor = '#3c2115';
const dogSoftDarkFurColor = '#7b4d2c';

const dogHouseBlockNames = new Set(['DogHouse']);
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

function getDogGroundYFromHeight(height: number) {
    return height > 0 ? height + dogGroundLift : 0;
}

function getDogWalkYAt(
    position: Pick<Vector3, 'x' | 'z'>,
    groundSurfaces: DogGroundSurface[],
) {
    return getAnimalMovementYAt(position, groundSurfaces);
}

function getTargetWalkPosition(target: DogTarget) {
    return (target.walkPosition ?? target.position).clone();
}

function copyDogSettledPosition(
    result: Vector3,
    target: DogTarget,
    timeOfDay: number,
) {
    result.copy(target.position);

    if (
        target.behavior === 'doghouse' &&
        isDogNight(timeOfDay) &&
        target.facingYaw !== undefined
    ) {
        result.x -= Math.sin(target.facingYaw) * dogHouseNightRestInset;
        result.z -= Math.cos(target.facingYaw) * dogHouseNightRestInset;
    }

    return result;
}

function isDogSettledAtNightDogHouse(
    runtime: DogRuntimeState,
    target: DogTarget,
    timeOfDay: number,
) {
    return (
        runtime.phase === 'settled' &&
        isDogNight(timeOfDay) &&
        runtime.target.id === target.id &&
        runtime.target.behavior === 'doghouse' &&
        target.behavior === 'doghouse'
    );
}

function candidatesInRange<T extends { position: Vector3 }>(
    candidates: T[],
    home: DogTarget,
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

function isDogHouseBlockName(name: string) {
    return dogHouseBlockNames.has(name);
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

function targetForDogHouseBlock({
    block,
    blockData,
    stack,
}: {
    block: Block;
    blockData: BlockData[] | null | undefined;
    stack: Stack;
}) {
    const stackHeight = getStackHeight(blockData, stack, block);
    const dogHouseYaw = blockRotationToYaw(block.rotation);
    const doorPosition = new Vector3(
        Math.sin(dogHouseYaw) * dogHouseDoorOffset,
        0,
        Math.cos(dogHouseYaw) * dogHouseDoorOffset,
    );
    const walkPosition = new Vector3(
        stack.position.x + doorPosition.x,
        getDogGroundYFromHeight(stackHeight),
        stack.position.z + doorPosition.z,
    );

    return {
        behavior: 'doghouse',
        facingYaw: dogHouseYaw,
        id: `doghouse-${block.id}`,
        position: new Vector3(
            walkPosition.x,
            walkPosition.y + dogGroundLift,
            walkPosition.z,
        ),
        walkPosition,
    } satisfies DogTarget;
}

function targetForGroundStack(
    stack: Stack,
    blockData: BlockData[] | null | undefined,
) {
    const position = new Vector3(
        stack.position.x,
        getDogGroundYFromHeight(getStackHeight(blockData, stack)),
        stack.position.z,
    );

    return {
        behavior: 'roam',
        id: `roam-${stack.position.x}-${stack.position.z}`,
        position,
        walkPosition: position.clone(),
    } satisfies DogTarget;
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
    // The dog faces the trunk, so its muzzle (0.36 ahead of its origin at
    // dogScale) must stop outside the trunk (radius 0.145) instead of
    // walking into it; still inside the canopy (radius 0.56).
    const radius = 0.53 + ((seed >>> 5) % 9) * 0.005;
    const x = stack.position.x + Math.cos(angle) * radius;
    const z = stack.position.z + Math.sin(angle) * radius;
    const y = getDogGroundYFromHeight(getStackHeight(blockData, stack, block));
    const position = new Vector3(x, y, z);

    return {
        behavior: 'cover',
        facingYaw: Math.atan2(stack.position.x - x, stack.position.z - z),
        id: `cover-${block.id}`,
        position,
        walkPosition: position.clone(),
    } satisfies DogTarget;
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
            stackHeight + yOffset + dogGroundLift,
            stack.position.z,
        ),
        walkPosition: new Vector3(
            stack.position.x,
            getDogGroundYFromHeight(stackHeight),
            stack.position.z,
        ),
    } satisfies DogTarget;
}

function createDogHabitats(
    stacks: Stack[] | undefined,
    blockData: BlockData[] | null | undefined,
) {
    const blockedCells = createAnimalBlockedCells(stacks);
    const groundSurfaces = createAnimalMovementSurfaces({
        blockData,
        groundLift: dogGroundLift,
        stacks,
        swimDepth: dogSwimDepth,
    });
    const dogHouses: DogTarget[] = [];
    const covers: DogTarget[] = [];
    const lowEntities: DogTarget[] = [];
    const roamAnchors: DogTarget[] = [];

    for (const stack of stacks ?? []) {
        for (const block of stack.blocks) {
            if (isDogHouseBlockName(block.name)) {
                dogHouses.push(
                    targetForDogHouseBlock({ block, blockData, stack }),
                );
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
            !isDogHouseBlockName(topBlock.name) &&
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

    return dogHouses.map((dogHouse) => ({
        id: `dog-${dogHouse.id}`,
        blockedCells,
        covers,
        groundSurfaces,
        lowEntities,
        dogHouse,
        roamAnchors,
        seed: hashString(dogHouse.id),
    }));
}

function movementDuration(distance: number) {
    return MathUtils.clamp(distance / dogWalkSpeedBlocksPerSecond, 0.55, 7);
}

function movingDogHorizontalSpeed(runtime: MovingDogState) {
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

function vectorFromPathPoint(point: DogPathSurface) {
    return new Vector3(point.x, point.y, point.z);
}

function vectorPathFromResult(pathfinding: DogPathResult) {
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

function dogWalkAnimationTimeScale(
    runtime: DogRuntimeState | null,
    action: AnimationAction | null | undefined,
) {
    if (runtime?.phase !== 'moving') {
        return 1;
    }

    const clipDuration =
        action?.getClip().duration ?? dogWalkAnimationFallbackDuration;
    const speed = movingDogHorizontalSpeed(runtime);

    return MathUtils.clamp(
        (speed * clipDuration) / dogWalkCycleDistance,
        dogWalkAnimationMinTimeScale,
        dogWalkAnimationMaxTimeScale,
    );
}

function faceYaw(
    group: Group,
    targetYaw: number,
    delta: number,
    turnDamping = dogIdleTurnDamping,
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
    turnDamping = dogIdleTurnDamping,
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
    habitat: DogHabitat;
    random: () => number;
    range: number;
}) {
    const anchors = candidatesInRange(
        habitat.roamAnchors,
        habitat.dogHouse,
        range,
    );
    const anchor = pickCandidate(anchors, random) ?? habitat.dogHouse;
    const anchorWalkPosition = getTargetWalkPosition(anchor);
    const radius = anchor === habitat.dogHouse ? 0.42 : 0.24 + random() * 0.28;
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
    } satisfies DogTarget;
}

function getGroundBirdTargets({
    birdGroundEntries,
    habitat,
    range,
}: {
    birdGroundEntries: AnimalDebugEntry[];
    habitat: DogHabitat;
    range: number;
}) {
    return birdGroundEntries.filter((entry) => {
        const position = new Vector3(
            entry.position.x,
            entry.position.y,
            entry.position.z,
        );
        return horizontalDistance(position, habitat.dogHouse.position) <= range;
    });
}

function createChaseBirdTarget({
    birdGroundTargets,
    habitat,
    random,
}: {
    birdGroundTargets: AnimalDebugEntry[];
    habitat: DogHabitat;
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
    const approach = habitat.dogHouse.position.clone().sub(birdPosition);
    if (approach.lengthSq() <= 0.001) {
        const angle = random() * fullTurn;
        approach.set(Math.cos(angle), 0, Math.sin(angle));
    }
    approach.y = 0;
    approach.setLength(0.34 + random() * 0.16);

    const position = birdPosition.clone().add(approach);
    position.y = getDogWalkYAt(position, habitat.groundSurfaces);
    if (!canAnimalSettleAt(position, habitat.groundSurfaces)) {
        return null;
    }

    return {
        behavior: 'chase-bird',
        facingYaw: Math.atan2(
            birdPosition.x - position.x,
            birdPosition.z - position.z,
        ),
        id: `chase-bird-${targetBird.id}`,
        lookAtPosition: birdPosition,
        position,
        walkPosition: position.clone(),
    } satisfies DogTarget;
}

function getCatInteractionTargets({
    catPresenceEntries,
    habitat,
    now,
    range,
}: {
    catPresenceEntries: readonly AnimalPresenceEntry[];
    habitat: DogHabitat;
    now: number;
    range: number;
}) {
    return freshAnimalPresences({
        entries: catPresenceEntries,
        now,
        species: 'Cat',
    }).filter(
        (entry) =>
            horizontalDistance(
                animalPresencePosition(entry),
                habitat.dogHouse.position,
            ) <= range,
    );
}

function createInteractCatTarget({
    catInteractionTargets,
    habitat,
    random,
}: {
    catInteractionTargets: AnimalPresenceEntry[];
    habitat: DogHabitat;
    random: () => number;
}) {
    const targetCat = pickCandidate(catInteractionTargets, random);
    if (!targetCat) {
        return null;
    }

    const catPosition = animalPresencePosition(targetCat);
    const approach = habitat.dogHouse.position.clone().sub(catPosition);
    if (approach.lengthSq() <= 0.001) {
        const angle = random() * fullTurn;
        approach.set(Math.cos(angle), 0, Math.sin(angle));
    }
    approach.y = 0;
    approach.setLength(0.42 + random() * 0.16);

    const position = catPosition.clone().add(approach);
    position.y = getDogWalkYAt(position, habitat.groundSurfaces);
    if (!canAnimalSettleAt(position, habitat.groundSurfaces)) {
        return null;
    }

    return {
        behavior: 'interact-cat',
        facingYaw: Math.atan2(
            catPosition.x - position.x,
            catPosition.z - position.z,
        ),
        id: `interact-cat-${targetCat.id}`,
        lookAtPosition: catPosition,
        position,
        walkPosition: position.clone(),
    } satisfies DogTarget;
}

function chooseNextTarget({
    birdGroundEntries,
    catPresenceEntries,
    habitat,
    now,
    random,
    timeOfDay,
    weather,
}: {
    birdGroundEntries: AnimalDebugEntry[];
    catPresenceEntries: readonly AnimalPresenceEntry[];
    habitat: DogHabitat;
    now: number;
    random: () => number;
    timeOfDay: number;
    weather: DogWeather | null | undefined;
}) {
    const range = getDogActivityRange(timeOfDay, weather);
    const covers = candidatesInRange(habitat.covers, habitat.dogHouse, range);
    const lowEntities = candidatesInRange(
        habitat.lowEntities,
        habitat.dogHouse,
        range,
    );
    const roamAnchors = candidatesInRange(
        habitat.roamAnchors,
        habitat.dogHouse,
        range,
    );
    const birdGroundTargets = getGroundBirdTargets({
        birdGroundEntries,
        habitat,
        range,
    });
    const catInteractionTargets = getCatInteractionTargets({
        catPresenceEntries,
        habitat,
        now,
        range,
    });
    const behavior = pickDogBehavior({
        availability: {
            cover: covers.length > 0,
            'low-entity': lowEntities.length > 0,
            roam: roamAnchors.length > 0,
            'chase-bird': birdGroundTargets.length > 0,
            'interact-cat': catInteractionTargets.length > 0,
        },
        random,
        timeOfDay,
        weather,
    });

    if (behavior === 'cover') {
        return pickCandidate(covers, random) ?? habitat.dogHouse;
    }

    if (behavior === 'chase-bird') {
        return (
            createChaseBirdTarget({ birdGroundTargets, habitat, random }) ??
            habitat.dogHouse
        );
    }

    if (behavior === 'interact-cat') {
        return (
            createInteractCatTarget({
                catInteractionTargets,
                habitat,
                random,
            }) ?? habitat.dogHouse
        );
    }

    if (behavior === 'low-entity') {
        return pickCandidate(lowEntities, random) ?? habitat.dogHouse;
    }

    if (behavior === 'roam') {
        return createRoamTarget({ habitat, random, range });
    }

    return habitat.dogHouse;
}

function chooseManualNextTarget({
    birdGroundEntries,
    catPresenceEntries,
    currentTarget,
    habitat,
    now,
    random,
    timeOfDay,
    weather,
}: {
    birdGroundEntries: AnimalDebugEntry[];
    catPresenceEntries: readonly AnimalPresenceEntry[];
    currentTarget: DogTarget;
    habitat: DogHabitat;
    now: number;
    random: () => number;
    timeOfDay: number;
    weather: DogWeather | null | undefined;
}) {
    const target = chooseNextTarget({
        birdGroundEntries,
        catPresenceEntries,
        habitat,
        now,
        random,
        timeOfDay,
        weather,
    });
    const canManuallyReturnToDogHouse =
        isDogNight(timeOfDay) || shouldDogSeekCover(timeOfDay, weather);

    if (
        (target.id !== currentTarget.id ||
            target.behavior !== currentTarget.behavior) &&
        (target.behavior !== 'doghouse' || canManuallyReturnToDogHouse)
    ) {
        return target;
    }

    const range = getDogActivityRange(timeOfDay, weather);
    const covers = candidatesInRange(habitat.covers, habitat.dogHouse, range);
    const lowEntities = candidatesInRange(
        habitat.lowEntities,
        habitat.dogHouse,
        range,
    );
    const roamAnchors = candidatesInRange(
        habitat.roamAnchors,
        habitat.dogHouse,
        range,
    );
    const birdGroundTargets = getGroundBirdTargets({
        birdGroundEntries,
        habitat,
        range,
    });
    const catInteractionTargets = getCatInteractionTargets({
        catPresenceEntries,
        habitat,
        now,
        range,
    });
    const alternatives: DogTarget[] = [];

    if (currentTarget.behavior !== 'roam' && roamAnchors.length > 0) {
        alternatives.push(createRoamTarget({ habitat, random, range }));
    }

    if (currentTarget.behavior !== 'cover') {
        alternatives.push(...covers);
    }

    if (currentTarget.behavior !== 'chase-bird') {
        const chaseTarget = createChaseBirdTarget({
            birdGroundTargets,
            habitat,
            random,
        });
        if (chaseTarget) {
            alternatives.push(chaseTarget);
        }
    }

    if (currentTarget.behavior !== 'interact-cat') {
        const interactTarget = createInteractCatTarget({
            catInteractionTargets,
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

    if (currentTarget.behavior !== 'doghouse' && canManuallyReturnToDogHouse) {
        alternatives.push(habitat.dogHouse);
    }

    return pickCandidate(alternatives, random) ?? target;
}

function chooseDebugTarget({
    behavior,
    birdGroundEntries,
    catPresenceEntries,
    habitat,
    now,
    random,
    timeOfDay,
    weather,
}: {
    behavior: string;
    birdGroundEntries: AnimalDebugEntry[];
    catPresenceEntries: readonly AnimalPresenceEntry[];
    habitat: DogHabitat;
    now: number;
    random: () => number;
    timeOfDay: number;
    weather: DogWeather | null | undefined;
}) {
    const range = getDogActivityRange(timeOfDay, weather);

    if (behavior === 'doghouse') {
        return habitat.dogHouse;
    }

    if (behavior === 'roam') {
        return createRoamTarget({ habitat, random, range });
    }

    if (behavior === 'cover') {
        return (
            pickCandidate(
                candidatesInRange(habitat.covers, habitat.dogHouse, range),
                random,
            ) ?? habitat.dogHouse
        );
    }

    if (behavior === 'low-entity') {
        return (
            pickCandidate(
                candidatesInRange(habitat.lowEntities, habitat.dogHouse, range),
                random,
            ) ?? habitat.dogHouse
        );
    }

    if (behavior === 'chase-bird') {
        return (
            createChaseBirdTarget({
                birdGroundTargets: getGroundBirdTargets({
                    birdGroundEntries,
                    habitat,
                    range,
                }),
                habitat,
                random,
            }) ?? habitat.dogHouse
        );
    }

    if (behavior === 'interact-cat') {
        return (
            createInteractCatTarget({
                catInteractionTargets: getCatInteractionTargets({
                    catPresenceEntries,
                    habitat,
                    now,
                    range,
                }),
                habitat,
                random,
            }) ?? habitat.dogHouse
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
    blockedCells?: DogPathCell[];
    from: Vector3;
    fromTarget?: DogTarget;
    groundSurfaces?: DogGroundSurface[];
    signal: AbortSignal;
    priority: 'background' | 'interaction';
    target: DogTarget;
}) {
    const walkFrom = fromTarget
        ? getTargetWalkPosition(fromTarget)
        : from.clone();
    const walkTo = getTargetWalkPosition(target);
    const resolvedGroundSurfaces = groundSurfaces ?? [];
    if (groundSurfaces) {
        walkFrom.y = getDogWalkYAt(walkFrom, groundSurfaces);
        walkTo.y = getDogWalkYAt(walkTo, groundSurfaces);
    }

    const pathfinding = await requestPathfinding(
        'cat',
        {
            allowBlockedTarget:
                target.behavior === 'doghouse' ||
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
    } satisfies MovingDogState;
}

function movingPositionAt(runtime: MovingDogState, progress: number) {
    const walkDistance = runtime.pathDistance * progress;
    const position = pathPositionAtDistance(runtime.path, walkDistance);
    const walkPhase = (walkDistance / dogWalkCycleDistance) * fullTurn;

    position.y = getDogWalkYAt(position, runtime.groundSurfaces);
    position.y += Math.max(0, Math.sin(walkPhase * 2)) * dogWalkBodyBobHeight;
    position.y += Math.max(0, Math.sin(walkPhase)) * dogWalkBodyBobHeight * 0.2;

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
    target: DogTarget;
    timeOfDay: number;
    weather: DogWeather | null | undefined;
}) {
    return {
        phase: 'settled',
        dwellUntil:
            now +
            getDogDwellSeconds({
                behavior: target.behavior,
                random,
                timeOfDay,
                weather,
            }),
        target,
    } satisfies SettledDogState;
}

function getDogAnimationName(runtime: DogRuntimeState): DogAnimationName {
    if (runtime.phase === 'moving') {
        return 'Dog_Walk';
    }

    if (
        runtime.target.behavior === 'doghouse' ||
        runtime.target.behavior === 'cover'
    ) {
        return 'Dog_LyingIdle';
    }

    if (runtime.target.behavior === 'chase-bird') {
        return 'Dog_PreyWatch';
    }

    return 'Dog_Idle';
}

function getDogDebugActivity(runtime: DogRuntimeState, swimming: boolean) {
    if (runtime.phase === 'moving') {
        if (swimming) {
            return `swimming to ${runtime.target.behavior}`;
        }

        return `walking to ${runtime.target.behavior}`;
    }

    if (runtime.target.behavior === 'doghouse') {
        return 'resting by doghouse';
    }

    if (runtime.target.behavior === 'cover') {
        return 'resting under cover';
    }

    if (runtime.target.behavior === 'chase-bird') {
        return 'chasing ground birds';
    }

    if (runtime.target.behavior === 'interact-cat') {
        return 'greeting cat';
    }

    if (runtime.target.behavior === 'low-entity') {
        return 'sniffing around block';
    }

    return 'roaming';
}

function roundDogDebugCoordinate(value: number) {
    return Math.round(value * 100) / 100;
}

function roundDogDebugPoint(point: Vector3) {
    return {
        x: roundDogDebugCoordinate(point.x),
        y: roundDogDebugCoordinate(point.y),
        z: roundDogDebugCoordinate(point.z),
    };
}

function dogDebugPathPoint(point: Vector3) {
    return [
        roundDogDebugCoordinate(point.x),
        roundDogDebugCoordinate(point.y),
        roundDogDebugCoordinate(point.z),
    ] satisfies AnimalDebugPathPoint;
}

function dogDebugPathKey(path: Vector3[]) {
    return path.map((point) => dogDebugPathPoint(point).join(':')).join('|');
}

function nextPathWaypoint(runtime: MovingDogState, position: Vector3) {
    return (
        runtime.path.find(
            (point) => horizontalDistance(point, position) > 0.12,
        ) ?? runtime.to
    );
}

function createDogDebugEntry({
    group,
    habitat,
    now,
    runtime,
}: {
    group: Group;
    habitat: DogHabitat;
    now: number;
    runtime: DogRuntimeState;
}): AnimalDebugEntry {
    return {
        id: habitat.id,
        species: 'Dog',
        label: habitat.dogHouse.id.replace(/^doghouse-/, ''),
        phase: runtime.phase,
        behavior: runtime.target.behavior,
        activity: getDogDebugActivity(
            runtime,
            isAnimalSwimmingAt(group.position, habitat.groundSurfaces),
        ),
        targetId: runtime.target.id,
        debugBehaviors: dogDebugBehaviors,
        pathfinding:
            runtime.phase === 'moving'
                ? {
                      blockedCellCount: runtime.pathfinding.blockedCellCount,
                      distance: roundDogDebugCoordinate(runtime.pathDistance),
                      nextWaypoint: roundDogDebugPoint(
                          nextPathWaypoint(runtime, group.position),
                      ),
                      status: runtime.pathfinding.status,
                      targetCell: runtime.pathfinding.targetCell,
                      visitedCellCount: runtime.pathfinding.visitedCellCount,
                      waypointCount: runtime.path.length,
                  }
                : undefined,
        position: roundDogDebugPoint(group.position),
        updatedAt: now,
    };
}

function getDogMaterialTint(materialName: string) {
    if (materialName.includes('Material.Dog.BlackFurSoft')) {
        return dogSoftDarkFurColor;
    }

    if (materialName.includes('Material.Dog.BlackFur')) {
        return dogDarkFurColor;
    }

    return null;
}

function cloneDogMaterial(material: Material) {
    const clone = material.clone();
    const tint = getDogMaterialTint(material.name);

    if (tint && clone instanceof MeshStandardMaterial) {
        clone.color.set(tint);
        clone.metalness = 0;
        clone.roughness = Math.max(clone.roughness, 0.82);
    }

    return clone;
}

function prepareDogMesh(object: Mesh) {
    object.frustumCulled = false;
    object.receiveShadow = true;
    object.material = Array.isArray(object.material)
        ? object.material.map(cloneDogMaterial)
        : cloneDogMaterial(object.material);
}

function getDogRigNode(root: Object3D, name: string): DogRigNode {
    const object = root.getObjectByName(name) ?? null;

    return {
        object,
        basePositionY: object?.position.y ?? 0,
        basePositionZ: object?.position.z ?? 0,
        baseRotationX: object?.rotation.x ?? 0,
        baseRotationZ: object?.rotation.z ?? 0,
    };
}

function createDogRig(root: Object3D): DogRigParts {
    return {
        frontLeftLeg: getDogRigNode(root, 'Dog_Leg_FL'),
        frontLeftPaw: getDogRigNode(root, 'Dog_Paw_FL'),
        frontRightLeg: getDogRigNode(root, 'Dog_Leg_FR'),
        frontRightPaw: getDogRigNode(root, 'Dog_Paw_FR'),
        rearLeftLeg: getDogRigNode(root, 'Dog_Leg_RL'),
        rearLeftPaw: getDogRigNode(root, 'Dog_Paw_RL'),
        rearRightLeg: getDogRigNode(root, 'Dog_Leg_RR'),
        rearRightPaw: getDogRigNode(root, 'Dog_Paw_RR'),
        walkPhase: 0,
        walkPoseAmount: 0,
    };
}

function poseDogLeg({
    leg,
    paw,
    lift,
    swing,
}: {
    leg: DogRigNode;
    lift: number;
    paw: DogRigNode;
    swing: number;
}) {
    if (leg.object) {
        leg.object.rotation.x = leg.baseRotationX + swing;
        leg.object.rotation.z = leg.baseRotationZ + swing * 0.08;
    }

    if (paw.object) {
        paw.object.position.y = paw.basePositionY + lift * dogWalkFootLift;
        paw.object.position.z = paw.basePositionZ - swing * 0.055;
        paw.object.rotation.x = paw.baseRotationX - swing * 0.42 + lift * 0.16;
    }
}

function updateDogWalkPose({
    delta,
    moving,
    rig,
    walkDistance,
}: {
    delta: number;
    moving: boolean;
    rig: DogRigParts;
    walkDistance: number;
}) {
    rig.walkPoseAmount = MathUtils.damp(
        rig.walkPoseAmount,
        moving ? 1 : 0,
        dogWalkLegPoseDamping,
        delta,
    );

    if (moving) {
        rig.walkPhase = (walkDistance / dogWalkCycleDistance) * fullTurn;
    }

    const amount = rig.walkPoseAmount;
    const phase = rig.walkPhase;
    const diagonalStep = Math.sin(phase);
    const diagonalSwing = diagonalStep * dogWalkLegSwing * amount;
    const oppositeSwing = -diagonalSwing;
    const diagonalLift = Math.max(0, diagonalStep) * amount;
    const oppositeLift = Math.max(0, -diagonalStep) * amount;

    poseDogLeg({
        leg: rig.frontLeftLeg,
        lift: diagonalLift,
        paw: rig.frontLeftPaw,
        swing: diagonalSwing,
    });
    poseDogLeg({
        leg: rig.rearRightLeg,
        lift: diagonalLift,
        paw: rig.rearRightPaw,
        swing: diagonalSwing,
    });
    poseDogLeg({
        leg: rig.frontRightLeg,
        lift: oppositeLift,
        paw: rig.frontRightPaw,
        swing: oppositeSwing,
    });
    poseDogLeg({
        leg: rig.rearLeftLeg,
        lift: oppositeLift,
        paw: rig.rearLeftPaw,
        swing: oppositeSwing,
    });
}

function Dog({
    habitat,
    weather,
}: {
    habitat: DogHabitat;
    weather: DogWeather | null | undefined;
}) {
    const gltf = useGameGLTF('Dog');
    const { enableDebugHudFlag = false } = useGameFlags();
    const readFrameElapsedSeconds = useSceneFrameElapsedTimeReader();
    const gameStateStore = useGameStateStore();
    const groupRef = useRef<Group>(null);
    const targetDebugRef = useRef<Group>(null);
    const randomRef = useRef(createRandom(habitat.seed));
    const runtimeRef = useRef<DogRuntimeState | null>(null);
    const pathTask = usePathfindingTask(habitat);
    const lastAnimalDebugUpdateRef = useRef(0);
    const lastAnimalPresenceUpdateRef = useRef(0);
    const lastDebugCommandSequenceRef = useRef(0);
    const lastPetRequestSequenceRef = useRef(0);
    const followAvatarUntilRef = useRef(Number.NEGATIVE_INFINITY);
    const nextFollowAvatarRepathAtRef = useRef(Number.NEGATIVE_INFINITY);
    const pathDebugKeyRef = useRef('');
    const activeAnimationRef = useRef<DogAnimationName>('Dog_LyingIdle');
    const [activeAnimation, setActiveAnimation] =
        useState<DogAnimationName>('Dog_LyingIdle');
    const [pathDebugPoints, setPathDebugPoints] = useState<
        AnimalDebugPathPoint[]
    >([]);
    const { message: speechMessage, showMessage: showSpeechMessage } =
        useActorHoverSpeech(dogSpeechMessages);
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

    const dogModel = useMemo(() => {
        const clone = gltf.scene.clone(true);
        const { primaryCasterCount } = configureActorMeshShadows(
            clone,
            prepareDogMesh,
        );
        return {
            primaryCasterCount,
            rig: createDogRig(clone),
            scene: clone,
        };
    }, [gltf.scene]);
    const shouldPoseDog = useFaunaActorCulling(dogModel.scene, {
        rigidSource: gltf.scene,
    });
    const { actions } = useFaunaAnimations(gltf.animations, dogModel.scene);
    const updateActorGroundingShadow = useActorGroundingShadow({
        id: `dog:${habitat.id}`,
        primaryCasterCount: dogModel.primaryCasterCount,
        species: 'dog',
    });

    useEffect(() => {
        const action = actions[activeAnimation];
        if (!action) {
            return;
        }

        action.timeScale =
            activeAnimation === 'Dog_Walk'
                ? dogWalkAnimationTimeScale(runtimeRef.current, action)
                : 1;
        action.reset().fadeIn(0.18).play();
        return () => {
            action.fadeOut(0.18);
        };
    }, [actions, activeAnimation]);

    useEffect(() => {
        initializeAnimalAtHome({
            actor: groupRef.current,
            home: habitat.dogHouse,
            runtimeInitialized: runtimeRef.current !== null,
        });
    }, [habitat.dogHouse]);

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

    const syncDebugIndicators = (runtime: DogRuntimeState | null) => {
        const targetDebug = targetDebugRef.current;
        if (targetDebug) {
            targetDebug.visible = animalTargetsDebugVisible && runtime !== null;
            if (targetDebug.visible && runtime) {
                targetDebug.position.copy(runtime.target.position);
            }
        }

        const nextPathDebugKey =
            animalPathfindingDebugVisible && runtime?.phase === 'moving'
                ? dogDebugPathKey(runtime.path)
                : '';

        if (nextPathDebugKey !== pathDebugKeyRef.current) {
            pathDebugKeyRef.current = nextPathDebugKey;
            setPathDebugPoints(
                animalPathfindingDebugVisible && runtime?.phase === 'moving'
                    ? runtime.path.map(dogDebugPathPoint)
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
            catPresenceEntries: faunaWorld.getSpeciesPresences('Cat'),
            currentTarget: runtime.target,
            habitat,
            now,
            random,
            timeOfDay,
            weather,
        });

        if (
            isDogSettledAtNightDogHouse(runtime, target, timeOfDay) ||
            group.position.distanceTo(target.position) < 0.08
        ) {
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

    function stationaryTarget(from: Vector3): DogTarget {
        return {
            behavior: 'roam',
            id: `stop:${habitat.id}`,
            position: from
                .clone()
                .setY(getDogWalkYAt(from, habitat.groundSurfaces)),
        };
    }

    function planMovement(
        target: DogTarget,
        from: Vector3,
        fromTarget: DogTarget | undefined,
        priority: 'background' | 'interaction',
        fallback?: DogTarget,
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

        const setAnimation = (nextAnimation: DogAnimationName) => {
            if (activeAnimationRef.current === nextAnimation) {
                return;
            }
            activeAnimationRef.current = nextAnimation;
            setActiveAnimation(nextAnimation);
        };
        const syncWalkAnimationSpeed = (nextRuntime: DogRuntimeState) => {
            const walkAction = actions.Dog_Walk;
            if (walkAction) {
                walkAction.timeScale = dogWalkAnimationTimeScale(
                    nextRuntime,
                    walkAction,
                );
            }
        };

        if (!runtime) {
            runtime = makeSettledState({
                now,
                random,
                target: habitat.dogHouse,
                timeOfDay,
                weather,
            });
            runtimeRef.current = runtime;
            group.position.copy(habitat.dogHouse.position);
            if (habitat.dogHouse.facingYaw !== undefined) {
                group.rotation.y = habitat.dogHouse.facingYaw;
            }
        }

        const terrainChange = pathTask.consumeTerrainChange();
        if (terrainChange && runtime.phase === 'moving') {
            const oldTarget = runtime.target;
            let target: DogTarget | undefined = oldTarget;
            if (oldTarget.behavior === 'doghouse') target = habitat.dogHouse;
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
                gardenAvatarAnimalPetRequest.species === 'Dog' &&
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
            } satisfies DogTarget;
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
            animalDebugCommand.species === 'Dog'
        ) {
            lastDebugCommandSequenceRef.current = animalDebugCommand.sequence;

            if (
                !animalDebugCommand.targetId ||
                animalDebugCommand.targetId === habitat.id
            ) {
                const target = chooseDebugTarget({
                    behavior: animalDebugCommand.behavior,
                    birdGroundEntries: groundBirdEntries(faunaWorld),
                    catPresenceEntries: faunaWorld.getSpeciesPresences('Cat'),
                    habitat,
                    now,
                    random,
                    timeOfDay,
                    weather,
                });

                if (target) {
                    if (
                        isDogSettledAtNightDogHouse(
                            runtime,
                            target,
                            timeOfDay,
                        ) ||
                        group.position.distanceTo(target.position) < 0.08
                    ) {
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
            setAnimation(getDogAnimationName(runtime));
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
                    MathUtils.clamp(progress + dogWalkLookAheadProgress, 0, 1),
                ),
                delta,
                dogWalkTurnDamping,
            );
            group.rotation.x = 0;
            group.rotation.z =
                Math.sin(now * 10.5 + habitat.seed) * dogWalkRollAmount;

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

        setAnimation(getDogAnimationName(runtime));
        syncWalkAnimationSpeed(runtime);

        copyDogSettledPosition(group.position, runtime.target, timeOfDay);
        if (
            runtime.target.behavior === 'doghouse' ||
            runtime.target.behavior === 'cover'
        ) {
            group.position.y += Math.sin(now * 2.2 + habitat.seed) * 0.009;
        }
        group.rotation.x = 0;
        group.rotation.z =
            runtime.target.behavior === 'chase-bird'
                ? Math.sin(now * 4.2 + habitat.seed) * 0.032
                : 0;

        if (runtime.target.lookAtPosition) {
            facePosition(group, runtime.target.lookAtPosition, delta);
        } else if (runtime.target.facingYaw !== undefined) {
            faceYaw(group, runtime.target.facingYaw, delta);
        }

        const shouldMoveToCover =
            shouldDogSeekCover(timeOfDay, weather) &&
            runtime.target.behavior !== 'cover' &&
            runtime.target.behavior !== 'doghouse';

        if (!shouldMoveToCover && now < runtime.dwellUntil) {
            return;
        }

        const target = chooseNextTarget({
            birdGroundEntries: groundBirdEntries(faunaWorld),
            catPresenceEntries: faunaWorld.getSpeciesPresences('Cat'),
            habitat,
            now,
            random,
            timeOfDay,
            weather,
        });
        if (
            isDogSettledAtNightDogHouse(runtime, target, timeOfDay) ||
            group.position.distanceTo(target.position) < 0.08
        ) {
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
                species: 'Dog',
                behavior: runtime.target.behavior,
                position: roundDogDebugPoint(group.position),
                updatedAt: now,
            });
        }
    });

    useFaunaRenderFrame(({ elapsed: frameElapsed }, delta) => {
        const runtime = runtimeRef.current;
        const group = groupRef.current;
        const now = frameElapsed;
        if (runtime && shouldPoseDog()) {
            updateDogWalkPose({
                delta,
                moving: runtime.phase === 'moving',
                rig: dogModel.rig,
                walkDistance:
                    runtime.phase === 'moving'
                        ? runtime.pathDistance *
                          MathUtils.clamp(
                              (now - runtime.startedAt) / runtime.duration,
                              0,
                              1,
                          )
                        : 0,
            });
        }

        if (group && updateActorGroundingShadow) {
            updateActorGroundingShadow({
                actorY: group.position.y,
                receiverY: getDogWalkYAt(
                    group.position,
                    habitat.groundSurfaces,
                ),
                visible: group.visible && dogModel.scene.visible,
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
                createDogDebugEntry({ group, habitat, now, runtime }),
            );
        }
    });

    return (
        <>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: Three.js element is interactive */}
            <group
                ref={groupRef}
                scale={dogScale}
                onPointerDown={handlePointerDown}
                onClick={handleClick}
                onPointerOver={handlePointerOver}
            >
                <group rotation={[0, dogVisualYawOffset, 0]}>
                    <primitive object={dogModel.scene} />
                </group>
            </group>
            <AnimalPetHearts
                actorRef={groupRef}
                offsetY={0.9}
                targetId={habitat.id}
            />
            {speechMessage ? (
                <ActorSpeechBubble
                    actorRef={groupRef}
                    message={speechMessage}
                    offsetY={dogSpeechBubbleOffsetY}
                />
            ) : null}
            <AnimalTargetDebugMarker ref={targetDebugRef} color="#f59e0b" />
            <AnimalPathDebugIndicator
                color="#f59e0b"
                points={pathDebugPoints}
                visible={animalPathfindingDebugVisible}
            />
        </>
    );
}

function resolveDogWeather({
    gameWeather,
    weatherDisabled,
    weatherNow,
    weatherOverride,
}: {
    gameWeather: GameState['weather'];
    weatherDisabled: boolean;
    weatherNow: DogWeather | null | undefined;
    weatherOverride: DogWeatherOverride | undefined;
}) {
    if (weatherDisabled) {
        return clearDogWeather;
    }

    if (weatherOverride) {
        return { ...clearDogWeather, ...weatherOverride };
    }

    if (!weatherNow && !gameWeather) {
        return undefined;
    }

    return { ...clearDogWeather, ...weatherNow, ...gameWeather };
}

export function Dogs({
    farmId,
    stacks,
    weather,
    weatherDisabled = false,
}: {
    farmId?: number | null;
    stacks: Stack[] | undefined;
    weather?: DogWeatherOverride;
    weatherDisabled?: boolean;
}) {
    const { data: blockData } = useBlockData();
    const gameWeather = useGameState((state) => state.weather);
    const { data: weatherNow } = useWeatherNow(
        !weatherDisabled && !weather,
        farmId,
    );
    const dogWeather = resolveDogWeather({
        gameWeather,
        weatherDisabled,
        weatherNow,
        weatherOverride: weather,
    });
    const habitats = useMemo(
        () => createDogHabitats(stacks, blockData),
        [blockData, stacks],
    );
    useSceneTimeInvalidation('fauna:dogs', habitats.length > 0);

    if (habitats.length <= 0) {
        return null;
    }

    return (
        <>
            {habitats.map((habitat) => (
                <Dog key={habitat.id} habitat={habitat} weather={dogWeather} />
            ))}
        </>
    );
}
