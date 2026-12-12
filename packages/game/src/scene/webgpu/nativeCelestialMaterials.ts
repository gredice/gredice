import {
    AdditiveBlending,
    type Color,
    DoubleSide,
    type IUniform,
    type MaterialParameters,
    type Vector2,
} from 'three';
import {
    attribute,
    cameraProjectionMatrix,
    modelViewMatrix,
    positionGeometry,
    uniform,
    uv,
    varying,
    vec4,
    viewportSize,
    viewportTexture,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import { PERSEIDS_RENDERING } from '../perseids';
import { displayBlend } from './nativeDisplayBlend';

const sun = wgslFn(`
fn grediceSun(coords: vec2f, tint: vec3f, opacity: f32, glowScale: f32) -> vec4f {
    let distance = length(coords * 2.0 - 1.0);
    let disc = 1.0 - smoothstep(0.30, 0.34, distance);
    let glow = (1.0 - smoothstep(0.32, 0.9, distance)) * 0.1 * glowScale;
    let alpha = clamp(disc + glow, 0.0, 1.0) * opacity;
    if (alpha < 0.001) { discard; }
    return vec4f(tint, alpha);
}`);

const moon = wgslFn(`
fn grediceMoon(coords: vec2f, tint: vec3f, opacity: f32, phase: f32, brightLimbAngle: f32) -> vec4f {
    let point = coords * 2.0 - 1.0;
    let distance = length(point);
    let discPoint = point / 0.42;
    let s = sin(brightLimbAngle);
    let c = cos(brightLimbAngle);
    let brightAxis = dot(discPoint, vec2f(c, s));
    let crossAxis = dot(discPoint, vec2f(-s, c));
    let cycle = cos(phase * 6.2831853);
    let terminator = cycle * sqrt(max(0.0, 1.0 - crossAxis * crossAxis));
    let lit = smoothstep(terminator - 0.04, terminator + 0.04, brightAxis);
    let discEdge = 1.0 - smoothstep(0.41, 0.43, distance);
    let glow = (1.0 - smoothstep(0.42, 0.95, distance)) * 0.055 * (1.0 - cycle);
    let alpha = (lit * discEdge + glow) * opacity;
    if (alpha < 0.001) { discard; }
    return vec4f(tint, alpha);
}`);

const eclipse = wgslFn(`
fn grediceSolarEclipse(coords: vec2f, moonCenter: vec2f, moonRadius: f32, opacity: f32) -> vec4f {
    let point = coords * 2.0 - 1.0;
    let sunDisc = 1.0 - smoothstep(0.312, 0.328, length(point));
    let moonDisc = 1.0 - smoothstep(moonRadius - 0.008, moonRadius + 0.008, length(point - moonCenter));
    let alpha = sunDisc * moonDisc * opacity;
    if (alpha < 0.001) { discard; }
    return vec4f(0.025, 0.035, 0.055, alpha);
}`);

function celestialMaterial() {
    return new MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        forceSinglePass: true,
        side: DoubleSide,
        toneMapped: false,
    });
}

