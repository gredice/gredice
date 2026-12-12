import { type Color, DoubleSide, type IUniform, type Vector2 } from 'three';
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
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import { rainAvatarField } from './rainParticles';

const rainCenter = wgslFn(`
fn grediceRainCenter(seed: vec4f, view: mat4x4f, projection: mat4x4f, model: mat4x4f,
    elapsed: f32, fall: vec2f, wind: vec2f, ground: vec3f, opacity: f32, opacityRange: vec2f) -> vec4f {
    let cameraRight = vec3f(view[0][0], 0.0, view[2][0]);
    let cameraBack = vec3f(view[0][2], view[1][2], view[2][2]);
    var right = vec3f(1, 0, 0);
    if (length(cameraRight) > 0.001) { right = normalize(cameraRight); }
    var depth = vec3f(-right.z, 0.0, right.x);
    if (dot(depth, cameraBack) > 0.0) { depth = -depth; }
    let avatar = projection[3][3] < 0.5;
    var viewHalf = vec2f(7, 4);
    if (!avatar) { viewHalf = vec2f(1.0 / projection[0][0], 1.0 / projection[1][1]); }
    let scale = clamp(viewHalf.y / 4.0, 0.35, 2.4);
    let box = select(vec3f(2.0 * viewHalf.x + 1.5 * scale, 10.0 * scale, 10.0 * scale),
        vec3f(${rainAvatarField.width}, ${rainAvatarField.height}, ${rainAvatarField.depth}), avatar);
    let lift = select(1.5, ${rainAvatarField.lift.toFixed(2)}, avatar);
    let ahead = select(0.0, 0.5 * box.z, avatar);
    let speed = 0.85 + 0.05 * floor(seed.w * 6.999);
    let fallShift = fall.x + fall.y * elapsed;
    let windShift = wind.x + wind.y * elapsed;
    let p = (vec3f(fract(seed.x + windShift), fract(seed.y - fallShift * speed), seed.z) - 0.5) * box;
    let y = p.y + lift;
    let origin = model[3].xyz;
    let world = vec3f(origin.x, ground.x, origin.z) + right * p.x + depth * (p.z + ahead) + vec3f(0, y, 0);
    let center = (view * vec4f(world, 1)).xyz;
    let fade = select(
        smoothstep(-box.y * 0.5 + 1.5, -box.y * 0.5 + 2.5, y - 1.5) *
            (1.0 - smoothstep(box.y * 0.5 + 0.5, box.y * 0.5 + 1.5, y)),
        smoothstep(lift - 0.5 * box.y, lift - 0.5 * box.y + ${rainAvatarField.bottomFade.toFixed(2)}, y),
        avatar
    );
    let belowClouds = 1.0 - smoothstep(ground.z, ground.y, world.y - ground.x);
    let dropOpacity = mix(opacityRange.x, opacityRange.y, fract(seed.w * 7.31));
    return vec4f(center, opacity * fade * belowClouds * dropOpacity);
}`);

const rainVertex = wgslFn(`
fn grediceRainVertex(p: vec3f, center: vec3f, view: mat4x4f, projection: mat4x4f,
    sizePx: vec2f, motion: vec2f, viewHeight: f32) -> vec4f {
    let rowRight = vec3f(view[0][0], 0.0, view[2][0]);
    var right = vec3f(1, 0, 0);
    if (length(rowRight) > 0.001) { right = normalize(rowRight); }
    let velocity = vec3f(0.0, -motion.x, 0.0) + right * motion.y;
    let direction = normalize((view * vec4f(velocity, 0)).xy);
    let side = vec2f(-direction.y, direction.x);
    var scale = 0.01;
    if (viewHeight > 0.5) {
        let depth = select(max(0.05, -center.z), 1.0, projection[3][3] > 0.5);
        scale = 2.0 * depth / (projection[1][1] * viewHeight);
    }
    let size = sizePx * scale;
    let offset = side * p.x * size.x - direction * p.y * size.y;
    return projection * vec4f(center + vec3f(offset, 0.0), 1.0);
}`);

const rainColor = wgslFn(`
fn grediceRainColor(coords: vec2f, dropAlpha: f32, size: vec2f, coreWidth: f32, head: vec3f, tail: vec3f) -> vec4f {
    let behind = coords.y * size.y;
    let across = abs(coords.x - 0.5) * size.x;
    let radius = 0.5 * coreWidth;
    let halfWidth = radius * mix(1.0, 0.3, smoothstep(radius, size.y, behind));
    let edgeDistance = select(across - halfWidth, length(vec2f(across, radius - behind)) - radius, behind < radius);
    let coverage = clamp(0.5 - edgeDistance, 0.0, 1.0);
    let fade = 1.0 - smoothstep(0.3 * size.y, size.y, behind);
    let lead = 1.0 - smoothstep(0.0, 2.4 * radius, behind);
    let alpha = coverage * fade * dropAlpha;
    if (alpha < 0.004) { discard; }
    return vec4f(mix(tail, head, 0.6 * lead), alpha);
}`);

export function createNativeRainDrops(
    u: Record<
        | 'uMotionEpoch'
        | 'uFallOffset'
        | 'uFallVelocity'
        | 'uWindOffset'
        | 'uWindVelocity'
        | 'uFallSpeed'
        | 'uSlant'
        | 'uOpacity'
        | 'uGroundY'
        | 'uCloudBase'
        | 'uCloudFade'
        | 'uCoreWidthPx',
        IUniform<number>
    > & {
        uOpacityRange: IUniform<Vector2>;
        uSizePx: IUniform<Vector2>;
        uHead: IUniform<Color>;
        uTail: IUniform<Color>;
    },
    time: IUniform<number>,
    viewHeight: IUniform<number>,
) {
    const live = (value: IUniform<number>) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    const material = new MeshBasicNodeMaterial({
        depthTest: true,
        depthWrite: false,
        forceSinglePass: true,
        fog: false,
        name: 'Weather:RainDropsNodeMaterial',
        side: DoubleSide,
        toneMapped: false,
        transparent: true,
    });
    const cameraCenter = new ConvertNode<'vec4'>(
        rainCenter({
            seed: attribute('aSeed', 'vec4'),
            view: cameraViewMatrix,
            projection: cameraProjectionMatrix,
            model: modelWorldMatrix,
            elapsed: live(time).sub(live(u.uMotionEpoch)).max(0),
            fall: vec2(live(u.uFallOffset), live(u.uFallVelocity)),
            wind: vec2(live(u.uWindOffset), live(u.uWindVelocity)),
            ground: vec3(
                live(u.uGroundY),
                live(u.uCloudBase),
                live(u.uCloudFade),
            ),
            opacity: live(u.uOpacity),
            opacityRange: uniform(u.uOpacityRange.value),
        }),
        'vec4',
    ).toVar();
    material.vertexNode = new ConvertNode<'vec4'>(
        rainVertex({
            p: positionGeometry,
            center: cameraCenter.xyz,
            view: cameraViewMatrix,
            projection: cameraProjectionMatrix,
            sizePx: uniform(u.uSizePx.value),
            motion: vec2(live(u.uFallSpeed), live(u.uSlant)),
            viewHeight: live(viewHeight),
        }),
        'vec4',
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        rainColor({
            coords: uv(),
            dropAlpha: varying(cameraCenter.w),
            size: uniform(u.uSizePx.value),
            coreWidth: live(u.uCoreWidthPx),
            head: uniform(u.uHead.value),
            tail: uniform(u.uTail.value),
        }),
        'vec4',
    );
    return material;
}
