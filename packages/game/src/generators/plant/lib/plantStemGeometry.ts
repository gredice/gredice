import * as THREE from 'three';
import type { PlantStyle } from './plant-definition-types';
import {
    createPlantGeometryShell,
    disposePlantGeometryShell,
} from './plantInstanceBuffers';
import type { PlantGeometryDetail } from './plantPartRendering';

/**
 * A unit stem segment: rings at y 0 and 1, and with `capRings` a round end
 * cap above y 1. Cap vertices sit at y = 1 + sin(latitude) with the ring
 * shrunk by cos(latitude); the stem shader turns that height into one
 * segment radius, so the cap stays a hemisphere however long the segment.
 */
function createStemTopologyTemplate(radialSegments: number, capRings = 0) {
    const vertices: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    const ringSize = radialSegments + 1;

    for (let ringIndex = 0; ringIndex <= 1 + capRings; ringIndex += 1) {
        const latitude =
            ringIndex <= 1
                ? 0
                : ((ringIndex - 1) / (capRings + 1)) * (Math.PI / 2);
        const ringRadius = Math.cos(latitude);
        const y = ringIndex <= 1 ? ringIndex : 1 + Math.sin(latitude);

        for (
            let radialIndex = 0;
            radialIndex <= radialSegments;
            radialIndex += 1
        ) {
            const angle = (radialIndex / radialSegments) * Math.PI * 2;
            const x = Math.cos(angle);
            const z = Math.sin(angle);

            vertices.push(x * ringRadius, y, z * ringRadius);
            normals.push(x * ringRadius, Math.sin(latitude), z * ringRadius);
        }
    }

    for (let ringIndex = 0; ringIndex < 1 + capRings; ringIndex += 1) {
        for (
            let radialIndex = 0;
            radialIndex < radialSegments;
            radialIndex += 1
        ) {
            const a = ringIndex * ringSize + radialIndex;
            const b = a + ringSize;
            const c = a + 1;
            const d = b + 1;

            indices.push(a, b, c);
            indices.push(c, b, d);
        }
    }

    if (capRings > 0) {
        const apex = vertices.length / 3;
        const lastRing = (1 + capRings) * ringSize;
        vertices.push(0, 2, 0);
        normals.push(0, 1, 0);
        for (
            let radialIndex = 0;
            radialIndex < radialSegments;
            radialIndex += 1
        ) {
            indices.push(
                lastRing + radialIndex,
                apex,
                lastRing + radialIndex + 1,
            );
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(vertices, 3),
    );
    geometry.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(normals, 3),
    );
    geometry.setIndex(indices);
    return geometry;
}

// Every branch and petiole uses the same unit-length topology. Four sides
// save two triangles per segment in the overview without changing the taper
// or the attachment points. Mutable radii stay on the batch-local shell.
const stemTopologyTemplates = {
    full: createStemTopologyTemplate(5),
    compact: createStemTopologyTemplate(4),
};

/**
 * Chunky stems (prototype): rounder sections and a round cap on every
 * segment, so joints and tips read as soft clay instead of cut tubes.
 */
const chunkyStemTopologyTemplates: Partial<
    Record<PlantGeometryDetail, THREE.BufferGeometry>
> = {};

function getStemTopologyTemplate(
    detail: PlantGeometryDetail,
    style: PlantStyle,
) {
    if (style !== 'chunky') {
        return stemTopologyTemplates[detail];
    }
    const cached = chunkyStemTopologyTemplates[detail];
    if (cached) {
        return cached;
    }
    const template =
        detail === 'compact'
            ? createStemTopologyTemplate(6, 1)
            : createStemTopologyTemplate(8, 2);
    chunkyStemTopologyTemplates[detail] = template;
    return template;
}

export function createPlantStemGeometryShell(
    detail: PlantGeometryDetail = 'full',
    style: PlantStyle = 'default',
) {
    return createPlantGeometryShell(getStemTopologyTemplate(detail, style));
}

export function disposePlantStemGeometryShell(
    geometry: THREE.BufferGeometry,
    detail: PlantGeometryDetail = 'full',
    style: PlantStyle = 'default',
) {
    disposePlantGeometryShell(geometry, getStemTopologyTemplate(detail, style));
}
