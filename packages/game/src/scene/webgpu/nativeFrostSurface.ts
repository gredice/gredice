import type { IUniform } from 'three';
import {
    cameraViewMatrix,
    float,
    mix,
    normalWorldGeometry,
    positionWorld,
    uniform,
    vec3,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, type Node } from 'three/webgpu';
import {
    type FrostSurfaceUniforms,
    frostSurfaceStyle as frost,
    frostAlbedo,
} from '../cold/frostSurfaceShader';

const noise = wgsl(`
fn grediceFrostHash(p: vec2f) -> f32 {
    var p3 = fract(p.xyx * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
fn grediceFrostHash2(p: vec2f) -> vec2f {
    var p3 = fract(p.xyx * vec3f(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
}
fn grediceFrostNoise(p: vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(grediceFrostHash(i), grediceFrostHash(i + vec2f(1, 0)), u.x),
        mix(grediceFrostHash(i + vec2f(0, 1)), grediceFrostHash(i + 1), u.x),
        u.y
    );
}
`);

const frostPatch = wgslFn(
    `
fn grediceFrostPatch(world: vec3f, normalY: f32, intensity: f32) -> vec4f {
    if (intensity <= 0.001) { return vec4f(0); }
    let amount = clamp(intensity, 0.0, 1.0);
    let top = smoothstep(0.3, 0.75, normalY);
    let field = 0.74 * grediceFrostNoise(world.xz) +
        0.26 * grediceFrostNoise(world.xz * 2.3 + 17.0);
    let edge = mix(${frost.edge[0]}, ${frost.edge[1]}, amount);
    let coverage = smoothstep(edge - 0.025, edge + 0.025, field) * min(1.0, amount * 1.6);
    let core = smoothstep(edge + 0.04, edge + 0.08, field);
    return vec4f(top * amount * ${frost.veil}, top * coverage * ${frost.patch}, core, top * coverage);
}`,
    [noise],
);

const sparkle = wgslFn(
    `
fn grediceFrostSparkle(world: vec3f, view: mat4x4f, time: f32, strength: f32, enabled: f32) -> f32 {
    if (enabled <= 0.001) { return 0.0; }
    let cell = ${frost.sparkleCell};
    let id = floor(world.xz / cell);
    let cycle = time / ${frost.sparkleCycleSeconds.toFixed(4)} + grediceFrostHash(id + 27.1) * 5.0;
    let roundIndex = floor(cycle) - 97.0 * floor(floor(cycle) / 97.0);
    let phase = fract(cycle);
    let life = smoothstep(0.0, 0.12, phase) * (1.0 - smoothstep(0.16, 0.32, phase));
    let present = step(grediceFrostHash(id + 91.3 + roundIndex * 7.31), ${frost.sparkleDensity});
    let centre = (id + 0.32 + grediceFrostHash2(id + 3.1 + roundIndex * 1.97) * 0.36) * cell;
    let offset = vec4f(world.x - centre.x, 0.0, world.z - centre.y, 0.0);
    let size = ${frost.sparkleRadius} * mix(0.65, 1.0, grediceFrostHash(id + 5.7)) * (0.4 + 0.6 * life);
    let p = abs((view * offset).xy / size);
    let star = pow(p.x, 0.62) + pow(p.y, 0.62) - 1.0;
    let aa = max(fwidth(star), 0.001);
    return strength * present * life * (1.0 - smoothstep(-aa, aa, star));
}`,
    [noise],
);

const paint = wgslFn(`
fn grediceFrostPaint(base: vec3f, mask: vec4f, rime: vec3f, light: vec3f) -> vec3f {
    let veil = mix(rime, light, ${frost.veilLight});
    let band = mix(rime, light, ${frost.band});
    return mix(mix(base, veil, mask.x), mix(band, rime, mask.z), mask.y);
}`);

function frostColor([r, g, b]: readonly [number, number, number]) {
    return vec3(
        Number(r.toFixed(4)),
        Number(g.toFixed(4)),
        Number(b.toFixed(4)),
    );
}

export function nativeFrostSurface(
    uniforms: FrostSurfaceUniforms,
    albedo: Node<'vec3'>,
    wetness: Node<'float'> | number,
) {
    const live = (value: IUniform<number>) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    const dry = (typeof wetness === 'number' ? float(wetness) : wetness)
        .clamp(0, 1)
        .oneMinus();
    const intensity = live(uniforms.intensity);
    const sparkles = live(uniforms.sparkleAmount);
    const mask = new ConvertNode<'vec4'>(
        frostPatch({
            world: positionWorld,
            normalY: normalWorldGeometry.y,
            intensity,
        }),
        'vec4',
    );
    const base = new ConvertNode<'vec3'>(
        paint({
            base: albedo,
            mask,
            rime: frostColor(frostAlbedo.rime),
            light: frostColor(frostAlbedo.rimeLight),
        }),
        'vec3',
    );
    const shine = new ConvertNode<'float'>(
        sparkle({
            world: positionWorld,
            view: cameraViewMatrix,
            time: live(uniforms.sparkleTime),
            strength: mask.w.mul(dry).mul(sparkles),
            enabled: intensity.mul(sparkles),
        }),
        'float',
    );
    return {
        base: mix(albedo, base, dry),
        matte: mask.x.max(mask.y).mul(dry),
        shine,
    };
}
