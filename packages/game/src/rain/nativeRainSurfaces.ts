import type { IUniform, Texture } from 'three';
import {
    attribute,
    cameraProjectionMatrix,
    cameraViewMatrix,
    positionGeometry,
    texture,
    uniform,
    uv,
    varying,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import type { RainPuddleUniforms } from './rainPuddleMesh';
import { rainPuddleRules } from './rainPuddleState';
import type { RainSplashUniforms } from './rainRippleMesh';

const ripple = wgslFn(`
fn grediceRainRipple(coords: vec2f, surface: vec2f, age: f32, rain: f32, wetness: f32, puddles: f32) -> vec4f {
    let radius = mix(0.08, 0.95, age);
    let distance = abs(length(coords * 2.0 - 1.0) - radius);
    let width = max(fwidth(distance), 0.035);
    let ring = 1.0 - smoothstep(0.02, 0.02 + width, distance);
    let envelope = smoothstep(0.0, 0.12, age) * (1.0 - age) * (1.0 - age);
    let strength = mix(smoothstep(0.6, 1.0, wetness) * puddles, smoothstep(0.02, 0.25, rain), surface.x);
    let alpha = ring * envelope * strength * surface.y;
    if (alpha < 0.002) { discard; }
    return vec4f(0.72, 0.82, 0.84, alpha);
}`);

const splashHash = wgsl(`
fn grediceSplashHash(input: u32) -> u32 {
    var x = input;
    x ^= x >> 16u;
    x *= 0x7feb352du;
    x ^= x >> 15u;
    x *= 0x846ca68bu;
    x ^= x >> 16u;
    return x;
}
fn grediceSplashUnit(x: u32) -> f32 { return f32(grediceSplashHash(x) & 0xffffffu) / 16777216.0; }
`);
const splashPosition = wgslFn(
    `
fn grediceSplashPosition(p: vec3f, seed: vec2f, cycle: f32, radius: f32,
    cells: texture_2d<f32>, width: f32, count: f32, view: mat4x4f, projection: mat4x4f) -> vec4f {
    let index = floor(cycle);
    let wrapped = index - 16777216.0 * floor(index / 16777216.0);
    let base = u32(wrapped) * 747796405u + u32(seed.y * 65535.0) * 2891336453u;
    var landing = vec3f(0, -1000, 0);
    let w = i32(width);
    let camera = projection * view;
    for (var k = 0u; k < 6u; k++) {
        let h = grediceSplashHash(base + k * 0x9e3779b9u);
        let cellIndex = i32(h % u32(max(count, 1.0)));
        let cell = textureLoad(cells, vec2i(cellIndex % w, cellIndex / w), 0);
        let jitter = (vec2f(grediceSplashUnit(h ^ 0x68bc21ebu), grediceSplashUnit(h ^ 0x02e5be93u)) * 2.0 - 1.0) * cell.w;
        landing = cell.xyz + vec3f(jitter.x, 0.008, jitter.y);
        let clip = camera * vec4f(landing, 1);
        if (all(abs(clip.xy / clip.w) < vec2f(1.02))) { break; }
    }
    let size = radius * (0.25 + 0.75 * sqrt(fract(cycle)));
    return camera * vec4f(landing + vec3f(p.x, 0.0, p.z) * size * 2.0, 1.0);
}`,
    [splashHash],
);
const splashColor = wgslFn(`
fn grediceSplashColor(coords: vec2f, progress: f32, core: vec3f, edge: vec3f, opacity: f32) -> vec4f {
    let r = length(coords - 0.5) * 2.0;
    let ring = 1.0 - smoothstep(0.04, 0.16, abs(r - 0.8));
    let fade = pow(1.0 - progress, 1.3);
    let impact = 0.85 * (1.0 - smoothstep(0.08, 0.26, r)) * (1.0 - smoothstep(0.0, 0.25, progress));
    let alpha = max(ring * fade, impact) * opacity;
    if (alpha < 0.004) { discard; }
    return vec4f(mix(core, edge, 0.45 * smoothstep(0.7, 0.95, r)), alpha);
}`);

const puddleOutline = wgslFn(`
fn gredicePuddleOutline(outline: vec2f, shape: vec4f) -> vec2f {
    let angle = outline.x;
    let wobble = 1.0 + ${rainPuddleRules.outlineSecond.toFixed(3)} * sin(2.0 * angle + shape.z) +
        ${rainPuddleRules.outlineThird.toFixed(3)} * sin(3.0 * angle + shape.z * 2.3);
    return vec2f(cos(angle), sin(angle)) * wobble * outline.y;
}`);
const puddlePosition = wgslFn(`
fn gredicePuddlePosition(q: vec2f, size: vec2f, pose: vec4f, wet: f32) -> vec3f {
    let local = q * size * (0.55 + 0.45 * smoothstep(0.4, 1.0, wet));
    let c = cos(pose.w);
    let s = sin(pose.w);
    return pose.xyz + vec3f(local.x * c - local.y * s, 0.0, local.x * s + local.y * c);
}`);
const puddleView = wgslFn(`
fn gredicePuddleView(view: mat4x4f, rotation: f32) -> vec2f {
    let back = vec2f(view[0][2], view[2][2]);
    let toward = select(vec2f(0, -1), normalize(back), length(back) > 0.001);
    let c = cos(rotation);
    let s = sin(rotation);
    return vec2f(toward.x * c + toward.y * s, -toward.x * s + toward.y * c);
}`);
const puddleHash = wgsl(
    `fn gredicePuddleHash(n: f32) -> f32 { return fract(sin(n) * 43758.5453123); }`,
);
const puddleColor = wgslFn(
    `
fn gredicePuddleColor(q: vec2f, size: vec2f, toward: vec2f, edge: f32, seed: f32, amount: f32, time: f32,
    ripples: f32, deep: vec3f, light: vec3f, rim: vec3f) -> vec4f {
    if (amount < 0.004) { discard; }
    let shade = clamp(0.5 + 0.495 * dot(q, toward), 0.0, 1.0);
    var color = mix(deep, light, shade * 0.55);
    color = mix(color, rim, smoothstep(0.8, 0.94, edge) * 0.8);
    let glintAt = -toward * 0.42 + vec2f(toward.y, -toward.x) * 0.12;
    let glint = 1.0 - smoothstep(0.12, 0.32, length(q - glintAt) * 1.35);
    color = mix(color, rim, glint * 0.85);
    for (var k = 0; k < 2; k++) {
        let cycle = time / ${rainPuddleRules.rippleSeconds.toFixed(2)} + f32(k) * 0.5 + seed;
        let n = floor(cycle);
        let progress = fract(cycle);
        let center = (vec2f(gredicePuddleHash(n * 3.1 + seed + f32(k)), gredicePuddleHash(n * 7.7 + seed * 2.0 + f32(k))) - 0.5) * 0.9;
        let r = length((q - center) * size) / 0.13;
        let wave = (1.0 - smoothstep(0.0, 0.16, abs(r - progress))) * (1.0 - progress) * ripples;
        color = mix(color, rim, wave * 0.8);
    }
    return vec4f(color, amount * (1.0 - smoothstep(0.95, 1.0, edge)));
}`,
    [puddleHash],
);

function live(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

export function createNativeRainRipple(
    time: IUniform<number>,
    rain: IUniform<number>,
    wetness: IUniform<number>,
    puddles: IUniform<number>,
) {
    const material = new MeshBasicNodeMaterial({
        depthWrite: false,
        toneMapped: false,
        transparent: true,
    });
    const seed = attribute('rippleSeed', 'vec2');
    material.colorNode = new ConvertNode<'vec4'>(
        ripple({
            coords: uv(),
            surface: varying(attribute('rippleSurface', 'vec2')),
            age: varying(live(time).div(seed.y).add(seed.x).fract()),
            rain: live(rain),
            wetness: live(wetness),
            puddles: live(puddles),
        }),
        'vec4',
    );
    return material;
}

export function createNativeRainSplash(
    cells: { count: number; width: number; texture: Texture },
    life: number,
    radius: number,
    time: IUniform<number>,
    u: RainSplashUniforms,
) {
    const material = new MeshBasicNodeMaterial({
        depthWrite: false,
        fog: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        transparent: true,
    });
    const seed = attribute('aSeed', 'vec2');
    const cycle = live(time).div(life).add(seed.x.mul(7));
    material.vertexNode = new ConvertNode<'vec4'>(
        splashPosition({
            p: positionGeometry,
            seed,
            cycle,
            radius,
            cells: texture(cells.texture),
            width: cells.width,
            count: cells.count,
            view: cameraViewMatrix,
            projection: cameraProjectionMatrix,
        }),
        'vec4',
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        splashColor({
            coords: uv(),
            progress: varying(cycle.fract()),
            core: uniform(u.uColor.value),
            edge: uniform(u.uEdge.value),
            opacity: live(u.uAlpha),
        }),
        'vec4',
    );
    return material;
}

export function createNativeRainPuddle(
    time: IUniform<number>,
    wetness: IUniform<number>,
    u: RainPuddleUniforms,
) {
    const material = new MeshBasicNodeMaterial({
        depthWrite: false,
        fog: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        transparent: true,
    });
    const outline = attribute('aOutline', 'vec2');
    const shape = attribute('aShape', 'vec4');
    const pose = attribute('aPuddle', 'vec4');
    const rain = live(wetness).clamp(0, 1);
    const wet = rain
        .smoothstep(0, 0.12)
        .mul(0.55)
        .add(rain.mul(0.45))
        .clamp(0, 1);
    const q = new ConvertNode<'vec2'>(
        puddleOutline({ outline, shape }),
        'vec2',
    );
    const world = new ConvertNode<'vec3'>(
        puddlePosition({ q, size: shape.xy, pose, wet }),
        'vec3',
    );
    material.vertexNode = cameraProjectionMatrix.mul(
        cameraViewMatrix.mul(vec4(world, 1)),
    );
    const toward = new ConvertNode<'vec2'>(
        puddleView({ view: cameraViewMatrix, rotation: pose.w }),
        'vec2',
    );
    const amount = wet
        .smoothstep(0.25, 0.85)
        .mul(live(u.uSnowCover).clamp(0, 1).oneMinus())
        .mul(0.95);
    material.fragmentNode = new ConvertNode<'vec4'>(
        puddleColor({
            q: varying(q),
            size: varying(shape.xy),
            toward: varying(toward),
            edge: varying(outline.y),
            seed: varying(shape.z.add(shape.w.mul(3.17))),
            amount: varying(amount),
            time: live(time),
            ripples: live(u.uRipples),
            deep: uniform(u.uDeep.value),
            light: uniform(u.uLight.value),
            rim: uniform(u.uRim.value),
        }),
        'vec4',
    );
    return material;
}
