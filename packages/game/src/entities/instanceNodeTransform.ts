import type { Mesh, Vector3Tuple } from 'three';

export function transformNode(node: Mesh, groupScale = 1) {
    const { position, rotation, scale } = node;
    return {
        localPosition: [
            position.x * groupScale,
            position.y * groupScale,
            position.z * groupScale,
        ] satisfies Vector3Tuple,
        localRotation: [
            rotation.x,
            rotation.y,
            rotation.z,
        ] satisfies Vector3Tuple,
        scale: [
            scale.x * groupScale,
            scale.y * groupScale,
            scale.z * groupScale,
        ] satisfies Vector3Tuple,
    };
}
