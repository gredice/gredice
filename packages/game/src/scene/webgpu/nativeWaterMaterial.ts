import { DoubleSide, type IUniform } from 'three';
import {
    attribute,
    normalGeometry,
    positionGeometry,
    positionWorld,
    uniform,
    varying,
    vec3,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshStandardNodeMaterial } from 'three/webgpu';
import {
    createWaterSurfaceUniforms,
    opaqueWaterDepth,
    type WaterBlockMaterialSettings,
} from '../../entities/waterBlockMaterial';
import {
    waterfallSpillAbove,
    waterfallSpillBelow,
} from '../../entities/waterfall/waterfallExtrasGeometry';
import {
    waterfallIslandBaseY,
    waterfallVoidFloorY,
} from '../../entities/waterfall/waterfallPlacements';
import {
    litWaterSurfaceRoughness,
    waterGlintStrength,
    waterNightLight,
} from '../waterColorState';
import { setGardenNightLight } from './opaquePreviewLighting';

const waterNoise = wgsl(`
fn grediceWaterHash(p: vec2f) -> f32 {
    return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453);
}
fn grediceWaterNoise(p: vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    let a = grediceWaterHash(i);
    let b = grediceWaterHash(i + vec2f(1, 0));
    let c = grediceWaterHash(i + vec2f(0, 1));
    let d = grediceWaterHash(i + vec2f(1, 1));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
fn grediceWaterBankDistance(local: vec2f, edges: vec4f, corners: vec4f) -> f32 {
    let distanceToEdge = vec4f(local.x + 0.5, 0.5 - local.x, local.y + 0.5, 0.5 - local.y);
    let edge = mix(vec4f(8), distanceToEdge, step(vec4f(0.5), edges));
    let distanceToCorner = vec4f(
        length(local - vec2f(-0.5, -0.5)), length(local - vec2f(0.5, -0.5)),
        length(local - vec2f(-0.5, 0.5)), length(local - vec2f(0.5, 0.5))
    );
    let corner = mix(vec4f(8), distanceToCorner, step(vec4f(0.5), corners));
    let distances = min(edge, corner);
    return min(min(distances.x, distances.y), min(distances.z, distances.w));
}`);

