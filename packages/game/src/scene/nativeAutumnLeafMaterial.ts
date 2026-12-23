import { DoubleSide, type MeshStandardMaterialParameters } from 'three';
import { cameraViewMatrix, mix, normalize, normalView, vec4 } from 'three/tsl';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { autumnLeafNormalBend } from './autumnLeafMaterial';

export function createNativeAutumnLeafMaterial(
    parameters: MeshStandardMaterialParameters = {},
) {
    const material = new MeshStandardNodeMaterial({
        side: DoubleSide,
        roughness: 0.55,
        ...parameters,
    });
    const up = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    material.normalNode = normalize(mix(normalView, up, autumnLeafNormalBend));
    return material;
}
