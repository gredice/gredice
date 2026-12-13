import type { BlockData } from '@gredice/client';
import { getGardenBlockFootprintOffsets } from '@gredice/js/gardenBlocks';
import { isWinterIce, winterAnimalNames } from '@gredice/js/winterCollection';
import type { Stack } from '../../types/Stack';
import { getStackBlockHeight } from '../../utils/stackHeightCore';
import type {
    AnimalMovementCell,
    AnimalMovementSurface,
} from '../animals/animalMovementTerrain';
import {
    getAnimalMovementSurfaceHeight,
    isAnimalGroundBlockName,
    isAnimalWaterBlockName,
} from '../animals/animalMovementTerrain';
import { findCatPath } from '../cats/catPathfinding';
import {
    doesFenceOwnMixedSpan,
    doesFenceOwnSpan,
    type FenceBlockName,
    type FenceGateBlockName,
    type FenceTopologyBlockName,
    isFenceBlockName,
    isFenceGateBlockName,
    isFenceTopologyBlockName,
    resolveFenceConnection,
} from '../fenceConnections';
import { isFenceGateOpen } from '../fenceGateState';
import { getSlopedGroundNormalizedHeight } from '../groundSurfaceHeight';
import {
    getStackedOnWalkwayPlacementYOffset,
    getWalkwayVisualTopOffset,
    isWalkwayBlockName,
    isWaterCoveredByWalkway,
} from '../walkwayPlacement';

export type GardenAvatarPoint = {
    x: number;
    y: number;
    z: number;
};

export type GardenAvatarCollisionWorld = {
    blockedCells: AnimalMovementCell[];
    hasIce?: boolean;
    hasSnowSteps?: boolean;
    surfaces: GardenAvatarMovementSurface[];
    spatialIndex?: GardenAvatarCollisionSpatialIndex;
};

export type GardenAvatarCollisionSpatialIndex = Readonly<{
    bucketSize: number;
    blockedCellsByBucket: ReadonlyMap<string, readonly AnimalMovementCell[]>;
    surfacesByBucket: ReadonlyMap<
        string,
        readonly GardenAvatarMovementSurface[]
    >;
}>;

export type GardenAvatarCollisionCandidates = Readonly<{
    blockedCells: readonly AnimalMovementCell[];
    surfaces: readonly GardenAvatarMovementSurface[];
}>;

export type GardenAvatarMovementSurface = AnimalMovementSurface & {
    debugLabel?: string;
    bottomY?: number;
    halfDepth?: number;
    halfWidth?: number;
    roamable?: boolean;
    roamBlockedCells?: AnimalMovementCell[];
    rotation?: number;
    slopeBlockName?: string;
};

export const gardenAvatarRadius = 0.153;
export const gardenAvatarStandingCollisionHeight = 1.12;
export const gardenAvatarCrouchingCollisionHeight = 0.66;
export const gardenAvatarMaxStepHeight = 0.42;
export const gardenAvatarMaxJumpClimbHeight = 0.95;

const terrainHalfSize = 0.5;
const collisionEpsilon = 0.0001;
const maxMovementSubstep = 0.08;
const gardenAvatarCollisionBucketSize = 2;
const dynamicGardenActorBlockNames = new Set(['Cow', ...winterAnimalNames]);
const diagonalSample = gardenAvatarRadius * Math.SQRT1_2;
const collisionSamples = [
    { x: 0, z: 0 },
    { x: gardenAvatarRadius, z: 0 },
    { x: -gardenAvatarRadius, z: 0 },
    { x: 0, z: gardenAvatarRadius },
    { x: 0, z: -gardenAvatarRadius },
    { x: diagonalSample, z: diagonalSample },
    { x: diagonalSample, z: -diagonalSample },
    { x: -diagonalSample, z: diagonalSample },
    { x: -diagonalSample, z: -diagonalSample },
];

function cellKey(cell: Pick<AnimalMovementCell, 'x' | 'z'>) {
    return `${Math.round(cell.x)}:${Math.round(cell.z)}`;
}

function collisionBucketKey(x: number, z: number, bucketSize: number) {
    return `${Math.floor(x / bucketSize)}:${Math.floor(z / bucketSize)}`;
}

function appendCollisionBucketValue<T>(
    buckets: Map<string, T[]>,
    key: string,
    value: T,
) {
    const bucket = buckets.get(key);
    if (bucket) {
        bucket.push(value);
        return;
    }
    buckets.set(key, [value]);
}

function getSurfaceAxisAlignedExtents(surface: GardenAvatarMovementSurface) {
    const halfWidth = surface.halfWidth ?? terrainHalfSize;
    const halfDepth = surface.halfDepth ?? terrainHalfSize;
    const rotation = surface.rotation ?? 0;
    const cos = Math.abs(Math.cos(rotation));
    const sin = Math.abs(Math.sin(rotation));
    return {
        x: halfWidth * cos + halfDepth * sin,
        z: halfWidth * sin + halfDepth * cos,
    };
}

export function createGardenAvatarCollisionSpatialIndex({
    blockedCells,
    bucketSize = gardenAvatarCollisionBucketSize,
    surfaces,
}: {
    blockedCells: readonly AnimalMovementCell[];
    bucketSize?: number;
    surfaces: readonly GardenAvatarMovementSurface[];
}): GardenAvatarCollisionSpatialIndex {
    const blockedCellsByBucket = new Map<string, AnimalMovementCell[]>();
    const surfacesByBucket = new Map<string, GardenAvatarMovementSurface[]>();

    for (const cell of blockedCells) {
        const minBucketX = Math.floor(
            (cell.x - terrainHalfSize - gardenAvatarRadius) / bucketSize,
        );
        const maxBucketX = Math.floor(
            (cell.x + terrainHalfSize + gardenAvatarRadius) / bucketSize,
        );
        const minBucketZ = Math.floor(
            (cell.z - terrainHalfSize - gardenAvatarRadius) / bucketSize,
        );
        const maxBucketZ = Math.floor(
            (cell.z + terrainHalfSize + gardenAvatarRadius) / bucketSize,
        );
        for (let bucketX = minBucketX; bucketX <= maxBucketX; bucketX += 1) {
            for (
                let bucketZ = minBucketZ;
                bucketZ <= maxBucketZ;
                bucketZ += 1
            ) {
                appendCollisionBucketValue(
                    blockedCellsByBucket,
                    `${bucketX}:${bucketZ}`,
                    cell,
                );
            }
        }
    }

    for (const surface of surfaces) {
        const extents = getSurfaceAxisAlignedExtents(surface);
        const minBucketX = Math.floor(
            (surface.x - extents.x - gardenAvatarRadius) / bucketSize,
        );
        const maxBucketX = Math.floor(
            (surface.x + extents.x + gardenAvatarRadius) / bucketSize,
        );
        const minBucketZ = Math.floor(
            (surface.z - extents.z - gardenAvatarRadius) / bucketSize,
        );
        const maxBucketZ = Math.floor(
            (surface.z + extents.z + gardenAvatarRadius) / bucketSize,
        );
        for (let bucketX = minBucketX; bucketX <= maxBucketX; bucketX += 1) {
            for (
                let bucketZ = minBucketZ;
                bucketZ <= maxBucketZ;
                bucketZ += 1
            ) {
                appendCollisionBucketValue(
                    surfacesByBucket,
                    `${bucketX}:${bucketZ}`,
                    surface,
                );
            }
        }
    }

    return { bucketSize, blockedCellsByBucket, surfacesByBucket };
}

