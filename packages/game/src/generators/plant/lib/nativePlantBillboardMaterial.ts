import type { Color, IUniform, Texture } from 'three';
import {
    attribute,
    cameraViewMatrix,
    mat4,
    mix,
    modelWorldMatrix,
    modelWorldMatrixInverse,
    positionGeometry,
    texture,
    uniform,
    uv,
    varying,
    vec2,
    vec3,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import {
    ConvertNode,
    MeshLambertNodeMaterial,
    ReferenceAttributeNode,
} from 'three/webgpu';
import { idleBreathingPeriodJitter } from '../../../scene/idleBreathing';
import type { usePlantSway } from '../hooks/usePlantSway';
import {
    type createPlantBillboardShapeUniforms,
    PLANT_BILLBOARD_ACCENT_DOTS,
    PLANT_BILLBOARD_ACCENT_JITTER,
    PLANT_BILLBOARD_ACCENT_RADIUS_LIMIT,
    PLANT_BILLBOARD_CAP_LIFT,
    PLANT_BILLBOARD_DOT_FILL,
    PLANT_BILLBOARD_SOLID_COVERAGE,
} from './plantMidBillboardMaterial';
import { PLANT_FOLIAGE_UP_BEND } from './plantPartRendering';
import { plantSpriteAlphaTest } from './plantSpriteInstances';

export type PlantCardUniforms = ReturnType<typeof usePlantSway> &
    ReturnType<typeof createPlantBillboardShapeUniforms> & {
        uTint: IUniform<Color>;
    };

const cardPosition = wgslFn(`
fn grediceCropCardPosition(
    p: vec3f, model: mat4x4f, inverseModel: mat4x4f, view: mat4x4f, instance: mat4x4f,
    t: f32, sway: vec4f, breath: vec4f, wind: vec2f, depthBias: f32, batched: f32, weight: f32
) -> vec3f {
    let center = (model * instance[3]).xyz;
    let height = smoothstep(0.0, 1.5, max(center.y, 0.0));
    let primary = sin(t * sway.y + sway.z + center.y * 2.15);
    let secondary = cos(t * (sway.y * 1.31) + sway.z * 1.7 + center.x * 1.35 + center.z * 0.85);
    let windDirection = select(vec2f(1, 0), normalize(wind), length(wind) > 0.0);
    let windBias = sin(dot(center.xz, windDirection) * 0.85 + t * (sway.y * 0.72) + sway.z * 0.4);
    let amplitude = sway.x * (1.0 + sway.w * 0.75);
    let offset = windDirection * (primary + secondary * 0.45 + windBias * sway.w * 0.9) * amplitude * height;
    let worldFromView = transpose(mat3x3f(view[0].xyz, view[1].xyz, view[2].xyz));
    let shift = vec3f(offset.x + secondary * amplitude * 0.2 * height, 0.0,
        offset.y + primary * amplitude * 0.22 * height) + worldFromView * vec3f(0, 0, depthBias);
    let jitter = 1.0 + ${idleBreathingPeriodJitter.toFixed(4)} * (fract(breath.w * 7.13) * 2.0 - 1.0) * batched;
    let scale = 1.0 + breath.x * sin(t * breath.y * jitter + breath.z);
    if (batched > 0.5) {
        let cardInView = (instance * vec4f(p * scale, 0)).xyz;
        return instance[3].xyz + (inverseModel * vec4f(worldFromView * cardInView + shift * weight, 0)).xyz;
    }
    return p * scale + (inverseModel * vec4f(shift, 0)).xyz;
}`);

const silhouettes = wgsl(`
fn grediceCropLobe(p: vec2f, center: vec2f, radius: vec2f) -> f32 {
    return (length((p - center) / radius) - 1.0) * min(radius.x, radius.y);
}
fn grediceCropClump(p: vec2f) -> f32 {
    let body = grediceCropLobe(p, vec2f(0.5, 0.36), vec2f(0.46, 0.33));
    let left = grediceCropLobe(p, vec2f(0.27, 0.6), vec2f(0.23, 0.25));
    let right = grediceCropLobe(p, vec2f(0.73, 0.6), vec2f(0.23, 0.25));
    let crown = grediceCropLobe(p, vec2f(0.5, 0.73), vec2f(0.25, 0.24));
    return max(min(min(body, left), min(right, crown)), 0.03 - p.y);
}
fn grediceCropAccent(p: vec2f, seed: f32, mirror: f32, aspect: f32, center: f32, radius: f32,
    base: vec2f, scale: f32, index: f32) -> vec3f {
    let dotRadius = radius * scale;
    let jitterX = sin(seed * (1.3 + index * 0.9) + index * 2.1);
    let jitterY = sin(seed * (2.3 + index * 0.7) + index * 1.3 + 1.0);
    let u = 0.5 + (base.x + jitterX * ${PLANT_BILLBOARD_ACCENT_JITTER.x.toFixed(3)}) * mirror;
    let v = center + (base.y + jitterY * ${PLANT_BILLBOARD_ACCENT_JITTER.y.toFixed(3)}) * aspect;
    let anchor = vec2f(clamp(u, dotRadius, 1.0 - dotRadius), clamp(v, dotRadius * aspect, 1.0 - dotRadius * aspect));
    let offset = (p - anchor) * vec2f(1.0, 1.0 / aspect);
    return vec3f(offset / dotRadius, length(offset) - dotRadius * ${PLANT_BILLBOARD_DOT_FILL.toFixed(3)});
}
fn grediceCropAccentDistance(p: vec2f, packed: f32, seed: f32, aspect: f32) -> vec3f {
    let steps = floor(fract(packed) * 4096.0 + 0.5);
    let center = (steps - 64.0 * floor(steps / 64.0)) / 63.0;
    let radius = max(floor(steps / 64.0) / 63.0 * ${PLANT_BILLBOARD_ACCENT_RADIUS_LIMIT.toFixed(3)}, 0.001);
    if (floor(packed) > 1.5) {
        let mirror = select(1.0, -1.0, fract(seed * 0.618034) > 0.5);
        var nearest = vec3f(0, 0, 1e4);
        ${PLANT_BILLBOARD_ACCENT_DOTS.map(
            (dot, index) => `{
            let candidate = grediceCropAccent(p, seed, mirror, aspect, center, radius, vec2f(${dot.x.toFixed(3)}, ${dot.y.toFixed(3)}), ${dot.scale.toFixed(3)}, ${index.toFixed(1)});
            nearest = select(nearest, candidate, candidate.z < nearest.z);
        }`,
        ).join('\n        ')}
        return nearest;
    }
    let offset = (p - vec2f(0.5, max(center, radius * aspect))) * vec2f(1.0, 1.0 / aspect);
    return vec3f(offset / radius, length(offset) - radius * ${PLANT_BILLBOARD_DOT_FILL.toFixed(3)});
}`);

const cardSurface = wgslFn(
    `
fn grediceCropCardSurface(
    coords: vec2f, shape: f32, capStrength: f32, tint: vec3f, highlight: vec3f, accent: vec4f,
    aspect: f32, seed: f32, view: mat4x4f, edgePass: f32
) -> mat4x4f {
    let point = coords * 2.0 - 1.0;
    var signedEdge = ${PLANT_BILLBOARD_DOT_FILL.toFixed(3)} - length(point);
    var normalOffset = point * 0.45;
    var color = tint;
    let clump = shape > 0.5 && shape < 1.5;
    if (shape > 1.5) {
        signedEdge = 1.0 - abs(point.x);
        normalOffset = vec2f(point.x * 0.7, 0.0);
    } else if (clump) {
        signedEdge = -grediceCropClump(coords);
        normalOffset = (coords - vec2f(0.5, 0.4)) * vec2f(0.9, 0.7);
        let cap = mix(${PLANT_BILLBOARD_CAP_LIFT.base.toFixed(2)}, ${PLANT_BILLBOARD_CAP_LIFT.top.toFixed(2)}, smoothstep(0.25, 0.85, coords.y));
        color = mix(color, highlight, cap * capStrength);
    }
    let edgeWidth = max(fwidth(signedEdge), 0.002);
    var coverage = smoothstep(-edgeWidth, 0.0, signedEdge);
    let paintedDot = grediceCropAccentDistance(coords, accent.w, seed, max(aspect, 0.0001));
    let dotEdge = -paintedDot.z;
    let accentWidth = max(fwidth(dotEdge), 0.002);
    var showAccent = 0.0;
    if (clump && accent.w >= 1.0) {
        showAccent = smoothstep(-accentWidth, accentWidth, dotEdge);
        color = mix(color, accent.rgb, showAccent);
        normalOffset = mix(normalOffset, paintedDot.xy * 0.45, showAccent);
        coverage = max(coverage, smoothstep(-accentWidth, 0.0, dotEdge));
    }
    let solid = coverage >= ${PLANT_BILLBOARD_SOLID_COVERAGE.toFixed(3)};
    if ((edgePass < 0.5 && !solid) || (edgePass > 0.5 && (coverage <= 0.01 || solid))) {
        discard;
    }
    let normalDepth = sqrt(max(1.0 - dot(normalOffset, normalOffset), 0.0));
    var normal = normalize(vec3f(normalOffset, max(normalDepth, 0.35)));
    if (clump) { normal = normalize(normal + normalize(view[1].xyz) * (${PLANT_FOLIAGE_UP_BEND.toFixed(3)} * (1.0 - showAccent))); }
    return mat4x4f(vec4f(color, coverage), vec4f(normal, 0), vec4f(0), vec4f(0));
}`,
    [silhouettes],
);

const cardAspect = wgslFn(`
fn grediceCropCardAspect(model: mat4x4f, instance: mat4x4f) -> f32 {
    let m = model * instance;
    return length(m[0].xyz) / max(length(m[1].xyz), 0.0001);
}`);

const cropColor = wgslFn(
    'fn grediceCropColor(surface: mat4x4f) -> vec4f { return surface[0]; }',
);
const cropNormal = wgslFn(
    'fn grediceCropNormal(surface: mat4x4f) -> vec3f { return surface[1].xyz; }',
);

function live(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

function createNativeCardPosition(
    u: ReturnType<typeof usePlantSway>,
    instanced: boolean,
    depthBias?: IUniform<number>,
) {
    const instance = instanced
        ? new ReferenceAttributeNode('instanceMatrix', 'mat4')
        : mat4();
    const phase = instanced
        ? attribute('instanceSwayPhase', 'float')
        : uniform(0);
    const direction = uniform(0).onRenderUpdate(
        () => u.uWindDirection.value[0],
    );
    const windZ = uniform(0).onRenderUpdate(() => u.uWindDirection.value[1]);
    const spriteCenter =
        depthBias === undefined ? attribute('instanceCenter', 'vec4') : null;
    const positionNode = new ConvertNode<'vec3'>(
        cardPosition({
            p: spriteCenter
                ? positionGeometry.add(vec3(spriteCenter.xy, 0))
                : positionGeometry,
            model: modelWorldMatrix,
            inverseModel: modelWorldMatrixInverse,
            view: cameraViewMatrix,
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
            wind: vec2(direction, windZ),
            depthBias: depthBias ? live(depthBias) : 0,
            batched: instanced ? 1 : 0,
            weight: spriteCenter
                ? mix(spriteCenter.z, spriteCenter.w, uv().y)
                : 1,
        }),
        'vec3',
    );
    return { positionNode, phase, instance };
}

export function createNativePlantSprite(
    u: ReturnType<typeof usePlantSway>,
    atlas: Texture,
) {
    const material = new MeshLambertNodeMaterial({
        name: 'PlantSpriteNodeMaterial',
        alphaTest: plantSpriteAlphaTest,
    });
    material.positionNode = createNativeCardPosition(u, true).positionNode;
    const tile = varying(attribute('instanceTile', 'vec4'));
    const tint = varying(attribute('instanceTint', 'vec3'));
    const color = texture(atlas, tile.xy.add(uv().mul(tile.zw)));
    material.colorNode = vec4(color.rgb.mul(tint), color.a);
    material.normalNode = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    return material;
}

export function createNativePlantCard(
    u: PlantCardUniforms,
    instanced: boolean,
    edgePass: boolean,
) {
    const material = new MeshLambertNodeMaterial({
        depthWrite: !edgePass,
        name: edgePass
            ? 'PlantCardNodeMaterial:edge'
            : 'PlantCardNodeMaterial:solid',
        transparent: edgePass,
    });
    const { positionNode, phase, instance } = createNativeCardPosition(
        u,
        instanced,
        u.uDepthBias,
    );
    material.positionNode = positionNode;
    const surface = new ConvertNode<'mat4'>(
        cardSurface({
            coords: uv(),
            shape: live(u.uShape),
            capStrength: live(u.uCapStrength),
            tint: instanced
                ? varying(attribute('instanceTint', 'vec3'))
                : uniform(u.uTint.value),
            highlight: uniform(u.uFoliageHighlight.value),
            accent: instanced
                ? varying(attribute('instanceAccent', 'vec4'))
                : uniform(u.uAccent.value),
            aspect: varying(
                new ConvertNode<'float'>(
                    cardAspect({ model: modelWorldMatrix, instance }),
                    'float',
                ),
            ),
            seed: instanced ? varying(phase) : live(u.uAccentSeed),
            view: cameraViewMatrix,
            edgePass: edgePass ? 1 : 0,
        }),
        'mat4',
    ).toVar();
    material.colorNode = new ConvertNode<'vec4'>(
        cropColor({ surface }),
        'vec4',
    );
    material.normalNode = new ConvertNode<'vec3'>(
        cropNormal({ surface }),
        'vec3',
    );
    return material;
}
