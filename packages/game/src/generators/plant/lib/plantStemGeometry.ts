import * as THREE from 'three';
import {
    createPlantGeometryShell,
    disposePlantGeometryShell,
} from './plantInstanceBuffers';
import type { PlantGeometryDetail } from './plantPartRendering';

function createStemTopologyTemplate(radialSegments: number) {
    const vertices: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];

    for (let ringIndex = 0; ringIndex <= 1; ringIndex += 1) {
        const y = ringIndex;

        for (
            let radialIndex = 0;
            radialIndex <= radialSegments;
            radialIndex += 1
        ) {
            const angle = (radialIndex / radialSegments) * Math.PI * 2;
            const x = Math.cos(angle);
            const z = Math.sin(angle);

            vertices.push(x, y, z);
            normals.push(x, 0, z);
        }
    }

    const ringSize = radialSegments + 1;
    for (let radialIndex = 0; radialIndex < radialSegments; radialIndex += 1) {
        const a = radialIndex;
        const b = ringSize + radialIndex;
        const c = radialIndex + 1;
        const d = ringSize + radialIndex + 1;

        indices.push(a, b, c);
        indices.push(c, b, d);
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

export function createPlantStemGeometryShell(
    detail: PlantGeometryDetail = 'full',
) {
    return createPlantGeometryShell(stemTopologyTemplates[detail]);
}

export function disposePlantStemGeometryShell(
    geometry: THREE.BufferGeometry,
    detail: PlantGeometryDetail = 'full',
) {
    disposePlantGeometryShell(geometry, stemTopologyTemplates[detail]);
}