export function getGardenAvatarCollisionCandidates(
    world: GardenAvatarCollisionWorld,
    position: Pick<GardenAvatarPoint, 'x' | 'z'>,
): GardenAvatarCollisionCandidates {
    const index = world.spatialIndex;
    if (!index) {
        return {
            blockedCells: world.blockedCells,
            surfaces: world.surfaces,
        };
    }

    const key = collisionBucketKey(position.x, position.z, index.bucketSize);
    return {
        blockedCells: index.blockedCellsByBucket.get(key) ?? [],
        surfaces: index.surfacesByBucket.get(key) ?? [],
    };
}

export function createIndexedGardenAvatarCollisionWorld({
    blockedCells,
    surfaces,
}: {
    blockedCells: AnimalMovementCell[];
    surfaces: GardenAvatarMovementSurface[];
}): GardenAvatarCollisionWorld {
    return {
        blockedCells,
        hasIce: surfaces.some((surface) =>
            isWinterIce(surface.sourceBlockName),
        ),
        surfaces,
        hasSnowSteps: surfaces.some(
            (surface) => surface.sourceBlockName === 'WinterSnowSteps',
        ),
        spatialIndex: createGardenAvatarCollisionSpatialIndex({
            blockedCells,
            surfaces,
        }),
    };
}

export function getGardenAvatarSurfaceY(
    position: Pick<GardenAvatarPoint, 'x' | 'z'>,
    surface: GardenAvatarMovementSurface,
) {
    if (!surface.slopeBlockName || surface.bottomY === undefined) {
        return surface.y;
    }

    const rotation = surface.rotation ?? 0;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const dx = position.x - surface.x;
    const dz = position.z - surface.z;
    const localX = dx * cos - dz * sin;
    const localZ = dx * sin + dz * cos;
    return getAnimalMovementSurfaceHeight(surface, localX, localZ);
}

function getHighestSurfaceYAt(
    position: Pick<GardenAvatarPoint, 'x' | 'z'>,
    surfaces: readonly GardenAvatarMovementSurface[],
    currentGroundY: number,
    collisionHeight: number,
    allowNonRoamableSupport: boolean,
) {
    let selectedY: number | null = null;

    for (const surface of surfaces) {
        if (!allowNonRoamableSupport && surface.roamable === false) {
            continue;
        }
        const rotation = surface.rotation ?? 0;
        const cos = Math.cos(rotation);
        const sin = Math.sin(rotation);
        const dx = position.x - surface.x;
        const dz = position.z - surface.z;
        const localX = dx * cos + dz * sin;
        const localZ = -dx * sin + dz * cos;
        const insideSurface =
            Math.abs(localX) <=
                (surface.halfWidth ?? terrainHalfSize) + collisionEpsilon &&
            Math.abs(localZ) <=
                (surface.halfDepth ?? terrainHalfSize) + collisionEpsilon;
        const clearsOverhead =
            surface.bottomY === undefined ||
            surface.bottomY <= currentGroundY + collisionHeight;

        const surfaceY = getGardenAvatarSurfaceY(position, surface);

        if (
            insideSurface &&
            clearsOverhead &&
            surfaceY > (selectedY ?? Number.NEGATIVE_INFINITY)
        ) {
            selectedY = surfaceY;
        }
    }

    return selectedY;
}

function circleIntersectsCell(
    position: Pick<GardenAvatarPoint, 'x' | 'z'>,
    cell: AnimalMovementCell,
) {
    const dx = Math.max(Math.abs(position.x - cell.x) - terrainHalfSize, 0);
    const dz = Math.max(Math.abs(position.z - cell.z) - terrainHalfSize, 0);
    return (
        dx * dx + dz * dz <
        gardenAvatarRadius * gardenAvatarRadius - collisionEpsilon
    );
}

function circleIntersectsSurface(
    position: Pick<GardenAvatarPoint, 'x' | 'z'>,
    surface: GardenAvatarMovementSurface,
) {
    const rotation = surface.rotation ?? 0;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const dx = position.x - surface.x;
    const dz = position.z - surface.z;
    const localX = dx * cos + dz * sin;
    const localZ = -dx * sin + dz * cos;
    const halfWidth = surface.halfWidth ?? terrainHalfSize;
    const halfDepth = surface.halfDepth ?? terrainHalfSize;
    const closestX = Math.min(Math.max(localX, -halfWidth), halfWidth);
    const closestZ = Math.min(Math.max(localZ, -halfDepth), halfDepth);
    const distanceX = localX - closestX;
    const distanceZ = localZ - closestZ;

    return (
        distanceX * distanceX + distanceZ * distanceZ <=
        gardenAvatarRadius * gardenAvatarRadius + collisionEpsilon
    );
}

export function getGardenAvatarCeilingY({
    collisionHeight,
    position,
    world,
}: {
    collisionHeight: number;
    position: GardenAvatarPoint;
    world: GardenAvatarCollisionWorld;
}) {
    let ceilingY: number | null = null;
    const candidates = getGardenAvatarCollisionCandidates(world, position);

    for (const surface of candidates.surfaces) {
        if (
            surface.bottomY === undefined ||
            surface.bottomY <=
                position.y + collisionHeight + collisionEpsilon ||
            !circleIntersectsSurface(position, surface)
        ) {
            continue;
        }

        const candidate = surface.bottomY - collisionHeight;
        ceilingY =
            ceilingY === null ? candidate : Math.min(ceilingY, candidate);
    }

    return ceilingY;
}

