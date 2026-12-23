import { type Material, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import {
    getMaterialShaderHooksWithoutCloudShadowAttenuation,
    retainCloudShadowAttenuationMaterial,
} from '../cloudShadowAttenuation';
import { nativeGarden } from '../webgpu/nativeGarden';
import { markModelLodMaterial } from './modelLodMaterialOwnership';

export const modelLodFadeSeconds = 0.18;
const fadeUniforms =
    'uniform float modelLodProgress;\nuniform bool modelLodIncoming;';
const fadeProgramKey = '|model-lod-fade';

/** The node materials with a native fade, told apart without loading them. */
function isMaterialWithNodeFade(material: Material) {
    return (
        'isMeshStandardNodeMaterial' in material ||
        'isMeshBasicNodeMaterial' in material
    );
}

export function supportsModelLodFadeMaterial(material: Material) {
    return (
        (material instanceof MeshStandardMaterial ||
            material instanceof MeshBasicMaterial ||
            isMaterialWithNodeFade(material)) &&
        !material.transparent &&
        material.visible
    );
}

/** Complementary masks retain opaque depth writes and avoid sorting intersecting surfaces. */
export function createModelLodFadeMaterial(
    source: Material,
    incoming: boolean,
    progress: { value: number },
    webgpu = false,
) {
    if (webgpu) {
        return markModelLodMaterial(
            nativeGarden().createNativeModelLodFade(source, incoming, progress),
            source,
        );
    }
    const material = source.clone();
    const hooks = getMaterialShaderHooksWithoutCloudShadowAttenuation(source);
    const sourceKey = hooks.customProgramCacheKey.call(source);
    const direction = { value: incoming };
    material.onBeforeCompile = function (shader, renderer) {
        hooks.onBeforeCompile.call(this, shader, renderer);
        // A material copied by another scene effect can already contain the fade
        // hook. The current draw owns the mask direction and progress.
        shader.uniforms.modelLodProgress = progress;
        shader.uniforms.modelLodIncoming = direction;
        if (shader.fragmentShader.includes(fadeUniforms)) return;
        shader.fragmentShader =
            `${fadeUniforms}\n` +
            shader.fragmentShader.replace(
                '#include <clipping_planes_fragment>',
                `#include <clipping_planes_fragment>
            // Interleaved gradient noise is anchored to the pixel, shared by both draws.
            float modelLodNoise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
            if (modelLodIncoming ? modelLodNoise >= modelLodProgress : modelLodNoise < modelLodProgress) discard;`,
            );
    };
    material.customProgramCacheKey = () =>
        sourceKey.endsWith(fadeProgramKey)
            ? sourceKey
            : sourceKey + fadeProgramKey;
    // Keep an active receiver shadowed even when the fade ends before the next scene scan.
    if (hooks.cloudShadowUniforms) {
        const lease = retainCloudShadowAttenuationMaterial(
            material,
            hooks.cloudShadowUniforms,
        );
        material.addEventListener('dispose', lease.release);
    }
    return markModelLodMaterial(material, source);
}