const waterfall = wgsl(`
fn grediceFallHash(p: vec2f) -> f32 {
    var p3 = fract(p.xyx * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
fn grediceFallNoise(p: vec2f) -> f32 {
    let cell = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    let i = cell - 64.0 * floor(cell / 64.0);
    let j = (cell + 1.0) - 64.0 * floor((cell + 1.0) / 64.0);
    let a = grediceFallHash(i);
    let b = grediceFallHash(vec2f(j.x, i.y));
    let c = grediceFallHash(vec2f(i.x, j.y));
    let d = grediceFallHash(j);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
fn grediceFallCells(t: f32, rate: f32) -> f32 {
    let n = t * rate;
    return n - 64.0 * floor(n / 64.0);
}
fn grediceFallAcross(world: vec3f) -> f32 { return world.x - world.z; }
fn grediceFallBody(world: vec3f, surface: f32, side: vec3f, shallow: vec3f, foam: vec3f, t: f32, simple: bool) -> vec3f {
    let across = grediceFallAcross(world);
    let below = surface - world.y;
    let dash = grediceFallNoise(vec2f(across * 8.5, below * 1.5 - grediceFallCells(t, 0.825)));
    var streak = dash;
    if (!simple) {
        let lane = grediceFallNoise(vec2f(across * 4.2 + 3.7, below * 0.5 - grediceFallCells(t, 0.275)));
        streak = dash * 0.75 + lane * 0.25;
    }
    let body = mix(side, shallow, 0.22);
    return mix(body, mix(body, foam, 0.6), smoothstep(0.56, 0.64, streak));
}
fn grediceFallWobble(world: vec3f, t: f32, simple: bool) -> f32 {
    let across = grediceFallAcross(world) * 6.0;
    if (simple) { return grediceFallNoise(vec2f(across, 0.5)) - 0.5; }
    return grediceFallNoise(vec2f(across + grediceFallCells(t, 0.7), grediceFallCells(t, 0.9))) - 0.5;
}
fn grediceFallSplash(world: vec3f, floorY: f32, t: f32, simple: bool) -> f32 {
    return 1.0 - smoothstep(0.03, 0.05, world.y - floorY + grediceFallWobble(world, t, simple) * 0.03);
}
fn grediceFallExtras(world: vec3f, surface: f32, shape: vec4f, side: vec3f, shallow: vec3f, foam: vec3f, snow: f32, t: f32, simple: bool) -> vec4f {
    if (shape.x > 2.5) {
        let sheet = grediceFallBody(world, surface, side, shallow, foam, t, simple);
        let splash = grediceFallSplash(world, shape.y, t, simple);
        return vec4f(mix(sheet, foam, splash * 0.7), 1.0);
    }
    if (shape.x < 0.5) {
        let fade = clamp((shape.y - world.y) / max(shape.y - shape.z, 0.01), 0.0, 1.0);
        let sheet = grediceFallBody(world, surface, side, shallow, foam, t, simple);
        var mist = 0.0;
        if (!simple) {
            let noise = grediceFallNoise(vec2f(grediceFallAcross(world) * 3.6, world.y * 3.6 + grediceFallCells(t, 1.1)));
            mist = smoothstep(0.2, 0.45, fade) * (1.0 - smoothstep(0.75, 1.0, fade)) * smoothstep(0.5, 0.58, noise);
        }
        return vec4f(mix(mix(sheet, foam, fade * 0.4), foam, mist * 0.8), max(1.0 - smoothstep(0.05, 0.6, fade), mist * 0.7));
    }
    let fromWall = length(shape.yz);
    let scallop = grediceFallNoise(vec2f(grediceFallAcross(world) * 9.0, grediceFallCells(t, 0.4)));
    let edge = 0.08 + scallop * 0.05;
    let landingFoam = 1.0 - smoothstep(edge - 0.01, edge + 0.01, fromWall);
    var ring = 0.0;
    if (!simple) {
        let phase = fract(t * 0.45);
        let at = 0.09 + phase * 0.1;
        ring = (1.0 - smoothstep(0.008, 0.02, abs(fromWall - at))) * (1.0 - phase);
    }
    let snowHide = 1.0 - smoothstep(0.1, 0.45, snow) * (1.0 - step(1.5, shape.x));
    return vec4f(foam, max(landingFoam * 0.95, ring * 0.5) * smoothstep(0.0, 1.0, shape.w) * snowHide);
}`);