export function getGardenAvatarGroundY({
    allowNonRoamableSupport = true,
    collisionHeight = gardenAvatarStandingCollisionHeight,
    currentGroundY,
    maxStepHeight = gardenAvatarMaxStepHeight,
    position,
    world,
}: {
    allowNonRoamableSupport?: boolean;
    collisionHeight?: number;
    currentGroundY: number;
    maxStepHeight?: number;
    position: Pick<GardenAvatarPoint, 'x' | 'z'>;
    world: GardenAvatarCollisionWorld;
}) {
    const candidates = getGardenAvatarCollisionCandidates(world, position);
    if (
        candidates.blockedCells.some((cell) =>
            circleIntersectsCell(position, cell),
        )
    ) {
        return null;
    }

    // A single course is as high as a climbable terrain tile. Treat it as
    // a wall while walking, but preserve jumping and standing on top.
    if (
        maxStepHeight <= gardenAvatarMaxStepHeight &&
        candidates.surfaces.some(
            (surface) =>
                surface.sourceBlockName === 'WinterIceBricks' &&
                surface.y > currentGroundY + collisionEpsilon &&
                (surface.bottomY ?? 0) < currentGroundY + collisionHeight &&
                circleIntersectsSurface(position, surface),
        )
    )
        return null;

    const sampleHeights: number[] = [];
    for (const sample of collisionSamples) {
        const surfaceY = getHighestSurfaceYAt(
            {
                x: position.x + sample.x,
                z: position.z + sample.z,
            },
            candidates.surfaces,
            currentGroundY,
            collisionHeight,
            allowNonRoamableSupport,
        );
        sampleHeights.push(surfaceY ?? 0);
    }

    const maxHeight = Math.max(...sampleHeights);
    if (maxHeight - currentGroundY > maxStepHeight) {
        return null;
    }

    const slopedCenterHeight = candidates.surfaces.reduce<number | null>(
        (selectedY, surface) => {
            if (
                !surface.slopeBlockName ||
                surface.roamable === false ||
                !circleIntersectsSurface(position, surface) ||
                (surface.bottomY !== undefined &&
                    surface.bottomY > currentGroundY + collisionHeight)
            ) {
                return selectedY;
            }

            const surfaceY = getGardenAvatarSurfaceY(position, surface);
            return selectedY === null
                ? surfaceY
                : Math.max(selectedY, surfaceY);
        },
        null,
    );

    return slopedCenterHeight === null
        ? maxHeight
        : Math.max(sampleHeights[0] ?? 0, slopedCenterHeight);
}

/**
 * Checks the actor's live vertical collision envelope rather than treating
 * every horizontally overlapping proxy as a full-height blocker.
 */
export function doesGardenAvatarCollisionEnvelopeOverlap({
    collisionHeight = gardenAvatarStandingCollisionHeight,
    position,
    world,
}: {
    collisionHeight?: number;
    position: GardenAvatarPoint;
    world: GardenAvatarCollisionWorld;
}) {
    const candidates = getGardenAvatarCollisionCandidates(world, position);
    if (
        candidates.blockedCells.some((cell) =>
            circleIntersectsCell(position, cell),
        )
    ) {
        // Blocked cells do not carry vertical bounds, so retain their existing
        // full-column collision contract.
        return true;
    }

    const actorBottomY = position.y;
    const actorTopY = actorBottomY + collisionHeight;
    return candidates.surfaces.some((surface) => {
        if (
            surface.roamable !== false ||
            surface.bottomY === undefined ||
            !circleIntersectsSurface(position, surface)
        ) {
            return false;
        }
        const surfaceY = getGardenAvatarSurfaceY(position, surface);
        const surfaceBottomY = Math.min(surface.bottomY, surfaceY);
        const surfaceTopY = Math.max(surface.bottomY, surfaceY);
        if (surfaceTopY - surfaceBottomY <= collisionEpsilon) {
            return false;
        }
        return (
            actorBottomY < surfaceTopY - collisionEpsilon &&
            actorTopY > surfaceBottomY + collisionEpsilon
        );
    });
}

function tryMove(
    position: GardenAvatarPoint,
    x: number,
    z: number,
    world: GardenAvatarCollisionWorld,
    maxStepHeight: number,
    collisionHeight: number,
    gliding = false,
) {
    const walking = maxStepHeight <= gardenAvatarMaxStepHeight;
    if (
        (gliding ||
            (walking && isGardenAvatarOnIce(world, position, position.y))) &&
        !hasGlideSupport(world, position, x, z, gliding)
    )
        return null;
    if (
        walking &&
        world.hasSnowSteps &&
        !canCrossSnowSteps(world, position, x, z)
    )
        return null;
    const groundY = getGardenAvatarGroundY({
        collisionHeight,
        currentGroundY: position.y,
        maxStepHeight,
        position: { x, z },
        world,
    });
    // The avatar radius can reach a raised neighbour before the centre
    // changes tiles. A glide must not carry the avatar up that ledge.
    if (
        groundY === null ||
        (gliding && Math.abs(groundY - position.y) > collisionEpsilon)
    ) {
        return null;
    }
    return { x, y: groundY, z };
}

export type GardenAvatarHorizontalMovementInput = Readonly<{
    collisionHeight?: number;
    gliding?: boolean;
    deltaX: number;
    deltaZ: number;
    maxStepHeight?: number;
    position: GardenAvatarPoint;
    world: GardenAvatarCollisionWorld;
}>;

export function resolveGardenAvatarHorizontalMovement({
    collisionHeight = gardenAvatarStandingCollisionHeight,
    gliding = false,
    deltaX,
    deltaZ,
    maxStepHeight = gardenAvatarMaxStepHeight,
    position,
    world,
}: GardenAvatarHorizontalMovementInput) {
    const distance = Math.hypot(deltaX, deltaZ);
    const steps = Math.max(1, Math.ceil(distance / maxMovementSubstep));
    const stepX = deltaX / steps;
    const stepZ = deltaZ / steps;
    let current = { ...position };
    let collided = false;

    for (let step = 0; step < steps; step += 1) {
        const combined = tryMove(
            current,
            current.x + stepX,
            current.z + stepZ,
            world,
            maxStepHeight,
            collisionHeight,
            gliding,
        );
        if (combined) {
            current = combined;
            continue;
        }

        collided = true;
        const xOnly = tryMove(
            current,
            current.x + stepX,
            current.z,
            world,
            maxStepHeight,
            collisionHeight,
            gliding,
        );
        const zOnly = tryMove(
            current,
            current.x,
            current.z + stepZ,
            world,
            maxStepHeight,
            collisionHeight,
            gliding,
        );

        if (xOnly && zOnly) {
            current = Math.abs(stepX) >= Math.abs(stepZ) ? xOnly : zOnly;
        } else if (xOnly) {
            current = xOnly;
        } else if (zOnly) {
            current = zOnly;
        }
    }

    return { collided, position: current };
}

const narrowAvatarCollisionFootprints: Record<
    string,
    { depth: number; height?: number; width: number }
> = {
    BirdHouse: { depth: 0.34, width: 0.34 },
    DeadTreeTall: { depth: 0.3, width: 0.42 },
    PalmTree: { depth: 0.34, width: 0.34 },
    Pine: { depth: 0.42, width: 0.42 },
    PineAdvent: { depth: 0.42, width: 0.42 },
    ShovelSmall: { depth: 0.14, width: 0.24 },
    Tree: { depth: 0.42, width: 0.42 },
};

