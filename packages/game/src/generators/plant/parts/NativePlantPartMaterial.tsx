import { useLayoutEffect, useMemo } from 'react';
import type { ColorRepresentation, Side } from 'three';
import {
    attribute,
    cameraViewMatrix,
    float,
    materialColor,
    modelWorldMatrix,
    normalViewGeometry,
    positionGeometry,
    uniform,
    varying,
    vec2,
    vec4,
    wgslFn,
} from 'three/tsl';
import {
    ConvertNode,
    MeshPhysicalNodeMaterial,
    MeshStandardNodeMaterial,
    ReferenceAttributeNode,
} from 'three/webgpu';
import { idleBreathingPeriodJitter } from '../../../scene/idleBreathing';
import type { usePlantSway } from '../hooks/usePlantSway';
import {
    type createStemSurfaceUniforms,
    PLANT_STEM_MIN_WORLD_RADIUS,
} from '../lib/plant-stem-material';
import {
    PLANT_FOLIAGE_UP_BEND,
    PLANT_LEAF_SPECULAR_INTENSITY,
} from '../lib/plantPartRendering';

const nativeSway = wgslFn(`
fn gredicePlantPartSway(p: vec3f, position: vec3f, instance: mat4x4f,
    t: f32, sway: vec4f, breath: vec4f, wind: vec2f, stem: f32) -> vec3f {
    let jitter = 1.0 + ${idleBreathingPeriodJitter.toFixed(4)} * (fract(breath.w * 7.13) * 2.0 - 1.0);
    let scale = 1.0 + breath.x * sin(t * breath.y * jitter + breath.z);
    let height = smoothstep(0.0, 1.5, max(position.y, 0.0));
    let primary = sin(t * sway.y + sway.z + position.y * 2.15);
    let secondary = cos(t * (sway.y * 1.31) + sway.z * 1.7 + position.x * 1.35 + position.z * 0.85);
    let direction = select(vec2f(1, 0), normalize(wind), length(wind) > 0.0);
    let windBias = sin(dot(position.xz, direction) * 0.85 + t * (sway.y * 0.72) + sway.z * 0.4);
    let amplitude = sway.x * (1.0 + sway.w * 0.75);
    let offset = direction * (primary + secondary * 0.45 + windBias * sway.w * 0.9) * amplitude * height;
    var displaced = p * vec3f(scale, select(scale, 1.0, stem > 0.5), scale);
    displaced.x += offset.x + secondary * amplitude * 0.2 * height;
    displaced.z += offset.y + primary * amplitude * 0.22 * height;
    return (instance * vec4f(displaced, 1)).xyz;
}`);
const taperedStem = wgslFn(`
fn grediceStemPosition(p: vec3f, taper: vec2f, instance: mat4x4f, model: mat4x4f) -> vec3f {
    let worldRadius = max(length((model * vec4f(instance[0].xyz, 0)).xyz), 0.0001);
    let radius = mix(taper.x, taper.y, clamp(p.y, 0.0, 1.0));
    let r = select(0.0, max(radius, ${PLANT_STEM_MIN_WORLD_RADIUS.toFixed(4)} / worldRadius), radius > 0.0);
    let aspect = max(length(instance[1].xyz), 0.0001) / max(length(instance[0].xyz), 0.0001);
    let capLift = max(p.y - 1.0, 0.0) * r / aspect;
    return vec3f(p.x * r, min(p.y, 1.0) + capLift, p.z * r);
}`);
const stemColor = wgslFn(`
fn grediceStemColor(p: vec3f, base: vec3f, detail: vec3f, scale: f32, strength: f32) -> vec4f {
    let wave = sin(p.y * scale + p.x * 7.0);
    let groove = sin(atan2(p.z, p.x) * 8.0 + p.y * (scale * 0.38));
    let mask = smoothstep(-0.15, 0.7, wave * 0.72 + groove * 0.28);
    return vec4f(mix(base, detail, mask * strength), 1.0);
}`);
const leafNormal = wgslFn(`
fn gredicePlantLeafNormal(normal: vec3f, view: mat4x4f, bend: f32) -> vec3f {
    return normalize(normal + normalize(view[1].xyz) * bend);
}`);