const waterColor = wgslFn(
    `
fn grediceWaterColor(
    local: vec3f, normal: vec3f, world: vec3f, depths: vec3f, edges: vec4f, corners: vec4f,
    shallow: vec3f, deep: vec3f, side: vec3f, foam: vec3f, algae: vec3f,
    algaeStrength: f32, discardInner: f32, t: f32, fall: f32, fallFloor: f32,
    fallShape: vec4f, simpleFall: f32, snow: f32
) -> vec4f {
    if (discardInner > 0.5 && (
        (normal.x < -0.7 && edges.x < 0.5) || (normal.x > 0.7 && edges.y < 0.5) ||
        (normal.z < -0.7 && edges.z < 0.5) || (normal.z > 0.7 && edges.w < 0.5)
    )) { discard; }
    let depth = max(depths.x, 0.0);
    let surface = depths.y;
    let shore = depths.z;
    let topness = smoothstep(0.5, 0.95, normal.y);
    let uv = world.xz;
    let distanceToBank = grediceWaterBankDistance(local.xz, edges, corners);
    let deepness = clamp(smoothstep(1.0, 4.0, shore) * 0.4 + smoothstep(1.4, 3.2, depth) * 0.3, 0.0, 0.6);
    let surfaceColor = mix(shallow, deep, deepness);
    let flowA = vec2f(t * 0.05, -t * 0.035);
    let flowB = vec2f(-t * 0.032, t * 0.045);
    let uvA = mat2x2f(vec2f(0.8, -0.6), vec2f(0.6, 0.8)) * uv;
    let uvB = mat2x2f(vec2f(0.28, 0.96), vec2f(-0.96, 0.28)) * uv;
    let patchA = grediceWaterNoise(uvA * 0.85 + flowA);
    let patchB = grediceWaterNoise(uvB * 1.3 + flowB + vec2f(4.1, -2.7));
    let drift = (patchA - 0.5) * 0.1 + (patchB - 0.5) * 0.08;
    let glintNoise = grediceWaterNoise(uvB * 1.6 + flowB * 1.6 + vec2f(-3.3, 1.9)) * 0.65 +
        grediceWaterNoise(uvA * 2.9 - flowA * 1.2 + vec2f(2.6, 5.3)) * 0.35;
    let glint = smoothstep(0.6, 0.84, glintNoise);
    let wobble = grediceWaterNoise(uvA * 3.1 + vec2f(t * 0.12, -t * 0.09)) - 0.5;
    let bankBand = 1.0 - smoothstep(0.05, 0.34, distanceToBank + wobble * 0.05);
    let bankLine = 1.0 - smoothstep(0.08, 0.115, distanceToBank + wobble * 0.025);
    var top = surfaceColor * (1.0 + drift * (1.0 - bankBand));
    top = mix(top, foam, glint * ${waterGlintStrength.toFixed(3)} * (1.0 - bankBand));
    top = mix(top, mix(shallow, foam, 0.4), bankBand * bankBand * 0.85);
    top = mix(top, foam, bankLine * 0.8);
    let below = max(surface - world.y, 0.0);
    var wall = mix(side, mix(side, deep, 0.6), smoothstep(0.0, 1.6, below));
    let simple = simpleFall > 0.5;
    if (fall == 3.0) {
        return grediceFallExtras(world, surface, fallShape, wall, shallow, foam, snow, t, simple);
    }
    if (fall == 1.0 && surface - fallFloor > 0.03) {
        let wobble = grediceFallWobble(world, t, simple);
        let fallsHere = step(${(waterfallVoidFloorY + 1).toFixed(1)}, fallFloor);
        let body = grediceFallBody(world, surface, wall, shallow, foam, t, simple);
        let crest = 1.0 - smoothstep(0.084, 0.1, below + wobble * 0.03);
        let splash = fallsHere * grediceFallSplash(world, fallFloor, t, simple);
        wall = mix(body, foam, max(crest * 0.55, splash * 0.7));
    }
    var albedo = mix(wall, top, topness);
    if (fall == 2.0) {
        let lip = 1.0 - smoothstep(0.88, 0.99, normal.y);
        albedo = mix(albedo, mix(mix(side, shallow, 0.5), foam, 0.45), lip);
    }
    if (algaeStrength > 0.0) {
        let drift = vec2f(t * 0.008, -t * 0.006);
        let broad = grediceWaterNoise(uv * 1.45 + drift + vec2f(5.2, -3.7));
        let detail = grediceWaterNoise(uv * 3.2 - drift * 1.4 + vec2f(-1.8, 6.1));
        let raft = smoothstep(0.56, 0.66, broad * 0.7 + detail * 0.3);
        albedo = mix(albedo, algae, clamp(raft * algaeStrength * topness * (1.0 - bankLine) * 0.92, 0.0, 0.92));
    }
    let topAlpha = mix(0.6, 1.0, smoothstep(0.08, ${opaqueWaterDepth}, depth));
    return vec4f(albedo, mix(1.0, topAlpha, topness));
}`,
    [waterNoise, waterfall],
);