const avatarCollisionSizeRelaxation = 0.12;
const minimumAvatarCollisionSize = 0.12;
type FenceCollisionProfile = {
    height: number;
    picketSpacing?: number;
    postDepth: number;
    postWidth: number;
    railHeight?: number;
    railThickness: number;
};

const fenceCollisionProfiles: Record<FenceBlockName, FenceCollisionProfile> = {
    Fence: {
        height: 0.55,
        postDepth: 0.15,
        postWidth: 0.15,
        railThickness: 0.15,
    },
    WhiteFence: {
        height: 0.72,
        picketSpacing: 0.25,
        postDepth: 0.045,
        postWidth: 0.215,
        railThickness: 0.04,
    },
    StoneFence: {
        height: 0.68,
        postDepth: 0.28,
        postWidth: 0.28,
        railHeight: 0.48,
        railThickness: 0.16,
    },
    PolishedStoneFence: {
        height: 0.68,
        postDepth: 0.28,
        postWidth: 0.28,
        railHeight: 0.48,
        railThickness: 0.28,
    },
};

type FenceGateCollisionProfile = {
    height: number;
    leafThickness: number;
    postDepth: number;
    postWidth: number;
    postOffset?: number;
    leafHalfLength?: number;
};

const fenceGateCollisionProfiles: Record<
    FenceGateBlockName,
    FenceGateCollisionProfile
> = {
    AutumnFenceGate: {
        height: 0.72,
        leafThickness: 0.09,
        postDepth: 0.16,
        postWidth: 0.16,
    },
    WinterGate: {
        height: 0.77,
        leafThickness: 0.09,
        postDepth: 0.145,
        postWidth: 0.13,
        postOffset: 0.374,
        leafHalfLength: 0.3,
    },
    FenceGate: {
        height: 0.72,
        leafThickness: 0.09,
        postDepth: 0.16,
        postWidth: 0.16,
    },
    WhiteFenceGate: {
        height: 0.72,
        leafThickness: 0.055,
        postDepth: 0.08,
        postWidth: 0.14,
    },
    StoneFenceGate: {
        height: 0.68,
        leafThickness: 0.18,
        postDepth: 0.28,
        postWidth: 0.28,
    },
    PolishedStoneFenceGate: {
        height: 0.68,
        leafThickness: 0.055,
        postDepth: 0.28,
        postWidth: 0.28,
    },
};

const hazelLightArchName = 'HazelLightArch';
const hazelLightArchPostOffset = 0.443;
const hazelLightArchPostHalfSize = 0.052;
const gardenAvatarWalkableOverlayBlockNames = new Set([
    'MulchCoconut',
    'MulchHey',
    'MulchWood',
]);

export function isGardenAvatarWalkableOverlayBlockName(name: string) {
    return gardenAvatarWalkableOverlayBlockNames.has(name);
}

function positiveDimension(value: unknown, fallback: number) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0
        ? value
        : fallback;
}

function getAvatarCollisionFootprint(block: BlockData | undefined) {
    const spanWidth = positiveDimension(block?.attributes.spanWidth, 0.8);
    const spanDepth = positiveDimension(block?.attributes.spanDepth, 0.8);
    const declaredWidth = positiveDimension(
        block?.attributes.hitboxWidth,
        spanWidth,
    );
    const declaredDepth = positiveDimension(
        block?.attributes.hitboxDepth,
        spanDepth,
    );
    const narrow = block
        ? narrowAvatarCollisionFootprints[block.information.name]
        : undefined;

    return {
        depth: Math.min(
            Math.max(
                minimumAvatarCollisionSize,
                declaredDepth - avatarCollisionSizeRelaxation,
            ),
            narrow?.depth ?? Number.POSITIVE_INFINITY,
        ),
        height: Math.min(
            positiveDimension(
                block?.attributes.hitboxHeight,
                positiveDimension(block?.attributes.height, 0.8),
            ),
            narrow?.height ?? Number.POSITIVE_INFINITY,
        ),
        width: Math.min(
            Math.max(
                minimumAvatarCollisionSize,
                declaredWidth - avatarCollisionSizeRelaxation,
            ),
            narrow?.width ?? Number.POSITIVE_INFINITY,
        ),
    };
}

function fenceLayerKey(
    stack: { position: Pick<GardenAvatarPoint, 'x' | 'z'> },
    blockIndex: number,
) {
    return `${stack.position.x}:${stack.position.z}:${blockIndex}`;
}

