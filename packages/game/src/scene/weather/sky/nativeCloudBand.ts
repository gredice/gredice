import {
    DataTexture,
    FloatType,
    GreaterDepth,
    type IUniform,
    LessEqualDepth,
    RGBAFormat,
} from 'three';
import {
    positionGeometry,
    screenCoordinate,
    texture,
    uniform,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import { bandCloudLobes, bandColumns } from './cloudBand';
import type {
    CloudBandPassUniforms,
    CloudBandUniforms,
} from './cloudBandMaterial';

export function createNativeCloudBandData(u: CloudBandUniforms) {
    const rows = [
        u.uLimit.value,
        u.uLobe.value,
        u.uLobeAmp.value,
        u.uCloudPos.value,
        u.uCloudBox.value,
        u.uCloudLook.value,
    ];
    const width = Math.max(...rows.map((row) => row.length));
    const values = new Float32Array(width * rows.length * 4);
    const band = new DataTexture(
        values,
        width,
        rows.length,
        RGBAFormat,
        FloatType,
    );
    band.name = 'GardenCloudBandData';
    return {
        band,
        update() {
            for (const [row, vectors] of rows.entries()) {
                for (const [column, v] of vectors.entries()) {
                    const index = (row * width + column) * 4;
                    values[index] = v.x;
                    values[index + 1] = v.y;
                    values[index + 2] = v.z;
                    values[index + 3] = v.w;
                }
            }
            band.needsUpdate = true;
        },
    };
}

const shapes = wgsl(`
fn grediceCloudHash(p: vec2f) -> f32 {
    var p3 = fract(p.xyx * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
fn grediceCloudNoise(p: vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    return mix(mix(grediceCloudHash(i), grediceCloudHash(i + vec2f(1, 0)), u.x),
        mix(grediceCloudHash(i + vec2f(0, 1)), grediceCloudHash(i + vec2f(1, 1)), u.x), u.y);
}
fn grediceCloudFbm(p: vec2f, octaves: i32) -> f32 {
    var q = p;
    var sum = 0.0;
    var amp = 0.5;
    var norm = 0.0;
    for (var i = 0; i < octaves; i++) {
        sum += amp * grediceCloudNoise(q);
        norm += amp;
        q = q * 2.07 + vec2f(17.3, 9.1);
        amp *= 0.5;
    }
    return sum / norm;
}
fn grediceCloudBump(p: vec2f) -> f32 {
    let q = clamp(1.0 - dot(p, p), 0.0, 1.0);
    return q * q;
}
fn grediceCloudPacked(data: texture_2d<f32>, row: i32, index: i32) -> f32 {
    return textureLoad(data, vec2i(index / 4, row), 0)[index % 4];
}
fn grediceCloudGrey(c: vec3f, grey: f32) -> vec3f {
    return mix(c, vec3f(dot(c, vec3f(0.3, 0.55, 0.15))), grey);
}
fn grediceCloudHang(p: vec2f, amp: f32) -> vec3f {
    let f = amp * grediceCloudBump(p);
    let shade = dot(normalize(vec3f(p, sqrt(max(0.0, 1.0 - dot(p, p))) + 0.3)), normalize(vec3f(0.25, -0.75, 0.6)));
    let w = f * f * f;
    return vec3f(f, shade * w, w);
}
fn grediceCloudDeck(p: vec2f, limit: f32, deck: vec4f, t: f32, lit: vec3f, shade: vec3f, grey: f32, octaves: i32) -> vec4f {
    let x = p.x + deck.z;
    let seed = deck.w;
    let falloff = clamp(0.42 * limit, 34.0, 80.0);
    let edge = mix(0.25 * (limit - falloff), limit - falloff, deck.y);
    let body = 1.0 - smoothstep(edge - 0.9 * falloff, edge + 0.1 * falloff, p.y);
    var hang = vec3f(0, 0, 1e-5);
    for (var k = -1; k <= 1; k++) {
        let j = floor(x / 210.0) + f32(k);
        let h1 = grediceCloudHash(vec2f(j, seed));
        let h2 = grediceCloudHash(vec2f(j, seed + 7.1));
        let h3 = grediceCloudHash(vec2f(j, seed + 3.7));
        let h4 = grediceCloudHash(vec2f(j, seed + 11.3));
        let rx = 210.0 * mix(0.45, 0.95, h2);
        let ry = falloff * mix(0.35, 0.98, h3);
        let d = vec2f((x - (j + 0.5 + (h1 - 0.5) * 0.7) * 210.0) / rx, (p.y - (edge - ry * 0.7 * h4)) / ry);
        hang += grediceCloudHang(d, mix(0.7, 1.05, h3));

        let j2 = floor((x + 53.0) / 128.0) + f32(k);
        let g1 = grediceCloudHash(vec2f(j2, seed + 21.0));
        let g2 = grediceCloudHash(vec2f(j2, seed + 27.3));
        let g3 = grediceCloudHash(vec2f(j2, seed + 31.9));
        let rx2 = 128.0 * mix(0.4, 0.62, g2);
        let ry2 = falloff * mix(0.32, 0.5, g3);
        let d2 = vec2f((x + 53.0 - (j2 + 0.5 + (g3 - 0.5) * 0.5) * 128.0) / rx2, (p.y - (edge + falloff * 0.1)) / ry2);
        hang += grediceCloudHang(d2, select(mix(0.45, 0.8, g2), 0.0, g1 < 0.35));

        let j3 = floor((x + 17.0) / 74.0) + f32(k);
        let e1 = grediceCloudHash(vec2f(j3, seed + 41.0));
        let e2 = grediceCloudHash(vec2f(j3, seed + 45.7));
        let e3 = grediceCloudHash(vec2f(j3, seed + 49.3));
        let rx3 = 74.0 * mix(0.45, 0.8, e3);
        let ry3 = falloff * mix(0.2, 0.34, e2);
        let d3 = vec2f((x + 17.0 - (j3 + 0.5 + (e3 - 0.5) * 0.6) * 74.0) / rx3,
            (p.y - (edge + falloff * mix(-0.35, 0.3, e2))) / ry3);
        hang += grediceCloudHang(d3, select(mix(0.4, 0.75, e2), 0.0, e1 < 0.45));
    }
    let density = body + hang.x;
    let n = grediceCloudFbm(vec2f(x / 40.0, p.y / 26.0) + vec2f(seed, t * 0.02), octaves);
    let coverage = smoothstep(0.05, 0.6, density + (n - 0.5) * 0.65 * (1.0 - smoothstep(0.35, 1.1, density)));
    let masses = grediceCloudFbm(vec2f(x / 240.0, p.y / 90.0) + vec2f(seed * 1.7, 4.0), octaves);
    let lobeLight = hang.y / hang.z * smoothstep(0.05, 0.5, hang.x);
    let s = 0.24 + 0.38 * smoothstep(0.1, 1.05, p.y / max(edge, 1.0)) + (masses - 0.5) * 1.1 - 0.3 * lobeLight;
    let color = grediceCloudGrey(mix(lit, shade, clamp(s, 0.0, 1.0)), grey);
    let alpha = deck.x * coverage * mix(0.8, 0.92, 1.0 - smoothstep(0.0, max(edge, 0.001), p.y));
    return vec4f(color * alpha, alpha);
}
fn grediceCloudLinear(c: vec3f) -> vec3f {
    return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045));
}`);

const cloudBand = wgslFn(
    `
fn grediceCloudBand(data: texture_2d<f32>, screen: vec2f, view: vec2f, pixelRatio: f32, t: f32,
    deck: vec4f, lit: vec3f, shade: vec3f, rim: vec3f, sun: vec2f, glowColor: vec3f,
    glowPosition: vec3f, glow: f32, hazeColor: vec3f, haze: vec4f, grey: f32, clouds: f32, octaves: f32) -> vec4f {
    let p = screen / pixelRatio;
    let column = clamp(p.x / view.x * ${bandColumns}.0 - 0.5, 0.0, ${bandColumns - 1}.0);
    let c0 = i32(floor(column));
    let c1 = min(c0 + 1, ${bandColumns - 1});
    let limit = mix(grediceCloudPacked(data, 0, c0), grediceCloudPacked(data, 0, c1), fract(column));
    var acc = vec4f(0);
    if (p.y < limit + 1.0) {
        if (deck.x > 0.001) { acc = grediceCloudDeck(p, limit, deck, t, lit, shade, grey, i32(octaves)); }
        let toSun = normalize(sun - p + vec2f(1e-3, 0.0));
        let lightDirection = normalize(vec3f(toSun, 0.75));
        for (var i = 0; i < i32(clouds); i++) {
            let center = textureLoad(data, vec2i(i, 3), 0);
            if (center.w <= 0.001) { continue; }
            let q = (p - center.xy) / center.z;
            let bounds = textureLoad(data, vec2i(i, 4), 0);
            if (any(q < bounds.xy) || any(q > bounds.zw)) { continue; }
            let look = textureLoad(data, vec2i(i, 5), 0);
            var density = 0.0;
            var direction = vec2f(0);
            var lambert = 0.0;
            var weight = 0.0;
            for (var k = 0; k < ${bandCloudLobes}; k++) {
                let index = i * ${bandCloudLobes} + k;
                let amp = grediceCloudPacked(data, 2, index);
                if (amp <= 0.0) { continue; }
                let lobe = textureLoad(data, vec2i(index, 1), 0);
                let phase = f32(k) * 1.7 + look.w;
                let radius = lobe.zw * (1.0 + 0.05 * sin(t * 0.11 + phase));
                let lobeCenter = lobe.xy + vec2f(3.0 * sin(t * 0.07 + phase * 1.3), 1.5 * sin(t * 0.09 + phase));
                let d = (q - lobeCenter) / radius;
                let f = amp * grediceCloudBump(d);
                density += f;
                direction += f * d;
                let w = f * f * f + 1e-6;
                let n = normalize(vec3f(d, sqrt(max(0.0, 1.0 - dot(d, d))) + 0.2));
                lambert += w * dot(n, lightDirection);
                weight += w;
            }
            if (density <= 0.0) { continue; }
            let height = look.z;
            let rag = (grediceCloudNoise(vec2f(q.x / 24.0, look.w)) - 0.5) * 0.12 * height;
            let base = 1.0 - smoothstep(-0.05 * height, 0.12 * height, q.y + rag);
            let noise = grediceCloudFbm(q / 30.0 + vec2f(look.w + t * 0.015, look.w * 0.37), i32(octaves));
            let eroded = (density + (noise - 0.5) * 0.5 * look.y * (1.0 - smoothstep(0.3, 1.0, density))) *
                mix(1.0, base, select(1.0, 0.7, look.y > 1.3));
            let coverage = smoothstep(0.04, 0.55, eroded);
            let alpha = clamp(coverage * mix(0.6, 0.9, smoothstep(0.4, 1.3, density)) * center.w, 0.0, 0.92);
            let facing = dot(normalize(direction + vec2f(0.0, 1e-4)), toSun);
            let high = clamp(-q.y / height, 0.0, 1.0);
            let shadeMix = 0.42 - mix(0.5, 0.28, deck.y) * lambert / weight + 0.5 * (1.0 - smoothstep(0.0, 0.5, high)) + 0.22 * deck.y + look.x;
            let color = grediceCloudGrey(mix(lit, shade, clamp(shadeMix, 0.0, 1.0)), grey);
            let edge = 1.0 - smoothstep(0.2, 0.8, density);
            let shaded = mix(color, rim, 0.5 * (1.0 - deck.y) * edge * max(0.0, facing));
            acc = vec4f(shaded * alpha, alpha) + acc * (1.0 - alpha);
        }
    }
    var color = select(hazeColor, acc.rgb / max(acc.a, 1e-4), acc.a > 1e-4);
    let flash = glow * exp(-pow(distance(p, glowPosition.xy) / max(glowPosition.z, 1.0), 2.0));
    color = mix(color, glowColor, clamp(flash, 0.0, 0.4));
    let alpha = acc.a * (1.0 - smoothstep(limit - 8.0, limit, p.y));
    let mist = haze.x * haze.y * smoothstep(0.5, haze.z, 1.0 - p.y / view.y);
    let finalAlpha = alpha + mist * (1.0 - alpha);
    if (finalAlpha < 0.002) { discard; }
    let srgb = (color * alpha + hazeColor * mist * (1.0 - alpha)) / finalAlpha;
    return vec4f(grediceCloudLinear(srgb), finalAlpha * haze.w);
}`,
    [shapes],
);

function live(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

export function createNativeCloudBand(
    u: CloudBandPassUniforms,
    data: ReturnType<typeof createNativeCloudBandData>,
    clouds: number,
    octaves: number,
    overGarden: boolean,
) {
    const material = new MeshBasicNodeMaterial({
        depthFunc: overGarden ? GreaterDepth : LessEqualDepth,
        depthTest: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        transparent: true,
        name: overGarden
            ? 'CloudBandOverGardenNodeMaterial'
            : 'CloudBandNodeMaterial',
    });
    material.vertexNode = vec4(
        positionGeometry.x,
        positionGeometry.y.greaterThan(0).select(1, live(u.uBottomNdc)),
        0.999999,
        1,
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        cloudBand({
            data: texture(data.band),
            screen: screenCoordinate,
            view: uniform(u.uView.value),
            pixelRatio: live(u.uPixelRatio),
            t: live(u.uTime),
            deck: vec4(
                live(u.uDeck),
                live(u.uDeckGrow),
                live(u.uDeckScroll),
                live(u.uDeckSeed),
            ),
            lit: uniform(u.uLit.value),
            shade: uniform(u.uShade.value),
            rim: uniform(u.uRim.value),
            sun: uniform(u.uSunPx.value),
            glowColor: uniform(u.uGlowColor.value),
            glowPosition: uniform(u.uGlowPos.value),
            glow: live(u.uGlow),
            hazeColor: uniform(u.uHazeColor.value),
            haze: vec4(
                live(u.uHazeOn),
                live(u.uHaze),
                live(u.uHazeFull),
                live(u.uOver),
            ),
            grey: live(u.uGrey),
            clouds,
            octaves,
        }),
        'vec4',
    );
    return material;
}