function readUniform(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

export function createNativeSun(uniforms: {
    uColor: IUniform<Color>;
    uGlowScale: IUniform<number>;
    uOpacity: IUniform<number>;
}) {
    const material = celestialMaterial();
    material.blending = AdditiveBlending;
    material.fragmentNode = new ConvertNode<'vec4'>(
        sun({
            coords: uv(),
            tint: uniform(uniforms.uColor.value),
            glowScale: readUniform(uniforms.uGlowScale),
            opacity: readUniform(uniforms.uOpacity),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms });
}

export function createNativeMoon(uniforms: {
    uBrightLimbAngle: IUniform<number>;
    uColor: IUniform<Color>;
    uOpacity: IUniform<number>;
    uPhase: IUniform<number>;
}) {
    const material = celestialMaterial();
    material.fragmentNode = new ConvertNode<'vec4'>(
        moon({
            coords: uv(),
            tint: uniform(uniforms.uColor.value),
            opacity: readUniform(uniforms.uOpacity),
            phase: readUniform(uniforms.uPhase),
            brightLimbAngle: readUniform(uniforms.uBrightLimbAngle),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms });
}

export function createNativeSolarEclipse(uniforms: {
    uMoonCenter: IUniform<Vector2>;
    uMoonRadius: IUniform<number>;
    uOpacity: IUniform<number>;
}) {
    const material = celestialMaterial();
    material.fragmentNode = new ConvertNode<'vec4'>(
        eclipse({
            coords: uv(),
            moonCenter: uniform(uniforms.uMoonCenter.value),
            moonRadius: readUniform(uniforms.uMoonRadius),
            opacity: readUniform(uniforms.uOpacity),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms });
}

const eclipseBackdrop = viewportTexture();

export function createNativeEclipseOverlay(
    parameters: MaterialParameters,
    uniforms: {
        uOpacity: IUniform<number>;
        uTint: IUniform<Color>;
    },
) {
    const material = new MeshBasicNodeMaterial({ ...parameters, fog: false });
    material.vertexNode = vec4(positionGeometry.xy, 1, 1);
    material.fragmentNode = displayBlend(
        eclipseBackdrop,
        uniform(uniforms.uTint.value),
        readUniform(uniforms.uOpacity),
    );
    return Object.assign(material, { uniforms });
}

// Only visible flights need the background for their additive halo.
const meteorBackdrop = viewportTexture();
const meteor = wgslFn(`
fn grediceMeteor(coords: vec2f, tint: vec3f, brightness: f32, progress: f32, visibility: f32) -> vec4f {
    let across = abs(coords.y - 0.5) * 2.0;
    let taper = mix(0.12, 1.0, smoothstep(0.0, 0.55, coords.x));
    let core = 1.0 - smoothstep(0.05 * taper, 0.24 * taper, across);
    let glow = 1.0 - smoothstep(0.14 * taper, taper, across);
    let tail = smoothstep(0.0, 0.24, coords.x);
    let cap = 1.0 - smoothstep(0.97, 1.0, coords.x);
    let life = smoothstep(0.0, 0.08, progress) * (1.0 - smoothstep(0.72, 1.0, progress));
    let alpha = (core * 0.92 + glow * 0.3) * tail * mix(0.82, 1.0, cap) * life * brightness * visibility;
    if (alpha <= 0.01) { discard; }
    return vec4f(mix(tint, vec3f(1.0), core * 0.55), min(1.0, alpha));
}`);

export function createNativeMeteor(uniforms: {
    uBrightness: IUniform<number>;
    uColor: IUniform<Color>;
    uProgress: IUniform<number>;
    uVisibility: IUniform<number>;
}) {
    const material = celestialMaterial();
    material.blending = AdditiveBlending;
    material.depthTest = PERSEIDS_RENDERING.depthTest;
    material.depthWrite = PERSEIDS_RENDERING.depthWrite;
    const clip = cameraProjectionMatrix.mul(
        modelViewMatrix.mul(vec4(positionGeometry, 1)),
    );
    material.vertexNode = vec4(
        clip.xy,
        clip.w.mul(PERSEIDS_RENDERING.backgroundNdcDepth),
        clip.w,
    );
    const trail = new ConvertNode<'vec4'>(
        meteor({
            coords: uv(),
            tint: uniform(uniforms.uColor.value),
            brightness: readUniform(uniforms.uBrightness),
            progress: readUniform(uniforms.uProgress),
            visibility: readUniform(uniforms.uVisibility),
        }),
        'vec4',
    );
    material.fragmentNode = displayBlend(
        meteorBackdrop,
        trail.rgb,
        trail.a,
        'additive',
    );
    return Object.assign(material, { uniforms });
}

const star = wgslFn(`
fn grediceStar(coords: vec2f, tint: vec3f, opacity: f32) -> vec4f {
    let alpha = 1.0 - smoothstep(0.16, 0.5, length(coords));
    if (alpha <= 0.01) { discard; }
    return vec4f(tint, alpha * opacity);
}`);

export function createNativeStars(uniforms: {
    uOpacity: IUniform<number>;
    uPointSize: IUniform<number>;
    uTime: IUniform<number>;
    uVisibility: IUniform<number>;
}) {
    // WebGPU point primitives are one pixel. Expand a quad in clip space so
    // both cameras keep the same CSS diameter and the far-plane depth.
    const material = celestialMaterial();
    material.blending = AdditiveBlending;
    const center = attribute('starCenter', 'vec3');
    const clip = cameraProjectionMatrix.mul(
        modelViewMatrix.mul(vec4(center, 1)),
    );
    const offset = positionGeometry.xy
        .mul(readUniform(uniforms.uPointSize))
        .mul(2)
        .div(viewportSize)
        .mul(clip.w);
    material.vertexNode = vec4(clip.xy.add(offset), clip.w, clip.w);
    const params = attribute('twinkleParams', 'vec3');
    const twinkle = readUniform(uniforms.uTime)
        .mul(params.x)
        .add(params.y)
        .sin()
        .add(1)
        .mul(0.5)
        .mul(params.z)
        .mul(readUniform(uniforms.uVisibility));
    const tint = attribute('starColor', 'vec3')
        .mul(attribute('twinkleColor', 'vec3').mul(twinkle).add(1))
        .min(1);
    material.fragmentNode = new ConvertNode<'vec4'>(
        star({
            coords: varying(positionGeometry.xy),
            tint: varying(tint),
            opacity: readUniform(uniforms.uOpacity),
        }),
        'vec4',
    );
    return material;
}
