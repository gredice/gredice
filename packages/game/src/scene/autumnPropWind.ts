import { autumnEntranceSway } from '@gredice/js/autumnEntrances';
import { autumnGrassWind } from '@gredice/js/autumnGrasses';
import type { BufferGeometry, IUniform, Material, Vector2 } from 'three';
import {
    modelWorldMatrix,
    positionGeometry,
    positionLocal,
    uniform,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, NodeMaterial } from 'three/webgpu';
import { SeededRNG } from '../generators/plant/lib/rng';
import type { GameQualityProfileTier } from './gameQuality';
import {
    getModelLodRadius,
    getProceduralModelLod,
    inheritModelLodRadius,
    registerProceduralModelLod,
} from './modelLod/modelLod';
import { resolveWindClass, resolveWindSway } from './weather/windClass';

export type AutumnPropWindRole =
    | 'grass'
    | 'seed-heads'
    | 'wreath'
    | 'garland'
    | 'scarf';

/**
 * Prop sway strength, 0 to 1, on the one wind scale (`weather/windClass.ts`):
 * in proportion to the blended wind class like plant sway, 30% under
 * reduced motion. `speed` is the wind class (the API's 0 to 4).
 */
export function resolveAutumnPropWindStrength({
    tier,
    speed,
    snow,
    enabled,
    reducedMotion,
}: {
    tier: GameQualityProfileTier;
    speed: number;
    snow: number;
    enabled: boolean;
    reducedMotion: boolean;
}) {
    if (
        !enabled ||
        tier === 'low' ||
        tier === 'auto-constrained' ||
        !Number.isFinite(speed) ||
        !Number.isFinite(snow)
    )
        return 0;
    // Snow-loaded foliage is still. Strong wind never increases the reserve.
    return (
        resolveWindSway(resolveWindClass({ windSpeed: speed }), reducedMotion) *
        (1 - Math.min(1, Math.max(0, snow) * 4))
    );
}

export function createAutumnPropWindUniforms(
    time: IUniform<number>,
    strength: IUniform<number>,
    direction: IUniform<Vector2>,
    seed: string,
) {
    return {
        uAutumnWindTime: time,
        uAutumnWindStrength: strength,
        uAutumnWindDirection: direction,
        uAutumnWindPhase: {
            value: new SeededRNG(seed).nextRange(0, Math.PI * 2),
        },
    };
}

/** Largest authored sway offset, kept as a culling allowance around swaying geometry. */
export const autumnPropWindCullingPadding = 0.04;

const paddedGeometries = new WeakSet<BufferGeometry>();
const windGeometries = new WeakMap<BufferGeometry, BufferGeometry>();

/** Expands culling bounds once so shader sway never pops out at frustum edges. */
export function padAutumnPropWindCullingBounds(geometry: BufferGeometry) {
    if (paddedGeometries.has(geometry)) return geometry;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    if (geometry.boundingSphere)
        geometry.boundingSphere.radius += autumnPropWindCullingPadding;
    paddedGeometries.add(geometry);
    return geometry;
}

/**
 * Model-level padded clone, shared by every swaying placement of the source so
 * derived overlay caches stay per model. It lives as long as its GLTF source.
 */
export function getAutumnPropWindGeometry(source: BufferGeometry) {
    let geometry = windGeometries.get(source);
    if (!geometry) {
        geometry = padAutumnPropWindCullingBounds(source.clone());
        // Padding keeps the original vertex order, including folded blades.
        const reduce = getProceduralModelLod(source);
        const radius = getModelLodRadius(source);
        if (reduce && radius)
            registerProceduralModelLod(geometry, radius, reduce);
        else inheritModelLodRadius(geometry, source);
        windGeometries.set(source, geometry);
        const padded = geometry;
        const dispose = () => {
            source.removeEventListener('dispose', dispose);
            windGeometries.delete(source);
            padded.dispose();
        };
        source.addEventListener('dispose', dispose);
    }
    return geometry;
}

export type AutumnPropWindBinding = {
    role: AutumnPropWindRole;
    uniforms: ReturnType<typeof createAutumnPropWindUniforms>;
};

const glslPoint = (point: readonly number[]) =>
    `vec3(${point.map((value) => value.toFixed(6)).join(',')})`;

function weightShader(role: AutumnPropWindRole) {
    if (role === 'grass' || role === 'seed-heads') {
        return `return ${autumnGrassWind.maxDisplacement} * smoothstep(
            ${autumnGrassWind.rootHeight.toFixed(6)}, ${role === 'grass' ? '0.32' : '0.66'}, p.y);`;
    }
    if (role === 'scarf') {
        // Authored Patch mesh: only the loose scarf island, below its collar.
        // Patches, hat band, shirt, straw, face and structural wood stay fixed.
        return `return 0.018 * step(0.85, p.y) * step(p.y, 1.025)
            * step(-0.14, p.x) * step(p.x, -0.01) * step(p.z, -0.10)
            * (1.0 - smoothstep(0.87, 1.02, p.y));`;
    }
    const profile =
        autumnEntranceSway[
            role === 'wreath' ? 'AutumnWreathPost' : 'AutumnGarland'
        ];
    const distance = profile.roots
        .map((root) => `distance(p, ${glslPoint(root)})`)
        .reduce((a, b) => `min(${a}, ${b})`);
    return `return ${profile.maxDisplacement} * smoothstep(0.0, 0.25, ${distance});`;
}