type PlantPartOptions = {
    color: ColorRepresentation;
    roughness: number;
    side?: Side;
    foliage?: boolean;
    vertexColors?: boolean;
    /** Shading normal bend toward world up; see `PLANT_FOLIAGE_UP_BEND`. */
    foliageUpBend?: number;
    produce?: boolean;
    stem?: ReturnType<typeof createStemSurfaceUniforms>;
    uniforms: ReturnType<typeof usePlantSway>;
};

function createPlantPart({
    color,
    roughness,
    side,
    foliage,
    vertexColors,
    foliageUpBend = PLANT_FOLIAGE_UP_BEND,
    produce,
    stem,
    uniforms: u,
}: PlantPartOptions) {
    const parameters = {
        color,
        roughness,
        metalness: 0,
        ...(side !== undefined ? { side } : {}),
    };
    const material = foliage
        ? new MeshPhysicalNodeMaterial({
              ...parameters,
              vertexColors: vertexColors ?? false,
              specularIntensity: PLANT_LEAF_SPECULAR_INTENSITY,
          })
        : new MeshStandardNodeMaterial(parameters);
    material.name = 'GeneratedPlantPartNodeMaterial';
    const instance = new ConvertNode<'mat4'>(
        new ReferenceAttributeNode('instanceMatrix', 'mat4'),
        'mat4',
    );
    const local = stem
        ? new ConvertNode<'vec3'>(
              taperedStem({
                  p: positionGeometry,
                  taper: attribute('stemRadius', 'vec2'),
                  instance,
                  model: modelWorldMatrix,
              }),
              'vec3',
          )
        : positionGeometry;
    const position = instance.mul(vec4(local, 1)).xyz;
    const phase = attribute('instanceSwayPhase', 'float');
    const live = (value: { value: number }) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    const windX = uniform(0).onRenderUpdate(() => u.uWindDirection.value[0]);
    const windZ = uniform(0).onRenderUpdate(() => u.uWindDirection.value[1]);
    material.positionNode = new ConvertNode<'vec3'>(
        nativeSway({
            p: local,
            position,
            instance,
            t: live(u.uTime),
            sway: vec4(
                live(u.uSwayAmplitude),
                live(u.uSwaySpeed),
                live(u.uSwayPhase).add(phase),
                live(u.uWindStrength),
            ),
            breath: vec4(
                live(u.uBreathAmplitude),
                live(u.uBreathSpeed),
                live(u.uBreathPhase).add(phase),
                phase,
            ),
            wind: vec2(windX, windZ),
            stem: stem ? 1 : 0,
        }),
        'vec3',
    );
    if (foliage) {
        material.colorNode = vec4(
            varying(attribute('leafInstanceColor', 'vec3')),
            1,
        );
        material.normalNode = new ConvertNode<'vec3'>(
            leafNormal({
                bend: float(foliageUpBend),
                normal: normalViewGeometry,
                view: cameraViewMatrix,
            }),
            'vec3',
        );
    } else if (produce) {
        material.colorNode = vec4(
            varying(attribute('vegetableInstanceColor', 'vec3')),
            1,
        );
    } else if (stem) {
        material.colorNode = new ConvertNode<'vec4'>(
            stemColor({
                p: varying(position),
                base: materialColor.rgb,
                detail: uniform(stem.uStemDetailColor.value),
                scale: live(stem.uStemDetailScale),
                strength: live(stem.uStemDetailStrength),
            }),
            'vec4',
        );
    }
    return material;
}

export function NativePlantPartMaterial({
    color,
    side,
    produce,
    roughness,
    stem,
    foliage,
    vertexColors,
    foliageUpBend,
    uniforms,
}: PlantPartOptions) {
    const material = useMemo(
        () =>
            createPlantPart({
                color,
                side,
                produce,
                roughness,
                stem,
                foliage,
                vertexColors,
                foliageUpBend,
                uniforms,
            }),
        [
            color,
            side,
            produce,
            roughness,
            stem,
            foliage,
            vertexColors,
            foliageUpBend,
            uniforms,
        ],
    );
    useLayoutEffect(() => () => material.dispose(), [material]);
    return <primitive attach="material" object={material} />;
}
