import type { Color, IUniform, Vector2, Vector3 } from 'three';
import {
    attribute,
    cameraProjectionMatrix,
    cameraViewMatrix,
    modelWorldMatrix,
    positionGeometry,
    uniform,
    uv,
    varying,
    vec2,
    vec3,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import type { SnowFieldUniforms } from './useSnowField';

const snowCenter = wgslFn(`
fn grediceSnowCenter(seed: vec4f, view: mat4x4f, model: mat4x4f, t: f32,
    drift: vec2f, box: vec3f, field: vec4f, fadeFloor: vec2f, fade: vec2f,
    fallSpeed: f32, fallShift: f32, fallFactor: vec2f, sway: vec2f, right: vec3f, depth: vec3f) -> vec4f {
    let scale = field.x;
    var p = seed.xyz * box;
    let fall = fallSpeed * (fallFactor.x + fallFactor.y * seed.w);
    p.y -= fall * scale * t + fall * fallShift;
    p.x += dot(drift * scale, right.xz);
    p.z += dot(drift * scale, depth.xz);
    let swayOffset = sway.x * scale * sin(t * (sway.y + seed.w) + seed.z * 6.2831853);
    p.x += swayOffset * (1.0 - field.z);
    p = p - box * floor(p / box) - box * 0.5;
    let halfHeight = box.y * 0.5;
    var alpha = smoothstep(-halfHeight + fadeFloor.x * scale, -halfHeight + fadeFloor.y * scale, p.y) *
        (1.0 - smoothstep(halfHeight - fade.x * scale, halfHeight, p.y));
    if (fade.y > 0.0) {
        let inset = box.xz * 0.5 - abs(p.xz);
        let side = smoothstep(vec2f(0), vec2f(fade.y * scale), inset);
        alpha *= side.x * side.y;
    }
    let world = model[3].xyz + right * p.x + depth * p.z + vec3f(0.0, p.y + field.y * scale, 0.0);
    var center = (view * vec4f(world, 1.0)).xyz;
    center.x += swayOffset * field.z;
    alpha *= mix(1.0, smoothstep(0.8, 2.2, -center.z), field.w);
    return vec4f(center, alpha);
}`);

const snowDiscColor = wgslFn(`
fn grediceSnowDisc(coords: vec2f, fade: f32, core: vec3f, edge: vec3f) -> vec4f {
    let r = length(coords - 0.5) * 2.0;
    let alpha = (1.0 - smoothstep(0.8, 1.0, r)) * fade * 0.96;
    if (alpha < 0.004) { discard; }
    let color = mix(core, edge, smoothstep(0.35, 0.95, r));
    let glint = 1.0 - smoothstep(0.0, 0.3, length(coords - vec2f(0.4, 0.62)) * 2.0);
    return vec4f(mix(color, vec3f(1), glint * 0.6), alpha);
}`);

const snowIconShape = wgsl(`
fn grediceSnowSegment(p: vec2f, a: vec2f, b: vec2f) -> f32 {
    let pa = p - a;
    let ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
fn grediceSnowflakeDistance(p: vec2f) -> f32 {
    let r = length(p);
    let angle = atan2(p.y, p.x);
    let sector = 1.0471976;
    let a = angle - sector * floor((angle + sector * 0.5) / sector);
    let q = vec2f(cos(a), abs(sin(a))) * r;
    let arm = grediceSnowSegment(q, vec2f(0), vec2f(0.72, 0)) - 0.15;
    let branch = vec2f(0.42, 0.0);
    let twig = grediceSnowSegment(q, branch, branch + 0.24 * vec2f(0.72, 0.69)) - 0.12;
    return min(min(arm, twig), r - 0.3);
}`);

const snowIconColor = wgslFn(
    `
fn grediceSnowIcon(coords: vec2f, fade: f32, angle: f32, face: vec3f, rim: vec3f, glint: vec3f) -> vec4f {
    let p = (coords - 0.5) * 2.0;
    let c = cos(angle);
    let s = sin(angle);
    let d = grediceSnowflakeDistance(vec2f(c * p.x - s * p.y, s * p.x + c * p.y));
    let aa = fwidth(d) * 1.2;
    let alpha = (1.0 - smoothstep(-aa, aa, d)) * fade;
    if (alpha < 0.004) { discard; }
    let front = 1.0 - smoothstep(-0.085, -0.035, d);
    let light = 1.0 - smoothstep(0.0, 0.75, length(p - vec2f(-0.3, 0.32)));
    return vec4f(mix(mix(rim, face, front), glint, 0.6 * front * light), alpha);
}`,
    [snowIconShape],
);

function live(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

function snowMotion(u: SnowFieldUniforms) {
    return live(u.uMotionBase).add(
        live(u.uTime).sub(live(u.uMotionEpoch)).max(0).mul(live(u.uMotionRate)),
    );
}

function snowGeometry(
    u: SnowFieldUniforms,
    fall: Vector2,
    sway: number,
    swayRate: number,
) {
    const seed = attribute('aSeed', 'vec4');
    const time = snowMotion(u);
    const center = new ConvertNode<'vec4'>(
        snowCenter({
            seed,
            view: cameraViewMatrix,
            model: modelWorldMatrix,
            t: time,
            drift: uniform(u.uDriftBase.value).add(
                uniform(u.uDriftVelocity.value).mul(
                    time.sub(live(u.uMotionBase)),
                ),
            ),
            box: uniform(u.uFieldBox.value),
            field: vec4(
                live(u.uFieldScale),
                live(u.uFieldLift),
                live(u.uViewSway),
                live(u.uPerspective),
            ),
            fadeFloor: uniform(u.uFadeFloor.value),
            fade: vec2(live(u.uFadeCeiling), live(u.uFadeEdge)),
            fallSpeed: live(u.uFallSpeed),
            fallShift: live(u.uFallShift),
            fallFactor: uniform(fall),
            sway: vec2(sway, swayRate),
            right: uniform(u.uAxisRight.value),
            depth: uniform(u.uAxisDepth.value),
        }),
        'vec4',
    ).toVar();
    return { center, seed, time };
}

function createSnowFlakeMaterial(name: string) {
    return new MeshBasicNodeMaterial({
        depthTest: true,
        depthWrite: false,
        fog: false,
        name,
        toneMapped: false,
        transparent: true,
    });
}

export function createNativeSnowDiscs(
    u: SnowFieldUniforms & {
        uSizesPx: IUniform<Vector3>;
        uDiscFall: IUniform<Vector2>;
        uDiscSway: IUniform<number>;
        uCore: IUniform<Color>;
        uEdge: IUniform<Color>;
    },
) {
    const material = createSnowFlakeMaterial('Weather:SnowDiscNodeMaterial');
    const { center, seed } = snowGeometry(
        u,
        u.uDiscFall.value,
        u.uDiscSway.value,
        1.4,
    );
    const sizes = uniform(u.uSizesPx.value);
    const size = seed.w
        .lessThan(0.5)
        .select(sizes.x, seed.w.lessThan(0.85).select(sizes.y, sizes.z));
    material.vertexNode = cameraProjectionMatrix.mul(
        vec4(
            center.xyz.add(
                vec3(
                    positionGeometry.xy.mul(size.mul(live(u.uUnitsPerPixel))),
                    0,
                ),
            ),
            1,
        ),
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        snowDiscColor({
            coords: uv(),
            fade: varying(center.w),
            core: uniform(u.uCore.value),
            edge: uniform(u.uEdge.value),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms: u });
}

export function createNativeSnowIcons(
    u: SnowFieldUniforms & {
        uIconSizePx: IUniform<Vector2>;
        uIconFall: IUniform<Vector2>;
        uIconSway: IUniform<number>;
        uSpin: IUniform<number>;
        uFace: IUniform<Color>;
        uRim: IUniform<Color>;
        uGlint: IUniform<Color>;
    },
) {
    const material = createSnowFlakeMaterial(
        'Weather:SnowIconFlakeNodeMaterial',
    );
    const { center, seed, time } = snowGeometry(
        u,
        u.uIconFall.value,
        u.uIconSway.value,
        1.1,
    );
    const sizes = uniform(u.uIconSizePx.value);
    const size = sizes.x
        .add(sizes.y.sub(sizes.x).mul(seed.w))
        .mul(live(u.uUnitsPerPixel));
    const angle = seed.z
        .mul(Math.PI * 2)
        .add(
            live(u.uSpin).mul(time).mul(seed.x.greaterThan(0.5).select(1, -1)),
        );
    material.vertexNode = cameraProjectionMatrix.mul(
        vec4(center.xyz.add(vec3(positionGeometry.xy.mul(size), 0)), 1),
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        snowIconColor({
            coords: uv(),
            fade: varying(center.w),
            angle: varying(angle),
            face: uniform(u.uFace.value),
            rim: uniform(u.uRim.value),
            glint: uniform(u.uGlint.value),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms: u });
}
