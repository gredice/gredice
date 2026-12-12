import type { Color, IUniform, Vector4 } from 'three';
import {
    attribute,
    cameraProjectionMatrix,
    cameraViewMatrix,
    positionGeometry,
    uniform,
    uniformArray,
    uv,
    varying,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';

const hash = wgsl(
    `fn grediceSparkleHash(n: f32) -> f32 { return fract(sin(n) * 43758.5453123); }`,
);
const pickSpot = wgslFn(
    `
fn grediceSparkleSpot(seed: vec2f, cycle: f32, count: f32) -> i32 {
    let roll = grediceSparkleHash(floor(cycle) * 17.1 + seed.y * 31.7);
    return i32(clamp(floor(roll * count), 0.0, max(0.0, count - 1.0)));
}`,
    [hash],
);
const sparklePosition = wgslFn(
    `
fn grediceSparklePosition(p: vec3f, seed: vec2f, cycle: f32, life: f32, spot: vec4f,
    view: mat4x4f, projection: mat4x4f, lift: f32, size: f32) -> vec4f {
    let n = floor(cycle);
    let jitter = vec2f(grediceSparkleHash(n * 5.3 + seed.y * 91.1),
        grediceSparkleHash(n * 11.7 + seed.y * 13.3)) - 0.5;
    let world = spot.xyz + vec3f(jitter.x * 0.8, lift, jitter.y * 0.8);
    let center = view * vec4f(world, 1);
    return projection * (center + vec4f(p.xy * size * (0.4 + 0.6 * life), 0.35, 0));
}`,
    [hash],
);
const sparkleColor = wgslFn(`
fn grediceSparkleColor(coords: vec2f, life: f32, color: vec3f) -> vec4f {
    let p = abs(coords - 0.5) * 2.0;
    let x = (1.0 - smoothstep(0.0, 0.24, p.x)) * (1.0 - smoothstep(0.1, 1.0, p.y));
    let y = (1.0 - smoothstep(0.0, 0.24, p.y)) * (1.0 - smoothstep(0.1, 1.0, p.x));
    let core = 1.0 - smoothstep(0.0, 0.45, length(p));
    let alpha = max(max(x, y), core) * life;
    if (alpha < 0.004) { discard; }
    return vec4f(color, alpha);
}`);

type SnowSparkleUniforms = Record<
    'uTime' | 'uCycle' | 'uAmount' | 'uSize' | 'uLift' | 'uSpotCount',
    IUniform<number>
> & {
    uSpots: IUniform<Vector4[]>;
    uColor: IUniform<Color>;
};

export function createNativeSnowSparkles(u: SnowSparkleUniforms) {
    const live = (value: IUniform<number>) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    const material = new MeshBasicNodeMaterial({
        depthTest: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        transparent: true,
        name: 'Weather:SnowSparkleNodeMaterial',
    });
    const seed = attribute('aSeed', 'vec2');
    const cycle = live(u.uTime).div(live(u.uCycle)).add(seed.x.mul(5));
    const phase = cycle.fract();
    const life = phase
        .smoothstep(0, 0.12)
        .mul(phase.smoothstep(0.16, 0.32).oneMinus());
    const count = live(u.uSpotCount);
    const index = new ConvertNode<'int'>(
        pickSpot({ seed, cycle, count }),
        'int',
    );
    const spots = uniformArray(u.uSpots.value, 'vec4');
    material.vertexNode = new ConvertNode<'vec4'>(
        sparklePosition({
            p: positionGeometry,
            seed,
            cycle,
            life,
            spot: spots.element(index),
            view: cameraViewMatrix,
            projection: cameraProjectionMatrix,
            lift: live(u.uLift),
            size: live(u.uSize),
        }),
        'vec4',
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        sparkleColor({
            coords: uv(),
            life: varying(
                life
                    .mul(live(u.uAmount))
                    .mul(count.greaterThanEqual(0.5).select(1, 0)),
            ),
            color: uniform(u.uColor.value),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms: u });
}