/** Analytic local weights also work on snow's generated skirt vertices. */
export function autumnPropWindShader(role: AutumnPropWindRole) {
    return `
uniform float uAutumnWindTime;
uniform float uAutumnWindStrength;
uniform float uAutumnWindPhase;
uniform vec2 uAutumnWindDirection;
float autumnWindWeight(vec3 p) { ${weightShader(role)} }
vec3 autumnWindOffset(vec3 p) {
    if (uAutumnWindStrength <= 0.0) return vec3(0.0);
    float t = uAutumnWindTime;
    float wave = 0.7 * sin(t * 1.15 + uAutumnWindPhase)
        + 0.3 * sin(t * 0.63 + uAutumnWindPhase * 1.7);
    vec3 localWind = normalize(transpose(mat3(modelMatrix)) *
        vec3(uAutumnWindDirection.x, 0.0, uAutumnWindDirection.y));
    return localWind * (autumnWindWeight(p) * uAutumnWindStrength * wave);
}
`;
}

export function patchAutumnPropWindShader(
    vertexShader: string,
    role: AutumnPropWindRole,
) {
    const standard = '#include <begin_vertex>';
    const rain = 'vec4 localPos = vec4(position, 1.0);';
    const snow = 'vec4 transformedPosition = vec4(transformed, 1.0);';
    let patched: string;
    if (vertexShader.includes(standard)) {
        patched = vertexShader.replace(
            standard,
            `${standard}\ntransformed += autumnWindOffset(position);`,
        );
    } else if (vertexShader.includes(rain)) {
        patched = vertexShader.replace(
            rain,
            'vec4 localPos = vec4(position + autumnWindOffset(position), 1.0);',
        );
    } else if (vertexShader.includes(snow)) {
        patched = vertexShader.replace(
            snow,
            `transformed += autumnWindOffset(position);\n${snow}`,
        );
    } else {
        throw new Error('Unsupported autumn prop wind vertex shader');
    }
    return autumnPropWindShader(role) + patched;
}

/** Call only for owned materials; GLTF cache materials must never be patched. */
export function bindAutumnPropWindMaterial(
    material: Material,
    binding: AutumnPropWindBinding,
) {
    if (material instanceof NodeMaterial) {
        return bindNativeAutumnPropWindMaterial(material, binding);
    }
    const previousCompile = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey;
    const key = previousKey.call(material);
    material.onBeforeCompile = (shader, renderer) => {
        previousCompile.call(material, shader, renderer);
        Object.assign(shader.uniforms, binding.uniforms);
        shader.vertexShader = patchAutumnPropWindShader(
            shader.vertexShader,
            binding.role,
        );
    };
    material.customProgramCacheKey = () =>
        `${key}:autumn-prop-wind:${binding.role}:1`;
    material.userData.autumnPropWind = binding;
    material.needsUpdate = true;
    return () => {
        material.onBeforeCompile = previousCompile;
        material.customProgramCacheKey = previousKey;
        delete material.userData.autumnPropWind;
        material.needsUpdate = true;
    };
}

function bindNativeAutumnPropWindMaterial(
    material: NodeMaterial,
    { role, uniforms }: AutumnPropWindBinding,
) {
    const weight = weightShader(role).replaceAll('vec3(', 'vec3f(');
    const sway = wgslFn(
        `
fn grediceAutumnPropSway(p: vec3f, world: mat4x4f, direction: vec2f,
    time: f32, phase: f32, strength: f32) -> vec3f {
    if (strength <= 0.0) { return vec3f(0); }
    let wave = 0.7 * sin(time * 1.15 + phase) +
        0.3 * sin(time * 0.63 + phase * 1.7);
    let basis = mat3x3f(world[0].xyz, world[1].xyz, world[2].xyz);
    let localWind = normalize(transpose(basis) * vec3f(direction.x, 0, direction.y));
    let weight = grediceAutumnPropWindWeight(p);
    return localWind * (weight * strength * wave);
}`,
        [wgsl(`fn grediceAutumnPropWindWeight(p: vec3f) -> f32 { ${weight} }`)],
    );
    const {
        uAutumnWindTime,
        uAutumnWindStrength,
        uAutumnWindDirection,
        uAutumnWindPhase,
    } = uniforms;
    const offset = new ConvertNode<'vec3'>(
        sway({
            p: positionGeometry,
            world: modelWorldMatrix,
            direction: uniform(uAutumnWindDirection.value),
            time: uniform(uAutumnWindTime.value).onRenderUpdate(
                () => uAutumnWindTime.value,
            ),
            phase: uAutumnWindPhase.value,
            strength: uniform(uAutumnWindStrength.value).onRenderUpdate(
                () => uAutumnWindStrength.value,
            ),
        }),
        'vec3',
    );
    const previous = material.positionNode;
    material.positionNode = new ConvertNode<'vec3'>(
        previous ?? positionLocal,
        'vec3',
    ).add(offset);
    material.needsUpdate = true;
    return () => {
        material.positionNode = previous;
        material.needsUpdate = true;
    };
}
