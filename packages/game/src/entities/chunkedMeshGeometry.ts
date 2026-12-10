import { BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { chunkCompilerProfileObserver } from '../scene/compiler/chunkCompilerProfile';
import {
    compileMeshBuffers,
    packMeshGeometry,
    unpackMeshGeometry,
} from '../scene/compiler/meshBuffers';

export const meshChunkSize = 8;

export type ChunkedMeshInstance = {
    position: [number, number, number];
    rotation: number;
};

export type MeshInstanceChunk<T extends ChunkedMeshInstance> = {
    key: string;
    instances: T[];
    version?: number;
};

export type MeshInstanceLocalTransform = {
    position: [number, number, number];
    rotation: [number, number, number];
};

export type MeshInstanceScale = number | [number, number, number] | undefined;

const instanceComponents = 4;

/** Compact XYZ and turn count for the worker. Use the same precision as placement. */
export function packChunkInstances(instances: readonly ChunkedMeshInstance[]) {
    const packed = new Float64Array(instances.length * instanceComponents);
    for (let index = 0; index < instances.length; index++) {
        const { position, rotation } = instances[index];
        const offset = index * instanceComponents;
        packed[offset] = position[0];
        packed[offset + 1] = position[1];
        packed[offset + 2] = position[2];
        packed[offset + 3] = rotation;
    }
    return packed;
}

export function chunkInstanceKey(
    position: [number, number, number],
    chunkSize = meshChunkSize,
) {
    return `${Math.floor(position[0] / chunkSize)}:${Math.floor(
        position[2] / chunkSize,
    )}`;
}

export function chunkMeshInstances<T extends ChunkedMeshInstance>(
    instances: T[],
    chunkSize = meshChunkSize,
    previous: MeshInstanceChunk<T>[] = [],
    equal: (left: T, right: T) => boolean = Object.is,
) {
    const chunkByKey = new Map<string, T[]>();

    for (const instance of instances) {
        const key = chunkInstanceKey(instance.position, chunkSize);
        const chunk = chunkByKey.get(key);
        if (chunk) {
            chunk.push(instance);
            continue;
        }
        chunkByKey.set(key, [instance]);
    }

    const previousByKey = new Map(previous.map((chunk) => [chunk.key, chunk]));
    const chunks = [...chunkByKey.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, instances]): MeshInstanceChunk<T> => {
            const old = previousByKey.get(key);
            return old &&
                old.instances.length === instances.length &&
                instances.every((instance, index) =>
                    equal(instance, old.instances[index]),
                )
                ? old
                : { key, instances, version: (old?.version ?? 0) + 1 };
        });
    return chunks.length === previous.length &&
        chunks.every((chunk, index) => chunk === previous[index])
        ? previous
        : chunks;
}

export function createMeshInstanceMatrix(
    instance: ChunkedMeshInstance,
    localTransform: MeshInstanceLocalTransform,
    scale: MeshInstanceScale,
) {
    const rootPosition = new Vector3(...instance.position);
    const rootQuaternion = new Quaternion().setFromAxisAngle(
        new Vector3(0, 1, 0),
        instance.rotation * (Math.PI / 2),
    );
    const rootMatrix = new Matrix4().compose(
        rootPosition,
        rootQuaternion,
        new Vector3(1, 1, 1),
    );
    const localPosition = new Vector3(...localTransform.position);
    const localQuaternion = new Quaternion().setFromEuler(
        new Euler(...localTransform.rotation),
    );
    const localScale = Array.isArray(scale)
        ? new Vector3(scale[0], scale[1], scale[2])
        : new Vector3(scale ?? 1, scale ?? 1, scale ?? 1);
    const localMatrix = new Matrix4().compose(
        localPosition,
        localQuaternion,
        localScale,
    );

    return rootMatrix.multiply(localMatrix);
}

/** The callback borrows one scratch matrix; copy it if retaining it. */
export function writeMeshInstanceMatrices(
    instances: readonly ChunkedMeshInstance[] | Float64Array,
    localTransform: MeshInstanceLocalTransform,
    scale: MeshInstanceScale,
    write: (matrix: Matrix4, index: number) => void,
) {
    if (instances.length === 0) return;

    const observer = chunkCompilerProfileObserver();
    const startedAt = observer ? performance.now() : 0;

    const rootPosition = new Vector3();
    const rootQuaternion = new Quaternion();
    const rootAxis = new Vector3(0, 1, 0);
    const rootScale = new Vector3(1, 1, 1);
    const rootMatrix = new Matrix4();
    const localScale = Array.isArray(scale)
        ? new Vector3(...scale)
        : new Vector3(scale ?? 1, scale ?? 1, scale ?? 1);
    const localMatrix = new Matrix4().compose(
        new Vector3(...localTransform.position),
        new Quaternion().setFromEuler(new Euler(...localTransform.rotation)),
        localScale,
    );

    const count =
        instances instanceof Float64Array
            ? instances.length / instanceComponents
            : instances.length;
    for (let index = 0; index < count; index++) {
        let rotation: number;
        if (instances instanceof Float64Array) {
            const offset = index * instanceComponents;
            rootPosition.set(
                instances[offset],
                instances[offset + 1],
                instances[offset + 2],
            );
            rotation = instances[offset + 3];
        } else {
            const instance = instances[index];
            rootPosition.set(...instance.position);
            rotation = instance.rotation;
        }
        rootQuaternion.setFromAxisAngle(rootAxis, rotation * (Math.PI / 2));
        rootMatrix.compose(rootPosition, rootQuaternion, rootScale);
        rootMatrix.multiply(localMatrix);
        write(rootMatrix, index);
    }
    observer?.({
        stage: 'write',
        durationMs: performance.now() - startedAt,
        instances: count,
    });
}

export function createMergedChunkGeometry<T extends ChunkedMeshInstance>({
    geometry,
    instances,
    localTransform,
    scale,
}: {
    geometry: BufferGeometry;
    instances: T[];
    localTransform: MeshInstanceLocalTransform;
    scale: MeshInstanceScale;
}) {
    if (instances.length === 0) {
        return new BufferGeometry();
    }

    return unpackMeshGeometry(
        compileMeshBuffers(
            packMeshGeometry(geometry),
            createChunkMatrices(instances, localTransform, scale),
        ),
    );
}

export function createChunkMatrices(
    instances: readonly ChunkedMeshInstance[] | Float64Array,
    localTransform: MeshInstanceLocalTransform,
    scale: MeshInstanceScale,
) {
    const count =
        instances instanceof Float64Array
            ? instances.length / instanceComponents
            : instances.length;
    const matrices = new Float64Array(count * 16);
    writeMeshInstanceMatrices(
        instances,
        localTransform,
        scale,
        (matrix, index) => {
            matrix.toArray(matrices, index * 16);
        },
    );
    return matrices;
}
