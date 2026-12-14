import {
    isEdgeOrCornerTerrainBlockName,
    isWaterBlockName,
} from '@gredice/js/gardenBlocks';
import {
    Box3,
    InstancedMesh,
    type Intersection,
    Matrix3,
    Matrix4,
    Mesh,
    type Object3D,
    type Ray,
    Raycaster,
    Vector3,
} from 'three';
import { isTerrainCornerStairBlockName } from '../entities/terrainStairs';
import { shapedTerrainWaterTopInset } from '../entities/waterBlockHeight';
import type { Block } from '../types/Block';
import type { Stack } from '../types/Stack';

export type BlockInteractionLayerTarget = {
    block: Block;
    blockIndex: number;
    hitbox: {
        depth: number;
        height: number;
        width: number;
    };
    key: string;
    stack: Stack;
    stackHeight: number;
};

export type ResolvedBlockInteractionLayerTarget = {
    hitPoint: Vector3;
    target: BlockInteractionLayerTarget;
};

export type BlockInteractionLayerBounds = {
    centerX: number;
    centerY: number;
    centerZ: number;
    depth: number;
    height: number;
    width: number;
};

type BlockInteractionEventIntersection = {
    distance: number;
    object: Object3D;
};

const hitboxMin = new Vector3();
const hitboxMax = new Vector3();
const hitboxIntersection = new Vector3();
const hitboxBounds = new Box3();
const closerIntersectionEpsilon = 0.0001;
const surfaceCellInset = 0.0001;
/**
 * Faces whose world normal points at most this far up are walls (block
 * sides, stair risers). Flatter faces are tops and ramps.
 */
const sideFaceMaxNormalY = 0.5;
const surfaceHitMatrix = new Matrix4();
const surfaceHitInstanceMatrix = new Matrix4();
const surfaceHitNormalMatrix = new Matrix3();
const surfaceHitNormal = new Vector3();

export const blockInteractionPassthroughUserDataKey =
    'blockInteractionPassthrough';

function isBlockInteractionPassthrough(object: Object3D) {
    let candidate: Object3D | null = object;
    while (candidate) {
        if (
            candidate.userData[blockInteractionPassthroughUserDataKey] === true
        ) {
            return true;
        }
        candidate = candidate.parent;
    }

    return false;
}

export function getBlockInteractionRotatedHitboxFootprint(
    target: BlockInteractionLayerTarget,
) {
    if (isTerrainCornerStairBlockName(target.block.name)) {
        return { depth: 1, width: 1 };
    }

    const rotation = ((Math.round(target.block.rotation) % 2) + 2) % 2;

    return rotation === 1
        ? {
              depth: target.hitbox.width,
              width: target.hitbox.depth,
          }
        : {
              depth: target.hitbox.depth,
              width: target.hitbox.width,
          };
}

export function getBlockInteractionHitboxCenter(
    target: BlockInteractionLayerTarget,
) {
    return {
        x: target.stack.position.x,
        z: target.stack.position.z,
    };
}

