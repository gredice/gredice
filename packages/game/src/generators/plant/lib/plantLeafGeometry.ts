import type * as THREE from 'three';
import type { PlantCondition } from './plant-definition-types';
import type { PlantDefinition } from './plant-definitions';
import {
    getChunkyPlantLeafGeometry,
    getChunkyPlantLeafLensCount,
} from './plantChunkyLeafGeometry';
import type { PlantGeometryDetail } from './plantPartRendering';
import { createWitheredLeafGeometry } from './plantWitheredLeafGeometry';
import { getWitheredLeafRecipe } from './witheredLeafShape';

export type PlantLeafType = PlantDefinition['leaf']['type'];

const witheredLeaves = new Map<string, THREE.BufferGeometry>();

/** The shared dry version of a leaf, built on first use. */
function getWitheredPlantLeafGeometry(
    type: PlantLeafType,
    detail: PlantGeometryDetail,
) {
    const key = `${type}:${detail}`;
    const cached = witheredLeaves.get(key);
    if (cached) {
        return cached;
    }
    const { shape, sourceType } = getWitheredLeafRecipe(type);
    const geometry = createWitheredLeafGeometry(
        getChunkyPlantLeafGeometry(sourceType, detail),
        shape,
        getChunkyPlantLeafLensCount(sourceType, detail),
    );
    witheredLeaves.set(key, geometry);
    return geometry;
}

/**
 * The shared mesh of a leaf: closed, inflated lenses with their own volume
 * and shading (`plantChunkyLeafGeometry.ts`), rolled up and dry on a dead
 * plant.
 */
export function getPlantLeafGeometry(
    type: PlantLeafType,
    detail: PlantGeometryDetail,
    condition: PlantCondition = 'healthy',
): THREE.BufferGeometry {
    return condition === 'dead'
        ? getWitheredPlantLeafGeometry(type, detail)
        : getChunkyPlantLeafGeometry(type, detail);
}

export function getPlantLeafGeometryTriangleCount(
    type: PlantLeafType,
    detail: PlantGeometryDetail,
    condition: PlantCondition = 'healthy',
) {
    const geometry = getPlantLeafGeometry(type, detail, condition);
    return geometry.index
        ? geometry.index.count / 3
        : geometry.getAttribute('position').count / 3;
}