const liftSpill = wgslFn(`
fn grediceLiftWaterfall(p: vec3f, n: vec3f, shape: vec4f, snow: f32, settle: vec3f) -> vec3f {
    let top = shape.w;
    let foot = top - ${waterfallSpillBelow.toFixed(3)};
    let shoulder = (p.y - foot) / ${(waterfallSpillAbove + waterfallSpillBelow).toFixed(3)};
    if ((shape.x >= 0.5 && shape.x <= 2.5) || top <= ${(waterfallIslandBaseY + 0.01).toFixed(3)} || shoulder <= -0.001) {
        return p;
    }
    let floorY = select(shape.y, shape.z, shape.x > 2.5);
    let lift = settle.z * clamp(snow, 0.0, 1.0) * smoothstep(settle.x, settle.y, snow) * smoothstep(0.0, settle.z, foot - floorY);
    let outward = length(n.xz);
    var delta = vec2f(0);
    if (outward > 0.001) {
        delta = n.xz / outward * lift * 0.2 * (1.0 - clamp(shoulder, 0.0, 1.0));
    }
    return p + vec3f(delta.x, lift, delta.y);
}`);

function live(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

const fallModes = { sides: 1, lip: 2, extras: 3 };

export function createNativeWaterMaterial(
    settings: WaterBlockMaterialSettings,
) {
    const u = createWaterSurfaceUniforms(settings);
    const extras = settings.waterfall === 'extras';
    const material = new MeshStandardNodeMaterial({
        depthTest: true,
        depthWrite: !extras,
        forceSinglePass: !settings.lipsShowThrough,
        metalness: 0,
        roughness: litWaterSurfaceRoughness,
        polygonOffset: true,
        polygonOffsetFactor: extras ? -1 : -0.5,
        polygonOffsetUnits: extras ? -1 : -0.5,
        side: DoubleSide,
        transparent: true,
    });
    material.name = 'GardenWaterNodeMaterial';
    setGardenNightLight(material, waterNightLight[settings.style]);
    const shape = extras ? attribute('waterfallShape', 'vec4') : vec4(0);
    const snow = live(u.uWaterfallSnow);
    if (extras) {
        material.positionNode = new ConvertNode<'vec3'>(
            liftSpill({
                p: positionGeometry,
                n: normalGeometry,
                shape,
                snow,
                settle: uniform(u.spillSettle),
            }),
            'vec3',
        );
    }
    const world = varying(positionWorld);
    const depth = settings.useWaterDepthAttribute
        ? varying(attribute('waterDepth', 'float'))
        : uniform(u.uWaterDepth.value);
    const surface = settings.useWaterDepthAttribute
        ? varying(attribute('waterSurfaceY', 'float'))
        : world.y
              .add(uniform(u.uWaterTopLocalY.value))
              .sub(varying(positionGeometry).y);
    const shore = settings.useShoreDepthAttribute
        ? varying(attribute('waterShoreDepth', 'float'))
        : 0;
    material.colorNode = new ConvertNode<'vec4'>(
        waterColor({
            local: varying(
                settings.useLocalPositionAttribute
                    ? attribute('waterLocalPosition', 'vec3')
                    : positionGeometry,
            ),
            normal: varying(normalGeometry),
            world,
            depths: vec3(depth, surface, shore),
            edges: settings.useFoamAttributes
                ? varying(attribute('waterFoamEdges', 'vec4'))
                : uniform(u.uFoamEdges.value),
            corners: settings.useFoamAttributes
                ? varying(attribute('waterFoamCorners', 'vec4'))
                : uniform(u.uFoamCorners.value),
            shallow: uniform(u.uWaterShallow.value),
            deep: uniform(u.uWaterDeep.value),
            side: uniform(u.uWaterSide.value),
            foam: uniform(u.uWaterFoam.value),
            algae: uniform(u.uWaterAlgae.value),
            algaeStrength: u.uAlgaeStrength.value,
            discardInner: u.uDiscardInnerEdges.value,
            t: live(u.uTime),
            fall: settings.waterfall ? fallModes[settings.waterfall] : 0,
            fallFloor:
                settings.waterfall === 'sides'
                    ? varying(attribute('waterFallFloor', 'float'))
                    : 0,
            fallShape: varying(shape),
            simpleFall: settings.waterfallSimple ? 1 : 0,
            snow,
        }),
        'vec4',
    );
    return material;
}