function createFenceCollisionSurfaces({
    blockName,
    blockIndex,
    bottomY,
    fenceLayers,
    profile,
    rotation,
    stack,
}: {
    blockName: FenceBlockName;
    blockIndex: number;
    bottomY: number;
    fenceLayers: ReadonlyMap<string, FenceTopologyBlockName>;
    profile: FenceCollisionProfile;
    rotation: number;
    stack: Stack;
}) {
    const railHalfLength = (0.5 - profile.postWidth / 2) / 2;
    const railCenterOffset = (0.5 + profile.postWidth / 2) / 2;
    const roamBlockedCells = [{ x: stack.position.x, z: stack.position.z }];
    const shared: Pick<
        GardenAvatarMovementSurface,
        'bottomY' | 'debugLabel' | 'kind' | 'roamable' | 'rotation' | 'y'
    > = {
        bottomY,
        debugLabel: blockName,
        kind: 'ground',
        roamable: false,
        rotation: 0,
        y: bottomY + profile.height,
    };
    const directions = [
        { x: 1, z: 0 },
        { x: -1, z: 0 },
        { x: 0, z: 1 },
        { x: 0, z: -1 },
    ];
    const adjacentDirections = directions.flatMap((direction) => {
        const neighbor = {
            position: {
                x: stack.position.x + direction.x,
                z: stack.position.z + direction.z,
            },
        };
        const neighborName = fenceLayers.get(
            fenceLayerKey(neighbor, blockIndex),
        );
        return neighborName ? [{ ...direction, neighborName }] : [];
    });
    const connectedDirections = adjacentDirections.filter(({ neighborName }) =>
        doesFenceOwnSpan(blockName, neighborName),
    );
    const fallbackAlongX = rotation % 2 === 0;
    const connection = resolveFenceConnection(
        {
            e: connectedDirections.some(
                (direction) => direction.x === 0 && direction.z === -1,
            ),
            n: connectedDirections.some(
                (direction) => direction.x === 1 && direction.z === 0,
            ),
            s: connectedDirections.some(
                (direction) => direction.x === -1 && direction.z === 0,
            ),
            total: connectedDirections.length,
            w: connectedDirections.some(
                (direction) => direction.x === 0 && direction.z === 1,
            ),
        },
        rotation,
    );
    const centerAlongX = connection.rotation % 2 === 0;
    const surfaces: GardenAvatarMovementSurface[] = [];
    const addPicket = (
        x: number,
        z: number,
        alongX: boolean,
        blockedCells: GardenAvatarMovementSurface['roamBlockedCells'] = [],
    ) => {
        surfaces.push({
            ...shared,
            halfDepth: (alongX ? profile.postDepth : profile.postWidth) / 2,
            halfWidth: (alongX ? profile.postWidth : profile.postDepth) / 2,
            roamBlockedCells: blockedCells,
            x,
            z,
        });
    };
    addPicket(
        stack.position.x,
        stack.position.z,
        centerAlongX,
        roamBlockedCells,
    );

    for (const direction of connectedDirections) {
        const alongX = direction.x !== 0;
        const addRail = (centerDistance: number, halfLength: number) => {
            surfaces.push({
                ...shared,
                halfDepth: alongX ? profile.railThickness / 2 : halfLength,
                halfWidth: alongX ? halfLength : profile.railThickness / 2,
                roamBlockedCells: [],
                x: stack.position.x + direction.x * centerDistance,
                y: bottomY + (profile.railHeight ?? profile.height),
                z: stack.position.z + direction.z * centerDistance,
            });
        };
        const ownsMixedSpan = doesFenceOwnMixedSpan(
            blockName,
            direction.neighborName,
        );
        addRail(railCenterOffset, railHalfLength);
        if (ownsMixedSpan) {
            addRail(0.75, 0.25);
        }
        if (profile.picketSpacing) {
            const distances = ownsMixedSpan
                ? [profile.picketSpacing, 0.5, 0.75]
                : [profile.picketSpacing, 0.5];
            for (const distance of distances) {
                addPicket(
                    stack.position.x + direction.x * distance,
                    stack.position.z + direction.z * distance,
                    alongX,
                );
            }
        }
    }

    if (
        adjacentDirections.length === 0 &&
        connectedDirections.length === 0 &&
        profile.picketSpacing
    ) {
        for (const side of [-1, 1]) {
            addPicket(
                stack.position.x +
                    (fallbackAlongX ? side * profile.picketSpacing : 0),
                stack.position.z +
                    (fallbackAlongX ? 0 : side * profile.picketSpacing),
                fallbackAlongX,
            );
        }
        surfaces.push({
            ...shared,
            halfDepth: fallbackAlongX ? profile.railThickness / 2 : 0.25,
            halfWidth: fallbackAlongX ? 0.25 : profile.railThickness / 2,
            roamBlockedCells: [],
            x: stack.position.x,
            z: stack.position.z,
        });
    }

    return surfaces;
}

function createFenceGateCollisionSurfaces({
    block,
    bottomY,
    profile,
    stack,
}: {
    block: Stack['blocks'][number] & { name: FenceGateBlockName };
    bottomY: number;
    profile: FenceGateCollisionProfile;
    stack: Stack;
}) {
    const gateHalfWidth = profile.postOffset ?? 0.43;
    const leafHalfLength = profile.leafHalfLength ?? gateHalfWidth;
    const alongX = block.rotation % 2 === 0;
    const open = isFenceGateOpen(block);
    const shared: Pick<
        GardenAvatarMovementSurface,
        'bottomY' | 'debugLabel' | 'kind' | 'roamable' | 'rotation' | 'y'
    > = {
        bottomY,
        debugLabel: block.name,
        kind: 'ground',
        roamable: false,
        rotation: 0,
        y: bottomY + profile.height,
    };
    const surfaces: GardenAvatarMovementSurface[] = [-1, 1].map((side) => ({
        ...shared,
        halfDepth: profile.postDepth / 2,
        halfWidth: profile.postWidth / 2,
        roamBlockedCells: [],
        x: stack.position.x + (alongX ? side * gateHalfWidth : 0),
        z: stack.position.z + (alongX ? 0 : side * gateHalfWidth),
    }));

    if (!open) {
        surfaces.push({
            ...shared,
            halfDepth: alongX ? profile.leafThickness / 2 : leafHalfLength,
            halfWidth: alongX ? leafHalfLength : profile.leafThickness / 2,
            roamBlockedCells: [{ x: stack.position.x, z: stack.position.z }],
            x: stack.position.x,
            z: stack.position.z,
        });
        return surfaces;
    }

    const rotation = block.rotation * (Math.PI / 2);
    const localLeafCenter = { x: -leafHalfLength, z: leafHalfLength };
    surfaces.push({
        ...shared,
        halfDepth: alongX ? leafHalfLength : profile.leafThickness / 2,
        halfWidth: alongX ? profile.leafThickness / 2 : leafHalfLength,
        roamBlockedCells: [],
        x:
            stack.position.x +
            localLeafCenter.x * Math.cos(rotation) +
            localLeafCenter.z * Math.sin(rotation),
        z:
            stack.position.z -
            localLeafCenter.x * Math.sin(rotation) +
            localLeafCenter.z * Math.cos(rotation),
    });

    return surfaces;
}

function createHazelLightArchCollisionSurfaces({
    block,
    bottomY,
    height,
    stack,
}: {
    block: Stack['blocks'][number];
    bottomY: number;
    height: number;
    stack: Stack;
}) {
    const rotation = block.rotation * (Math.PI / 2);
    const sin = Math.sin(rotation);
    const cos = Math.cos(rotation);
    const renderedBottomY =
        bottomY + getStackedOnWalkwayPlacementYOffset(stack, block);

    return [-hazelLightArchPostOffset, hazelLightArchPostOffset].map(
        (offset, index) => ({
            bottomY: renderedBottomY,
            debugLabel: `${hazelLightArchName}.Post.${index + 1}`,
            halfDepth: hazelLightArchPostHalfSize,
            halfWidth: hazelLightArchPostHalfSize,
            kind: 'ground' as const,
            roamable: false,
            roamBlockedCells: [],
            rotation: 0,
            x: stack.position.x + offset * sin,
            y: renderedBottomY + height,
            z: stack.position.z + offset * cos,
        }),
    );
}

function getAvatarCollisionPlacement({
    block,
    rotation,
    stack,
}: {
    block: BlockData | undefined;
    rotation: number;
    stack: Stack;
}) {
    const offsets = getGardenBlockFootprintOffsets(block, rotation);
    const center = offsets.reduce(
        (sum, offset) => ({
            x: sum.x + offset.x / offsets.length,
            z: sum.z + offset.y / offsets.length,
        }),
        { x: 0, z: 0 },
    );

    return {
        roamBlockedCells: offsets.map((offset) => ({
            x: stack.position.x + offset.x,
            z: stack.position.z + offset.y,
        })),
        x: stack.position.x + center.x,
        z: stack.position.z + center.z,
    };
}

