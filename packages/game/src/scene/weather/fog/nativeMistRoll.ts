import {
    DataTexture,
    DoubleSide,
    FloatType,
    type IUniform,
    RGBAFormat,
} from 'three';
import {
    attribute,
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    modelWorldMatrix,
    positionGeometry,
    texture,
    uniform,
    varying,
    wgsl,
    wgslFn,
} from 'three/tsl';
import {
    ConvertNode,
    MeshBasicNodeMaterial,
    ReferenceAttributeNode,
} from 'three/webgpu';
import { mistRollLobeSlots } from './mistRollGeometry';
import {
    glslFloat,
    type MistRollUniforms,
    mistRollMaterialRules,
} from './mistRollMaterial';

const mistVertex = wgslFn(`
fn grediceMistVertex(p: vec3f, roll: vec4f, model: mat4x4f, camera: vec3f,
    view: mat4x4f, projection: mat4x4f, time: f32, motion: f32) -> vec4f {
    let center = model[3].xyz;
    let along = model[0].xyz;
    let height = length(model[1].xyz);
    let toward = select(camera - center, vec3f(view[0][2], view[1][2], view[2][2]), projection[3][3] > 0.5);
    let side = cross(normalize(toward), normalize(along));
    let sideLength = length(side);
    var up = select(vec3f(0, 1, 0), side / max(sideLength, 1e-4), sideLength > 1e-4);
    if (up.y < 0.0) { up = -up; }
    var world = center + along * p.x + up * height * p.y;
    world += normalize(along) * roll.y * sin(time * ${mistRollMaterialRules.slideSpeed} + roll.w) * motion;
    world.y += roll.z * sin(time * ${mistRollMaterialRules.bobSpeed} + roll.w) * motion;
    return projection * view * vec4f(world, 1);
}`);
const mistNoise = wgsl(`
fn grediceMistHash(p: vec2f) -> f32 {
    var p3 = fract(p.xyx * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
fn grediceMistNoise(p: vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    return mix(mix(grediceMistHash(i), grediceMistHash(i + vec2f(1, 0)), u.x),
        mix(grediceMistHash(i + vec2f(0, 1)), grediceMistHash(i + vec2f(1, 1)), u.x), u.y);
}`);
const mistRules = mistRollMaterialRules;
const mistColor = wgslFn(
    `
fn grediceMistColor(data: texture_2d<f32>, p: vec2f, formIndex: f32, phase: f32,
    opacity: f32, time: f32, lit: vec3f, shade: vec3f) -> vec4f {
    let form = clamp(i32(floor(formIndex + 0.5)), 0, i32(textureDimensions(data).y) - 1);
    let light = normalize(vec3f(${mistRules.lightDirection.join(', ')}));
    var density = 0.0;
    var lambert = 0.0;
    var weight = 1e-6;
    for (var k = 0; k < ${mistRollLobeSlots}; k++) {
        let properties = textureLoad(data, vec2i(k + ${mistRollLobeSlots}, form), 0);
        if (properties.x <= 0.0) { continue; }
        let lobe = textureLoad(data, vec2i(k, form), 0);
        let d = (p - lobe.xy) / lobe.zw;
        let q = clamp(1.0 - dot(d, d), 0.0, 1.0);
        let f = properties.x * q * q;
        density += f;
        let w = f * f * f + 1e-6;
        let n = normalize(vec3f(d, sqrt(max(0.0, 1.0 - dot(d, d))) + 0.2));
        lambert += w * dot(n, light);
        weight += w;
    }
    if (density <= 0.0) { discard; }
    let noiseAt = p * ${mistRules.noiseScale} + vec2f(phase + time * ${mistRules.noiseDrift}, phase * 0.37);
    let n = (0.5 * grediceMistNoise(noiseAt) + 0.25 * grediceMistNoise(noiseAt * 2.07 + vec2f(17.3, 9.1))) / 0.75;
    let fray = smoothstep(0.0, ${mistRules.frayIn}, density) * (1.0 - smoothstep(${mistRules.frayOut[0]}, ${glslFloat(mistRules.frayOut[1])}, density));
    let erosion = density + (n - 0.5) * ${mistRules.erosion} * fray;
    let coverage = smoothstep(${mistRules.coverage[0]}, ${mistRules.coverage[1]}, erosion);
    let body = mix(${mistRules.edgeBody}, 1.0, smoothstep(${mistRules.bodyFrom}, ${mistRules.coreDensity}, density));
    let alpha = opacity * coverage * body;
    if (alpha < 0.002) { discard; }
    let halfHeight = textureLoad(data, vec2i(${mistRollLobeSlots * 2}, form), 0).x;
    let t = clamp(0.5 + 0.5 * p.y / max(halfHeight, 1e-4), 0.0, 1.0);
    let low = 1.0 - smoothstep(0.0, ${mistRules.shadeRamp}, t);
    let mixValue = ${mistRules.shadeBase} + ${mistRules.shadeLow} * low - ${mistRules.shadeLobe} * (lambert / weight - 0.5);
    return vec4f(mix(lit, shade, clamp(mixValue, 0.0, 1.0)), alpha);
}`,
    [mistNoise],
);

export function createNativeMistRoll(u: MistRollUniforms) {
    const width = mistRollLobeSlots * 2 + 1;
    const count = Math.max(1, u.uFormHalfHeight.value.length);
    const data = new Float32Array(width * count * 4);
    for (let form = 0; form < count; form++) {
        const row = form * width * 4;
        for (let lobe = 0; lobe < mistRollLobeSlots; lobe++) {
            const index = form * mistRollLobeSlots + lobe;
            u.uLobe.value[index]?.toArray(data, row + lobe * 4);
            data[row + (mistRollLobeSlots + lobe) * 4] =
                u.uLobeWeight.value[index] ?? 0;
        }
        data[row + mistRollLobeSlots * 8] = u.uFormHalfHeight.value[form] ?? 0;
    }
    const forms = new DataTexture(data, width, count, RGBAFormat, FloatType);
    forms.name = 'GardenMistRollForms';
    forms.needsUpdate = true;
    const material = new MeshBasicNodeMaterial({
        name: 'Weather:MistRollNodeMaterial',
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: DoubleSide,
        forceSinglePass: true,
        fog: false,
        toneMapped: false,
    });
    material.addEventListener('dispose', () => forms.dispose());
    const live = (value: IUniform<number>) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    const roll = attribute('aRoll', 'vec4');
    const time = live(u.uTime);
    const motion = live(u.uMotion);
    const instance = new ConvertNode<'mat4'>(
        new ReferenceAttributeNode('instanceMatrix', 'mat4'),
        'mat4',
    );
    material.vertexNode = new ConvertNode<'vec4'>(
        mistVertex({
            p: positionGeometry,
            roll,
            model: modelWorldMatrix.mul(instance),
            camera: cameraPosition,
            view: cameraViewMatrix,
            projection: cameraProjectionMatrix,
            time,
            motion,
        }),
        'vec4',
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        mistColor({
            data: texture(forms),
            p: varying(positionGeometry.xy),
            formIndex: varying(attribute('aForm', 'float')),
            phase: varying(roll.w),
            opacity: live(u.uOpacity).mul(varying(roll.x)),
            time: time.mul(motion),
            lit: uniform(u.uLit.value),
            shade: uniform(u.uShade.value),
        }),
        'vec4',
    );
    return material;
}
