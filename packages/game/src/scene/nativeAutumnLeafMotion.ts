import type { IUniform, Vector2 } from 'three';
import {
    attribute,
    cameraViewMatrix,
    faceDirection,
    mix,
    normalGeometry,
    positionGeometry,
    transformNormalToView,
    uniform,
    varying,
    vec4,
    wgslFn,
} from 'three/tsl';
import { ConvertNode } from 'three/webgpu';
import { autumnLeafNormalBend } from './autumnLeafMaterial';
import { createNativeAutumnLeafMaterial } from './nativeAutumnLeafMaterial';

const pose = wgslFn(`
fn grediceAutumnLeafPose(spawn: vec4f, motion: vec4f, phase: f32, time: f32,
    wind: vec2f, windClass: f32, gust: f32) -> mat4x4f {
    var center = spawn.xyz + vec3f(motion.x, 0, motion.y);
    var angles: vec3f;
    var scale: f32;
    if (spawn.w == 0) {
        let age = gust;
        let drift = wind * age * (0.32 + windClass * 0.16);
        center += vec3f(drift.x + sin(age * 12.0 + phase * 6.0) * 0.025,
            sin(age * 3.141592653589793) * (0.06 + phase * 0.09), drift.y);
        angles = (motion.z + age * 8.0) * vec3f(0.3, 1, 0.4);
        scale = max(0.0, min(0.85, min(age, 1.0 - age) * 8.0));
    } else {
        let age = fract(max(0.0, time) / motion.w + phase);
        let drift = wind * age * min(3.0, windClass) * 0.65;
        center += vec3f(drift.x + sin(age * 17.0 + motion.z) * 0.12,
            spawn.w * (1.0 - age), drift.y + cos(age * 11.0 + motion.z) * 0.09);
        angles = (motion.z + age * 8.0) * vec3f(1, 0.7, 0.3);
        scale = min(1.0, min(age * 12.0, (1.0 - age) * 10.0));
        if (spawn.w == 0.5) { scale *= 0.65; }
    }
    let c = cos(angles);
    let s = sin(angles);
    return mat4x4f(
        vec4f(c.y * c.z, c.x * s.z + s.x * s.y * c.z, s.x * s.z - c.x * s.y * c.z, 0),
        vec4f(-c.y * s.z, c.x * c.z - s.x * s.y * s.z, s.x * c.z + c.x * s.y * s.z, 0),
        vec4f(s.y, -s.x * c.y, c.x * c.y, 0),
        vec4f(center, scale)
    );
}`);

const leafPosition = wgslFn(`
fn grediceAutumnLeafPosition(transform: mat4x4f, point: vec3f) -> vec3f {
    return transform[3].xyz + (transform * vec4f(point, 0)).xyz * transform[3].w;
}`);

export function createNativeAutumnLeafMotionMaterial(
    time: IUniform<number>,
    wind: IUniform<Vector2>,
    windClass: IUniform<number>,
    gustProgress: IUniform<number>,
) {
    const live = (value: IUniform<number>) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    const transform = new ConvertNode<'mat4'>(
        pose({
            spawn: attribute('leafSpawn', 'vec4'),
            motion: attribute('leafMotion', 'vec4'),
            phase: attribute('leafPhase', 'float'),
            time: live(time),
            wind: uniform(wind.value),
            windClass: live(windClass),
            gust: live(gustProgress),
        }),
        'mat4',
    );
    const material = createNativeAutumnLeafMaterial({ vertexColors: true });
    material.name = 'AutumnLeafMotionNodeMaterial';
    material.positionNode = leafPosition({
        transform,
        point: positionGeometry,
    });
    const normal = transform.mul(vec4(normalGeometry, 0)).xyz;
    const viewed = varying(transformNormalToView(normal))
        .normalize()
        .mul(faceDirection);
    const up = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    material.normalNode = mix(viewed, up, autumnLeafNormalBend).normalize();
    return material;
}