export function getBlockInteractionLayerBounds(
    targets: BlockInteractionLayerTarget[],
): BlockInteractionLayerBounds {
    if (targets.length === 0) {
        return {
            centerX: 0,
            centerY: 0.5,
            centerZ: 0,
            depth: 1,
            height: 1,
            width: 1,
        };
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;

    for (const target of targets) {
        const footprint = getBlockInteractionRotatedHitboxFootprint(target);
        const center = getBlockInteractionHitboxCenter(target);
        minX = Math.min(minX, center.x - footprint.width / 2);
        maxX = Math.max(maxX, center.x + footprint.width / 2);
        minY = Math.min(minY, target.stackHeight);
        maxY = Math.max(maxY, target.stackHeight + target.hitbox.height);
        minZ = Math.min(minZ, center.z - footprint.depth / 2);
        maxZ = Math.max(maxZ, center.z + footprint.depth / 2);
    }

    const margin = 0.05;

    return {
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
        centerZ: (minZ + maxZ) / 2,
        depth: Math.max(maxZ - minZ + margin * 2, 1),
        height: Math.max(maxY - minY + margin * 2, 0.1),
        width: Math.max(maxX - minX + margin * 2, 1),
    };
}

export function resolveBlockInteractionLayerTarget(
    targets: BlockInteractionLayerTarget[],
    ray: Ray,
): ResolvedBlockInteractionLayerTarget | null {
    let resolvedTarget: BlockInteractionLayerTarget | null = null;
    let resolvedHitPoint: Vector3 | null = null;
    let resolvedDistanceSquared = Number.POSITIVE_INFINITY;

    for (const target of targets) {
        const footprint = getBlockInteractionRotatedHitboxFootprint(target);
        const center = getBlockInteractionHitboxCenter(target);
        hitboxMin.set(
            center.x - footprint.width / 2,
            target.stackHeight,
            center.z - footprint.depth / 2,
        );
        hitboxMax.set(
            center.x + footprint.width / 2,
            target.stackHeight + target.hitbox.height,
            center.z + footprint.depth / 2,
        );
        hitboxBounds.set(hitboxMin, hitboxMax);

        const hit = ray.intersectBox(hitboxBounds, hitboxIntersection);
        if (!hit) {
            continue;
        }

        const distanceSquared = ray.origin.distanceToSquared(hit);
        if (!resolvedTarget || distanceSquared < resolvedDistanceSquared) {
            resolvedTarget = target;
            resolvedHitPoint = hit.clone();
            resolvedDistanceSquared = distanceSquared;
        }
    }

    return resolvedTarget && resolvedHitPoint
        ? {
              hitPoint: resolvedHitPoint,
              target: resolvedTarget,
          }
        : null;
}

/** Pick from the same geometry the player sees, including shaped terrain. */
export function resolveVisibleBlockSurfaceCell(root: Object3D, ray: Ray) {
    const raycaster = new Raycaster();
    raycaster.ray.copy(ray);
    const hits: Intersection[] = [];
    let nearest: Intersection | undefined;

    root.traverseVisible((object) => {
        if (
            !(object instanceof Mesh) ||
            !raycaster.layers.test(object.layers) ||
            isBlockInteractionPassthrough(object)
        ) {
            return;
        }
        object.raycast(raycaster, hits);
        for (const hit of hits) {
            const material = Array.isArray(object.material)
                ? object.material[hit.face?.materialIndex ?? 0]
                : object.material;
            if (
                material?.visible &&
                material.opacity > 0 &&
                material.colorWrite &&
                (!nearest || hit.distance < nearest.distance)
            ) {
                nearest = hit;
            }
        }
        hits.length = 0;
    });

    if (!nearest) {
        return null;
    }
    const point = nearest.point.clone();
    const normal = getWorldSurfaceNormal(nearest);
    // A wall hit sits on the boundary between its own cell and the next
    // one, so step into the struck block. Tops and ramps keep their exact
    // point: stepping along an oblique ray could cross into the next cell.
    if (normal && Math.abs(normal.y) <= sideFaceMaxNormalY) {
        normal.y = 0;
        if (normal.lengthSq() > 0) {
            point.addScaledVector(normal.normalize(), -surfaceCellInset);
        }
    }
    return { x: Math.round(point.x) + 0, z: Math.round(point.z) + 0 };
}

/** The struck face's normal in world space, facing the ray. */
function getWorldSurfaceNormal(hit: Intersection) {
    const localNormal = hit.normal ?? hit.face?.normal;
    if (!localNormal) {
        return null;
    }
    surfaceHitMatrix.copy(hit.object.matrixWorld);
    if (hit.object instanceof InstancedMesh && hit.instanceId !== undefined) {
        hit.object.getMatrixAt(hit.instanceId, surfaceHitInstanceMatrix);
        surfaceHitMatrix.multiply(surfaceHitInstanceMatrix);
    }
    surfaceHitNormalMatrix.getNormalMatrix(surfaceHitMatrix);
    return surfaceHitNormal
        .copy(localNormal)
        .applyNormalMatrix(surfaceHitNormalMatrix);
}

export function hasCloserNonLayerIntersection({
    intersections,
    layerObject,
    ray,
    resolvedHitPoint,
    resolvedTarget,
}: {
    intersections: readonly BlockInteractionEventIntersection[];
    layerObject: Object3D;
    ray: Ray;
    resolvedHitPoint: Vector3;
    resolvedTarget?: BlockInteractionLayerTarget;
}) {
    if (intersections.length === 1 && intersections[0].object === layerObject) {
        return false;
    }

    let resolvedDistance = ray.origin.distanceTo(resolvedHitPoint);
    if (
        resolvedTarget &&
        ray.direction.y < 0 &&
        isWaterBlockName(resolvedTarget.block.name) &&
        isEdgeOrCornerTerrainBlockName(
            resolvedTarget.stack.blocks[resolvedTarget.blockIndex - 1]?.name ??
                '',
        )
    ) {
        // The edit box extends above a filled slope. Only the rendered
        // water surface can hide a foreground object such as a pickup.
        const top = resolvedTarget.stackHeight - shapedTerrainWaterTopInset;
        resolvedDistance = Math.max(
            resolvedDistance,
            (top - ray.origin.y) / ray.direction.y,
        );
    }

    return intersections.some(
        (intersection) =>
            intersection.object !== layerObject &&
            !isBlockInteractionPassthrough(intersection.object) &&
            intersection.distance + closerIntersectionEpsilon <
                resolvedDistance,
    );
}
