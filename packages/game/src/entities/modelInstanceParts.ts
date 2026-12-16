import type { Matrix4 } from 'three';
import {
    createMeshInstanceMatrix,
    type MeshInstanceLocalTransform,
    type MeshInstanceScale,
    writeMeshInstanceMatrices,
} from './chunkedMeshGeometry';
import type { EntityBlockInstance } from './EntityInstancesBlock';

export type ModelInstancePart = MeshInstanceLocalTransform & {
    key: string;
    scale: [number, number, number];
    matrix: Matrix4;
    maxScale: number;
};

// Keep authored transforms separate from the block pose. The same five
// matrices can be shared by every bouquet, including both LOD fade passes.
export function modelInstancePart(
    part: Omit<ModelInstancePart, 'matrix' | 'maxScale'>,
): ModelInstancePart {
    return {
        ...part,
        matrix: createMeshInstanceMatrix(
            { position: [0, 0, 0], rotation: 0 },
            part,
            part.scale,
        ),
        maxScale: Math.max(...part.scale.map(Math.abs)),
    };
}

export function expandModelInstances(
    instances: EntityBlockInstance[],
    parts: ModelInstancePart[],
): EntityBlockInstance[] {
    return instances.flatMap((instance) =>
        parts.map((part) => ({
            ...instance,
            id: `${instance.id}:${part.key}`,
            part,
        })),
    );
}

// Parts are for live instanced draws only. The static chunk compiler packs
// just one local transform per input, so it still receives separate stems.
export function writeModelInstanceMatrices(
    instances: EntityBlockInstance[],
    transform: MeshInstanceLocalTransform,
    scale: MeshInstanceScale,
    write: (matrix: Matrix4, index: number) => void,
) {
    writeMeshInstanceMatrices(instances, transform, scale, (matrix, index) => {
        const part = instances[index].part;
        if (part) matrix.multiply(part.matrix);
        write(matrix, index);
    });
}
