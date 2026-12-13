import * as THREE from 'three';
import type { PlantLodLevel } from '../../generators/plant/lib/plantLod';
import type { CameraFrame } from '../../spatial/cameraFrame';

import {
    type GeneratedPlantFieldLodState,
    getPlantDrawLevel,
} from './generatedPlantCardRetention';

const FIELD_HORIZONTAL_BOUNDS_MARGIN = 0.4;
const MINIMUM_PLANT_HEIGHT = 0.25;
const MID_ENTER_PIXELS = 16;
const MID_EXIT_PIXELS = 12;
const NEAR_EXIT_RATIO = 0.8;

export type GeneratedPlantFieldBoundsInput = {
    approximatePlantHeight: number;
    position: readonly [number, number, number];
};

export function getGeneratedPlantBatchKey({
    focused,
    lodLevel,
    plantType,
    raisedBedId,
}: {
    focused: boolean;
    lodLevel: PlantLodLevel;
    plantType: string;
    raisedBedId: number;
}) {
    return focused
        ? `${plantType}:${lodLevel}:focus:${raisedBedId.toString()}`
        : `${plantType}:${lodLevel}:background`;
}

/**
 * A camera-facing card's longest edge in CSS pixels. Derive clip W from
 * the existing camera frame so perspective views have depth falloff too.
 * Resolution scaling and device pixel ratio should never trigger a swap.
 */
export function projectGeneratedPlantSize(
    frame: CameraFrame,
    position: THREE.Vector3,
    extent: number,
) {
    const m = frame.viewProjection.elements;
    const w =
        m[3] * position.x + m[7] * position.y + m[11] * position.z + m[15];
    if (w <= 0) return 0;
    return (plantPixelScale(frame) * extent) / w;
}

function plantPixelScale(frame: Pick<CameraFrame, 'projection' | 'viewport'>) {
    return Math.abs(frame.projection.elements[5]) * frame.viewport.height * 0.5;
}

export function resolveGeneratedPlantFieldLod({
    currentLevel,
    focusActive,
    isSelectedRaisedBed,
    nearPixels,
    projectedPixels,
}: {
    currentLevel: PlantLodLevel;
    focusActive: boolean;
    isSelectedRaisedBed: boolean;
    nearPixels: number;
    projectedPixels: number;
}): PlantLodLevel {
    if (focusActive && isSelectedRaisedBed) return 'near';

    const enterGeometry =
        currentLevel === 'near' ? nearPixels * NEAR_EXIT_RATIO : nearPixels;
    if (!focusActive && projectedPixels >= enterGeometry) return 'near';

    const enterSprite =
        currentLevel === 'far' ? MID_ENTER_PIXELS : MID_EXIT_PIXELS;
    return projectedPixels >= enterSprite ? 'mid' : 'far';
}

export function buildGeneratedPlantRaisedBedBounds(
    fields: readonly GeneratedPlantFieldBoundsInput[],
) {
    const bounds = new THREE.Box3();

    for (const field of fields) {
        const [x, y, z] = field.position;
        const height = Math.max(
            field.approximatePlantHeight,
            MINIMUM_PLANT_HEIGHT,
        );

        bounds.expandByPoint(
            new THREE.Vector3(
                x - FIELD_HORIZONTAL_BOUNDS_MARGIN,
                y,
                z - FIELD_HORIZONTAL_BOUNDS_MARGIN,
            ),
        );
        bounds.expandByPoint(
            new THREE.Vector3(
                x + FIELD_HORIZONTAL_BOUNDS_MARGIN,
                y + height,
                z + FIELD_HORIZONTAL_BOUNDS_MARGIN,
            ),
        );
    }

    if (bounds.isEmpty()) {
        return new THREE.Sphere();
    }

    return bounds.getBoundingSphere(new THREE.Sphere());
}

export function isGeneratedPlantRaisedBedGroupVisible({
    bounds,
    focusActive,
    frustum,
    isSelectedRaisedBed,
}: {
    bounds: THREE.Sphere;
    focusActive: boolean;
    frustum: Pick<THREE.Frustum, 'intersectsSphere'>;
    isSelectedRaisedBed: boolean;
}) {
    return (
        (focusActive && isSelectedRaisedBed) || frustum.intersectsSphere(bounds)
    );
}

/**
 * A bed approach can reuse the current draws until another bed enters
 * the frustum or a background clump grows large enough for a sprite.
 * In an orthographic view we only need the largest such clump.
 */
export function getPlantFocusCoverage<Field extends { fieldKey: string }>(
    groups: readonly {
        raisedBedId: number;
        fields: readonly Field[];
        bounds: THREE.Sphere;
    }[],
    selectedRaisedBedId: number,
    lods: ReadonlyMap<string, GeneratedPlantFieldLodState>,
    getExtent: (field: Field) => number,
) {
    const incomplete: THREE.Sphere[] = [];
    let largestFar = 0;
    for (const group of groups) {
        const selected = group.raisedBedId === selectedRaisedBedId;
        for (const field of group.fields) {
            const level = getPlantDrawLevel(lods.get(field.fieldKey));
            if (!level) {
                if (selected) return null;
                incomplete.push(group.bounds);
                break;
            }
            if (!selected && level === 'far')
                largestFar = Math.max(largestFar, getExtent(field));
        }
    }
    return (
        frame: Pick<
            CameraFrame,
            'intersectsSphere' | 'projection' | 'viewport' | 'zoom'
        >,
    ) => {
        if (
            largestFar &&
            (!frame.zoom ||
                plantPixelScale(frame) * largestFar >= MID_ENTER_PIXELS)
        )
            return false;
        for (const bounds of incomplete) {
            if (frame.intersectsSphere(bounds)) return false;
        }
        return true;
    };
}
