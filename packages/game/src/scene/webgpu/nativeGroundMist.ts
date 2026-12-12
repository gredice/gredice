import { Vector4 } from 'three';
import { positionWorld, uniform, wgsl, wgslFn } from 'three/tsl';
import type { Node, WebGPURenderer } from 'three/webgpu';
import {
    type GroundMistUniformValues,
    groundMistRules as rules,
} from '../weather/fog/groundMistShaderChunk';

const helpers = wgsl(`
fn grediceMistRowHash(row: f32, salt: f32) -> f32 {
    return fract(sin(row * 12.9898 + salt * 78.233) * 43758.5453);
}
fn grediceMistDisplay(rgb: vec3f) -> vec3f {
    let high = 1.055 * pow(max(rgb, vec3f(0)), vec3f(1.0 / 2.4)) - 0.055;
    return select(high, rgb * 12.92, rgb <= vec3f(0.0031308));
}
fn grediceMistLinear(rgb: vec3f) -> vec3f {
    let high = pow((rgb + 0.055) / 1.055, vec3f(2.4));
    return select(high, rgb / 12.92, rgb <= vec3f(0.04045));
}`);

const mixMist = wgslFn(
    `
fn grediceNativeMist(color: vec4f, p: vec3f, params: vec4f, role: vec4f,
    axis: vec4f, view: vec4f, center: vec4f) -> vec4f {
    if (params.x + params.w <= 0.0001) { return color; }
    let along = dot(p.xz, axis.xy);
    let depth = dot(p.xz, axis.zw) / ${rules.bandSpacing};
    let row = floor(depth + 0.5);
    let edge = ${rules.bandEdge} * mix(${rules.rowWidth[0]}, 1.0, grediceMistRowHash(row, 1.0));
    let shift = (grediceMistRowHash(row, 6.0) - 0.5) * ${2 * rules.rowShift};
    let band = 1.0 - smoothstep(${rules.bandCore}, edge, abs(depth - row - shift));
    let frequency = ${rules.pillFrequency} * mix(${rules.rowFrequency[0]}, ${rules.rowFrequency[1]}, grediceMistRowHash(row, 2.0));
    let density = mix(${rules.rowDensity[0]}, ${rules.rowDensity[1]}, grediceMistRowHash(row, 3.0)) *
        mix(1.0, ${rules.rowGapDensity}, step(${1 - rules.rowGapShare}, grediceMistRowHash(row, 4.0)));
    let phase = along * frequency + row * ${rules.pillRowOffset} + params.y * (0.8 + 0.3 * sin(row * 1.7));
    let wave = mix(sin(phase), sin(phase * ${rules.pillBeatFrequency} +
        grediceMistRowHash(row, 5.0) * 6.2832), ${rules.pillBeatShare});
    let pills = smoothstep(${rules.pillLow}, ${rules.pillHigh}, wave);
    let height = p.y - params.z;
    let mist = params.x * (${rules.baseDensity} + ${rules.bandDensity} * band * pills * density * center.w) *
        (1.0 - smoothstep(${rules.fadeBottom}, ${rules.fadeTop}, height));
    let up = dot(p - center.xyz, view.xyz) * view.w;
    let haze = params.w * smoothstep(0.0, ${rules.hazeTop}, up);
    let cap = mix(${rules.groundCap}, ${rules.standingCap},
        smoothstep(${rules.groundBandBottom}, ${rules.groundBandTop}, height));
    let share = clamp(max(mist, haze), 0.0, cap);
    let display = grediceMistDisplay(color.rgb);
    let mixed = sqrt(max(mix(display * display, role.rgb * role.rgb, share), vec3f(0)));
    return vec4f(grediceMistLinear(mixed), color.a);
}`,
    [helpers],
);

function createMistUniforms() {
    return {
        params: uniform(new Vector4(0, 0, 0, 0)),
        role: uniform(new Vector4()),
        axis: uniform(new Vector4()),
        view: uniform(new Vector4()),
        center: uniform(new Vector4()),
    };
}

const rendererUniforms = new WeakMap<
    WebGPURenderer,
    ReturnType<typeof createMistUniforms>
>();

function getMistUniforms(renderer: WebGPURenderer) {
    const existing = rendererUniforms.get(renderer);
    if (existing) return existing;
    const uniforms = createMistUniforms();
    rendererUniforms.set(renderer, uniforms);
    return uniforms;
}

export function writeNativeGroundMist(
    renderer: WebGPURenderer,
    values: GroundMistUniformValues,
) {
    const { params, role, axis, view, center } = getMistUniforms(renderer);
    const alongLength = Math.hypot(values.alongX, values.alongZ) || 1;
    const alongX = values.alongX / alongLength;
    const alongZ = values.alongZ / alongLength;
    params.value.set(values.amount, values.phase, values.groundY, values.haze);
    role.value.set(...values.color, 1);
    axis.value.set(alongX, alongZ, -alongZ, alongX);
    view.value.set(...values.up, 1 / Math.max(1e-4, values.halfHeight));
    center.value.set(...values.center, values.bandScale ?? 1);
}

export function clearNativeGroundMist(renderer: WebGPURenderer) {
    const { value } = getMistUniforms(renderer).params;
    value.x = 0;
    value.w = 0;
}

export function applyNativeGroundMist(renderer: WebGPURenderer, color: Node) {
    return mixMist({ color, p: positionWorld, ...getMistUniforms(renderer) });
}
