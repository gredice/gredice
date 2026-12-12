import type { IUniform, Vector4 } from 'three';
import { positionGeometry, uniform, wgslFn } from 'three/tsl';
import { ConvertNode, MeshLambertNodeMaterial } from 'three/webgpu';

export type SpriteWobbleShaderUniforms = {
    uSpriteWobbleDirections: IUniform<Vector4>;
    uSpriteWobbleFrequencies: IUniform<Vector4>;
    uSpriteWobbleParams: IUniform<Vector4>;
    uTime: IUniform<number>;
};

// The standalone billboard pivots around its base, first about X, then Z.
// Its secondary phase is independent of the batched ground-cover motion.
const wobble = wgslFn(`
fn grediceSpriteWobble(p: vec3f, t: f32, directions: vec4f, frequencies: vec4f, params: vec4f) -> vec3f {
    let wave = sin(t * frequencies.x + params.y) * 0.9 +
        cos(t * frequencies.y + params.z) * 0.35 +
        sin(t * params.x + params.y * 0.5) * directions.w;
    let crossWave = sin(t * frequencies.z + params.z * 0.7) * 0.75 +
        cos(t * frequencies.w + params.y) * 0.3;
    let x = (directions.y * wave + directions.x * crossWave * 0.55) * directions.z;
    let z = (-directions.x * wave + directions.y * crossWave * 0.55) * directions.z;
    let y = cos(x) * p.y + sin(x) * p.z;
    return vec3f(cos(z) * p.x + sin(z) * y, -sin(z) * p.x + cos(z) * y, cos(x) * p.z - sin(x) * p.y);
}`);

export function createNativeSpriteWobbleMaterial(
    uniforms: SpriteWobbleShaderUniforms,
) {
    const material = new MeshLambertNodeMaterial();
    material.positionNode = new ConvertNode<'vec3'>(
        wobble({
            p: positionGeometry,
            t: uniform(uniforms.uTime.value).onRenderUpdate(
                () => uniforms.uTime.value,
            ),
            directions: uniform(uniforms.uSpriteWobbleDirections.value),
            frequencies: uniform(uniforms.uSpriteWobbleFrequencies.value),
            params: uniform(uniforms.uSpriteWobbleParams.value),
        }),
        'vec3',
    );
    return material;
}