export function createGardenAvatarCollisionWorld({
    blockData,
    stacks,
}: {
    blockData: BlockData[] | null | undefined;
    stacks: Stack[] | undefined;
}): GardenAvatarCollisionWorld {
    const blockDataByName = new Map(
        blockData?.map((block) => [block.information.name, block]) ?? [],
    );
    const surfaces: GardenAvatarMovementSurface[] = [];
    const fenceLayers = new Map<string, FenceTopologyBlockName>();
    for (const stack of stacks ?? []) {
        for (const [blockIndex, block] of stack.blocks.entries()) {
            if (isFenceTopologyBlockName(block.name)) {
                fenceLayers.set(fenceLayerKey(stack, blockIndex), block.name);
            }
        }
    }

    for (const stack of stacks ?? []) {
        let stackHeight = 0;
        let waterSupportY: number | null = null;

        for (const [blockIndex, block] of stack.blocks.entries()) {
            const bottomY = stackHeight;
            stackHeight += getStackBlockHeight(
                blockData,
                stack,
                block,
                blockIndex,
            );

            if (isAnimalWaterBlockName(block.name)) {
                waterSupportY ??= bottomY;
                const coveredByWalkway = isWaterCoveredByWalkway(
                    stack,
                    blockIndex,
                );
                surfaces.push({
                    bottomY: waterSupportY,
                    halfDepth: terrainHalfSize,
                    halfWidth: terrainHalfSize,
                    kind: 'water',
                    roamable: false,
                    roamBlockedCells: coveredByWalkway
                        ? []
                        : [{ x: stack.position.x, z: stack.position.z }],
                    rotation: 0,
                    x: stack.position.x,
                    y: waterSupportY,
                    z: stack.position.z,
                });
                continue;
            }

            waterSupportY = null;
            // Roaming actors leave their home tiles, so placement must not
            // leave an invisible obstacle behind.
            if (dynamicGardenActorBlockNames.has(block.name)) {
                continue;
            }
            if (isFenceBlockName(block.name)) {
                const fenceProfile = fenceCollisionProfiles[block.name];
                surfaces.push(
                    ...createFenceCollisionSurfaces({
                        blockName: block.name,
                        blockIndex,
                        bottomY,
                        fenceLayers,
                        profile: fenceProfile,
                        rotation: block.rotation,
                        stack,
                    }),
                );
                continue;
            }
            if (isFenceGateBlockName(block.name)) {
                surfaces.push(
                    ...createFenceGateCollisionSurfaces({
                        block: { ...block, name: block.name },
                        bottomY,
                        profile: fenceGateCollisionProfiles[block.name],
                        stack,
                    }),
                );
                continue;
            }

            const isWalkableOverlay = isGardenAvatarWalkableOverlayBlockName(
                block.name,
            );
            const blockDefinition = blockDataByName.get(block.name);
            if (block.name === hazelLightArchName) {
                surfaces.push(
                    ...createHazelLightArchCollisionSurfaces({
                        block,
                        bottomY,
                        height: positiveDimension(
                            blockDefinition?.attributes.hitboxHeight,
                            positiveDimension(
                                blockDefinition?.attributes.height,
                                1.65,
                            ),
                        ),
                        stack,
                    }),
                );
                continue;
            }

            if (isWalkwayBlockName(block.name)) {
                surfaces.push({
                    bottomY,
                    halfDepth: terrainHalfSize,
                    halfWidth: terrainHalfSize,
                    kind: 'ground',
                    roamable: true,
                    rotation: 0,
                    x: stack.position.x,
                    y: bottomY + getWalkwayVisualTopOffset(stack, block),
                    z: stack.position.z,
                });
                continue;
            }

            const isTerrain = isAnimalGroundBlockName(block.name);
            const footprint = isTerrain
                ? { depth: 1, height: stackHeight - bottomY, width: 1 }
                : isWalkableOverlay
                  ? { depth: 1, height: stackHeight - bottomY, width: 1 }
                  : getAvatarCollisionFootprint(blockDefinition);
            const placement = isTerrain
                ? {
                      roamBlockedCells: undefined,
                      x: stack.position.x,
                      z: stack.position.z,
                  }
                : isWalkableOverlay
                  ? {
                        roamBlockedCells: undefined,
                        x: stack.position.x,
                        z: stack.position.z,
                    }
                  : getAvatarCollisionPlacement({
                        block: blockDefinition,
                        rotation: block.rotation,
                        stack,
                    });
            surfaces.push({
                bottomY,
                debugLabel: block.name,
                halfDepth: footprint.depth / 2,
                halfWidth: footprint.width / 2,
                kind: 'ground',
                roamable: isTerrain || isWalkableOverlay,
                roamBlockedCells: placement.roamBlockedCells,
                rotation: block.rotation * (Math.PI / 2),
                slopeBlockName: isTerrain ? block.name : undefined,
                sourceBlockName: block.name,
                x: placement.x,
                y: bottomY + footprint.height,
                z: placement.z,
            });
        }
    }

    return createIndexedGardenAvatarCollisionWorld({
        blockedCells: [],
        surfaces,
    });
}

export function getGardenAvatarRoamBlockedCells(
    world: GardenAvatarCollisionWorld,
) {
    const blocked = new Map<string, AnimalMovementCell>();
    const cells = [
        ...world.blockedCells,
        ...world.surfaces
            .filter((surface) => surface.roamable === false)
            .flatMap((surface) => surface.roamBlockedCells ?? [surface]),
    ];

    for (const cell of cells) {
        const rounded = { x: Math.round(cell.x), z: Math.round(cell.z) };
        blocked.set(cellKey(rounded), rounded);
    }

    return [...blocked.values()];
}

const walkableSurfacesByWorld = new WeakMap<
    GardenAvatarCollisionWorld,
    ReadonlyMap<string, GardenAvatarMovementSurface>
>();

function createWalkableSurfaceMap(world: GardenAvatarCollisionWorld) {
    const cached = walkableSurfacesByWorld.get(world);
    if (cached) return cached;
    const blockedKeys = new Set(
        getGardenAvatarRoamBlockedCells(world).map(cellKey),
    );
    const surfaces = new Map<string, GardenAvatarMovementSurface>();

    for (const surface of world.surfaces) {
        const key = cellKey(surface);
        const surfaceY = getGardenAvatarSurfaceY(surface, surface);
        if (
            surface.kind === 'ground' &&
            surface.roamable !== false &&
            !blockedKeys.has(key) &&
            (!surfaces.has(key) ||
                (surfaces.get(key)?.y ?? Number.NEGATIVE_INFINITY) < surfaceY)
        ) {
            surfaces.set(key, {
                ...surface,
                slopeBlockName:
                    surface.slopeBlockName &&
                    getSlopedGroundNormalizedHeight(
                        surface.slopeBlockName,
                        0,
                        0,
                    ) !== null
                        ? surface.slopeBlockName
                        : undefined,
                topY: surface.topY ?? surface.y,
                y: surfaceY,
            });
        }
    }

    // Indexed worlds are built as immutable snapshots of the committed stacks.
    if (world.spatialIndex) walkableSurfacesByWorld.set(world, surfaces);
    return surfaces;
}

