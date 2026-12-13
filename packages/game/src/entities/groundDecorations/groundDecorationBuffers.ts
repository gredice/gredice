import {
    type Box3,
    DynamicDrawUsage,
    Euler,
    InstancedBufferAttribute,
    type InstancedMesh,
    Matrix4,
    PlaneGeometry,
    Quaternion,
    Vector3,
} from 'three';
import type { CameraFrame } from '../../spatial/cameraFrame';

export type GroundDecorationInstance = {
    alphaTest: number;
    height: number;
    opacity: number;
    position: [number, number, number];
    rotationZ: number;
    spriteName: string;
    tint?: string;
};

export type GroundDecorationBatchInstance = GroundDecorationInstance & {
    aspect: number;
    uvTransform: [
        offsetU: number,
        offsetV: number,
        scaleU: number,
        scaleV: number,
    ];
    wobble: [
        waveScale: number,
        driftScale: number,
        phase: number,
        speedScale: number,
    ];
};

export type GroundDecorationChunk = {
    bounds: Box3;
    instances: GroundDecorationBatchInstance[];
    key: string;
};

// lookAt can accumulate roundoff during translation. Compare against the last
// uploaded orientation so a series of small actual turns still updates it.
function sameOrientation(a: Quaternion, b: Quaternion) {
    return (
        Math.abs(a.x - b.x) < 1e-12 &&
        Math.abs(a.y - b.y) < 1e-12 &&
        Math.abs(a.z - b.z) < 1e-12 &&
        Math.abs(a.w - b.w) < 1e-12
    );
}

export function createGroundDecorationBuffers(capacity: number) {
    const geometry = new PlaneGeometry(1, 1);
    geometry.translate(0, 0.5, 0);
    function attribute(name: string, size: number) {
        const buffer = new InstancedBufferAttribute(
            new Float32Array(capacity * size),
            size,
        ).setUsage(DynamicDrawUsage);
        geometry.setAttribute(name, buffer);
        return buffer;
    }
    const wobble = attribute('instanceWobble', 4);
    const alphaOpacity = attribute('instanceAlphaOpacity', 2);
    const uvTransform = attribute('instanceUvTransform', 4);
    const matrix = new Matrix4();
    const position = new Vector3();
    const scale = new Vector3();
    const roll = new Euler();
    const rotation = new Quaternion();
    const orientation = new Quaternion();
    const visible: GroundDecorationBatchInstance[] = [];
    let lastMesh: InstancedMesh | null = null;

    /** Returns true when the visible batch needs to be reported again. */
    function update(
        mesh: InstancedMesh,
        chunks: readonly GroundDecorationChunk[],
        frame: Pick<CameraFrame, 'intersectsBox'>,
        cameraQuaternion: Quaternion,
    ) {
        const newMesh = mesh !== lastMesh;
        const rotated = !sameOrientation(orientation, cameraQuaternion);
        if (rotated) orientation.copy(cameraQuaternion);
        let attributesChanged = false;
        let matricesChanged = false;
        let count = 0;
        for (const chunk of chunks) {
            if (!frame.intersectsBox(chunk.bounds)) continue;
            for (const instance of chunk.instances) {
                // Both the input and atlas edits create new batch instances.
                // Match by packed slot since culling can shift the whole suffix.
                const index = count++;
                const changed = visible[index] !== instance;
                if (!changed && !rotated && !newMesh) continue;

                position.set(...instance.position);
                rotation.setFromEuler(roll.set(0, 0, instance.rotationZ));
                rotation.premultiply(orientation);
                scale.set(
                    instance.height * instance.aspect,
                    instance.height,
                    1,
                );
                mesh.setMatrixAt(
                    index,
                    matrix.compose(position, rotation, scale),
                );
                matricesChanged = true;

                if (changed) {
                    wobble.setXYZW(index, ...instance.wobble);
                    alphaOpacity.setXY(
                        index,
                        instance.alphaTest,
                        instance.opacity,
                    );
                    uvTransform.setXYZW(index, ...instance.uvTransform);
                    visible[index] = instance;
                    attributesChanged = true;
                }
            }
        }

        const countChanged = mesh.count !== count;
        visible.length = count;
        lastMesh = mesh;
        mesh.count = count;
        mesh.visible = count > 0;
        if (matricesChanged) mesh.instanceMatrix.needsUpdate = true;
        if (attributesChanged) {
            wobble.needsUpdate = true;
            alphaOpacity.needsUpdate = true;
            uvTransform.needsUpdate = true;
        }
        // Removing the final chunk can shrink both bounds without writing any slots.
        if (newMesh || countChanged || matricesChanged) {
            mesh.computeBoundingBox();
            mesh.computeBoundingSphere();
        }
        return newMesh || countChanged || attributesChanged;
    }

    return { geometry, update };
}