// The walkable map belongs to the current stack snapshot. Editing an ice
// bridge immediately changes the available run, even during a glide.
export function isGardenAvatarOnIce(
    world: GardenAvatarCollisionWorld,
    position: Pick<GardenAvatarPoint, 'x' | 'z'>,
    groundY: number,
) {
    if (!world.hasIce) return false;
    const surface = createWalkableSurfaceMap(world).get(cellKey(position));
    return Boolean(
        surface &&
            isWinterIce(surface.sourceBlockName) &&
            Math.abs(surface.y - groundY) <= collisionEpsilon,
    );
}

// Snow stairs meet the two terraces at their ends. Their side faces
// and an unsupported landing cannot be used to skip the climb.
function canCrossSnowSteps(
    world: GardenAvatarCollisionWorld,
    from: GardenAvatarPoint,
    x: number,
    z: number,
) {
    const next = { x, z };
    const source = cellKey(from);
    const target = cellKey(next);
    if (source === target) return true;
    const surfaces = createWalkableSurfaceMap(world);
    const a = surfaces.get(source);
    const b = surfaces.get(target);
    for (const step of [a, b]) {
        if (step?.sourceBlockName !== 'WinterSnowSteps') continue;
        if (!a || !b) return false;
        const alongX = Math.abs(Math.cos(step.rotation ?? 0)) > 0.5;
        if (alongX ? a.z !== b.z : a.x !== b.x) return false;
        const entryY = getGardenAvatarSurfaceY(from, a);
        const exitY = getGardenAvatarSurfaceY(next, b);
        if (Math.abs(entryY - exitY) > 0.2 + collisionEpsilon) return false;
    }
    return true;
}

function hasGlideSupport(
    world: GardenAvatarCollisionWorld,
    from: GardenAvatarPoint,
    x: number,
    z: number,
    gliding: boolean,
) {
    const surfaces = createWalkableSurfaceMap(world);
    const level = (cx: number, cz: number) => {
        const surface = surfaces.get(cellKey({ x: cx, z: cz }));
        return (
            surface &&
            (!gliding || Math.abs(surface.y - from.y) <= collisionEpsilon)
        );
    };
    // At a diagonal, require a connecting edge. An unsupported corner,
    // open water, a closed gate or a change of level ends the glide.
    return level(x, z) && (level(from.x, z) || level(x, from.z));
}

export function getGardenAvatarMoveDamping(
    gliding: boolean,
    steering: boolean,
) {
    if (gliding) return steering ? 9 : 4;
    return steering ? 28 : 22;
}

export function getGardenAvatarRoamTargets(
    world: GardenAvatarCollisionWorld,
): GardenAvatarPoint[] {
    return [...createWalkableSurfaceMap(world).values()].map((surface) => ({
        x: surface.x,
        y: surface.y,
        z: surface.z,
    }));
}

export function getGardenAvatarNextJumpCount({
    grounded,
    jumpsUsed,
}: {
    grounded: boolean;
    jumpsUsed: number;
}) {
    if (grounded) {
        return 1;
    }

    return jumpsUsed < 2 ? 2 : null;
}

const neighborDirections = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
    { x: 1, z: 1 },
    { x: 1, z: -1 },
    { x: -1, z: 1 },
    { x: -1, z: -1 },
];

function canConnectRoamSurfaces(
    from: GardenAvatarMovementSurface,
    to: GardenAvatarMovementSurface | undefined,
) {
    return Boolean(
        to &&
            (from.slopeBlockName ||
                to.slopeBlockName ||
                Math.abs(to.y - from.y) <=
                    gardenAvatarMaxStepHeight + collisionEpsilon),
    );
}

function movementBetweenAvatarWaypoints(
    from: GardenAvatarPoint,
    to: GardenAvatarPoint,
    world: GardenAvatarCollisionWorld,
) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const steps = Math.max(
        1,
        Math.ceil(Math.hypot(dx, dz) / maxMovementSubstep),
    );
    let position = from;
    for (let step = 1; step <= steps; step += 1) {
        const next = tryMove(
            position,
            from.x + (dx * step) / steps,
            from.z + (dz * step) / steps,
            world,
            gardenAvatarMaxStepHeight,
            gardenAvatarStandingCollisionHeight,
        );
        if (
            !next ||
            position.y - next.y > gardenAvatarMaxStepHeight + collisionEpsilon
        ) {
            return null;
        }
        position = next;
    }
    return position;
}

function searchRoamSurfaces({
    canMove,
    from,
    surfaces,
    to,
}: {
    canMove?: (
        from: string,
        to: string,
        waypoint: GardenAvatarPoint,
    ) => boolean;
    from: string;
    surfaces: ReadonlyMap<string, GardenAvatarMovementSurface>;
    to?: string;
}) {
    const open = [from];
    const previous = new Map<string, string>([[from, from]]);
    for (let head = 0; head < open.length; head += 1) {
        const currentKey = open[head];
        if (currentKey === undefined || currentKey === to) break;
        const current = surfaces.get(currentKey);
        if (!current) continue;
        for (const direction of neighborDirections) {
            const nextCell = {
                x: current.x + direction.x,
                z: current.z + direction.z,
            };
            const nextKey = cellKey(nextCell);
            const next = surfaces.get(nextKey);
            if (
                !next ||
                previous.has(nextKey) ||
                !canConnectRoamSurfaces(current, next)
            ) {
                continue;
            }

            if (
                direction.x !== 0 &&
                direction.z !== 0 &&
                (!canConnectRoamSurfaces(
                    current,
                    surfaces.get(cellKey({ x: nextCell.x, z: current.z })),
                ) ||
                    !canConnectRoamSurfaces(
                        current,
                        surfaces.get(cellKey({ x: current.x, z: nextCell.z })),
                    ))
            ) {
                continue;
            }

            if (canMove && !canMove(currentKey, nextKey, next)) continue;
            previous.set(nextKey, currentKey);
            open.push(nextKey);
        }
    }

    return previous;
}

function traceRoamRoute<T>(
    from: string,
    to: string,
    previous: ReadonlyMap<string, string>,
    points: ReadonlyMap<string, T>,
) {
    let key = to;
    const route = [];
    for (;;) {
        const point = points.get(key);
        if (!point) return null;
        route.push(point);
        if (key === from) return route.reverse();
        const parent = previous.get(key);
        if (parent === undefined) return null;
        key = parent;
    }
}

function findRoamRoute({
    from,
    surfaces,
    to,
    world,
}: {
    from: GardenAvatarPoint;
    surfaces: ReadonlyMap<string, GardenAvatarMovementSurface>;
    to: GardenAvatarPoint;
    world: GardenAvatarCollisionWorld;
}): GardenAvatarPoint[] | null {
    const startKey = cellKey(from);
    const targetKey = cellKey(to);
    if (startKey === targetKey) {
        const end = movementBetweenAvatarWaypoints(from, to, world);
        return end ? [from, end] : null;
    }

    const search = { from: startKey, surfaces, to: targetKey };
    const previous = searchRoamSurfaces(search);
    const approximate = traceRoamRoute(startKey, targetKey, previous, surfaces);
    if (!approximate) return null;

    // Check only the chosen edges in the common case of unobstructed terrain.
    // If one fails, include collider results while searching for another route.
    const points = [from];
    let position = from;
    for (const [index, waypoint] of approximate.entries()) {
        if (index === 0) continue;
        const next = movementBetweenAvatarWaypoints(
            position,
            index === approximate.length - 1 ? to : waypoint,
            world,
        );
        if (!next) break;
        points.push(next);
        position = next;
    }
    if (points.length === approximate.length) return points;

    const reached = new Map<string, GardenAvatarPoint>([[startKey, from]]);
    const verified = searchRoamSurfaces({
        ...search,
        canMove: (start, end, waypoint) => {
            const origin = reached.get(start);
            if (!origin) return false;
            const next = movementBetweenAvatarWaypoints(
                origin,
                end === targetKey ? to : waypoint,
                world,
            );
            if (!next) return false;
            reached.set(end, next);
            return true;
        },
    });
    return traceRoamRoute(startKey, targetKey, verified, reached);
}

export function findGardenAvatarRoute({
    from,
    to,
    world,
}: {
    from: GardenAvatarPoint;
    to: GardenAvatarPoint;
    world: GardenAvatarCollisionWorld;
}) {
    const surfaces = createWalkableSurfaceMap(world);
    const targetKey = cellKey(to);
    if (!surfaces.has(targetKey)) return [from];

    const collisionWorld = world.spatialIndex
        ? world
        : createIndexedGardenAvatarCollisionWorld(world);
    if (surfaces.has(cellKey(from))) {
        return (
            findRoamRoute({ from, surfaces, to, world: collisionWorld }) ?? [
                from,
            ]
        );
    }

    // Only try base-plane approaches in the target's connected part of the
    // terrain. A nearby isolated island cannot lead to the requested point.
    const connected = searchRoamSurfaces({
        from: targetKey,
        surfaces,
    });
    const candidates = [...surfaces.entries()]
        .filter(([key]) => connected.has(key))
        .map(([, surface]) => ({ x: surface.x, y: surface.y, z: surface.z }))
        .sort(
            (left, right) =>
                Math.hypot(left.x - from.x, left.z - from.z) -
                Math.hypot(right.x - from.x, right.z - from.z),
        );
    const blockedCells = getGardenAvatarRoamBlockedCells(world);
    for (const candidate of candidates) {
        const reentry = findCatPath({
            allowBlockedTarget: false,
            blockedCells,
            from,
            surfaces: [],
            to: candidate,
        });
        if (reentry.status === 'unreachable') continue;
        const approach = [from];
        let position = from;
        for (const waypoint of reentry.points.slice(1)) {
            const next = movementBetweenAvatarWaypoints(
                position,
                waypoint,
                collisionWorld,
            );
            if (!next) break;
            approach.push(next);
            position = next;
        }
        if (approach.length !== reentry.points.length) continue;

        const route = findRoamRoute({
            from: position,
            surfaces,
            to,
            world: collisionWorld,
        });
        if (route) return [...approach.slice(0, -1), ...route];
    }

    return [from];
}

export function findGardenAvatarSpawnPoint(
    world: GardenAvatarCollisionWorld,
    preferredPosition?: Pick<GardenAvatarPoint, 'x' | 'z'>,
) {
    const surfaces = [...createWalkableSurfaceMap(world).values()];

    if (preferredPosition) {
        const preferredGroundY = getGardenAvatarGroundY({
            allowNonRoamableSupport: false,
            currentGroundY: 0,
            position: preferredPosition,
            world,
        });
        const preferredPose =
            preferredGroundY === null
                ? null
                : {
                      x: preferredPosition.x,
                      y: preferredGroundY,
                      z: preferredPosition.z,
                  };
        if (
            preferredPose &&
            !world.surfaces.some(
                (surface) =>
                    surface.kind === 'water' &&
                    circleIntersectsSurface(preferredPose, surface),
            ) &&
            !doesGardenAvatarCollisionEnvelopeOverlap({
                position: preferredPose,
                world,
            })
        ) {
            return preferredPose;
        }
    }

    if (surfaces.length === 0) {
        if (world.surfaces.some((surface) => surface.kind === 'water')) {
            return null;
        }
        for (let radius = 0; radius <= 12; radius += 1) {
            const candidates =
                radius === 0
                    ? [{ x: 0, z: 0 }]
                    : [
                          { x: radius, z: 0 },
                          { x: -radius, z: 0 },
                          { x: 0, z: radius },
                          { x: 0, z: -radius },
                          { x: radius, z: radius },
                          { x: radius, z: -radius },
                          { x: -radius, z: radius },
                          { x: -radius, z: -radius },
                      ];
            for (const candidate of candidates) {
                if (
                    world.surfaces.some(
                        (surface) =>
                            surface.roamable === false &&
                            circleIntersectsSurface(candidate, surface),
                    )
                ) {
                    continue;
                }
                const groundY = getGardenAvatarGroundY({
                    currentGroundY: 0,
                    position: candidate,
                    world,
                });
                if (groundY !== null) {
                    return { ...candidate, y: groundY };
                }
            }
        }
        return null;
    }

    const center = surfaces.reduce(
        (sum, surface) => ({
            x: sum.x + surface.x / surfaces.length,
            z: sum.z + surface.z / surfaces.length,
        }),
        { x: 0, z: 0 },
    );
    const candidates = surfaces
        .map((surface) => ({
            x: surface.x,
            y: surface.y,
            z: surface.z,
        }))
        .sort(
            (left, right) =>
                Math.hypot(left.x - center.x, left.z - center.z) -
                Math.hypot(right.x - center.x, right.z - center.z),
        );

    return (
        candidates.find(
            (candidate) =>
                getGardenAvatarGroundY({
                    currentGroundY: candidate.y,
                    position: candidate,
                    world,
                }) !== null,
        ) ?? null
    );
}
