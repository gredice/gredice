import { Color, NoBlending, type Texture, Vector2 } from 'three';
import {
    screenCoordinate,
    texture,
    uniform,
    uv,
    vec2,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import {
    maxOutlineThickness,
    unreachableSquaredDistance,
} from '../../entities/helpers/hoverOutlineDistance';

const clipPosition = wgslFn(`
fn grediceOutlineClipPosition(coords: vec2f, lower: vec2f, upper: vec2f) -> vec4f {
    return vec4f(mix(lower, upper, coords) * 2.0 - 1.0, 0.0, 1.0);
}`);

const inCrop = wgsl(`
fn grediceOutlineInCrop(pixel: vec2i, activeSize: vec2i) -> bool {
    return all(pixel >= vec2i(0)) && all(pixel < activeSize);
}`);

const horizontalDistance = wgslFn(
    `
fn grediceOutlineHorizontal(mask: texture_2d<f32>, screen: vec2f, cropSize: vec2f, radius: f32) -> vec4f {
    let pixel = vec2i(screen);
    var nearest = ${unreachableSquaredDistance}.0;
    for (var x = -${maxOutlineThickness}; x <= ${maxOutlineThickness}; x++) {
        let candidate = pixel + vec2i(x, 0);
        if (abs(f32(x)) <= radius && grediceOutlineInCrop(candidate, vec2i(cropSize))) {
            if (textureLoad(mask, candidate, 0).r > 0.5) {
                nearest = min(nearest, f32(x * x));
            }
        }
    }
    return vec4f(nearest / ${unreachableSquaredDistance}.0, 0.0, 0.0, 1.0);
}`,
    [inCrop],
);

const composite = wgslFn(
    `
fn grediceOutlineComposite(
    mask: texture_2d<f32>, distance: texture_2d<f32>, screen: vec2f,
    cropMin: vec2f, cropSize: vec2f, tint: vec3f, opacity: f32, radius: f32, thickness: f32
) -> vec4f {
    let pixel = vec2i(screen - cropMin);
    let center = textureLoad(mask, pixel, 0).r;
    var nearest = ${unreachableSquaredDistance}.0;
    for (var y = -${maxOutlineThickness}; y <= ${maxOutlineThickness}; y++) {
        let candidate = pixel + vec2i(0, y);
        if (abs(f32(y)) <= radius && grediceOutlineInCrop(candidate, vec2i(cropSize))) {
            let distanceX = floor(textureLoad(distance, candidate, 0).r * ${unreachableSquaredDistance}.0 + 0.5);
            nearest = min(nearest, distanceX + f32(y * y));
        }
    }
    let alpha = (1.0 - center) * opacity;
    if (nearest > thickness * thickness || alpha < 0.01) { discard; }
    return vec4f(tint, alpha);
}`,
    [inCrop],
);

function overlayMaterial(transparent: boolean) {
    return new MeshBasicNodeMaterial({
        ...(transparent ? {} : { blending: NoBlending }),
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        transparent,
    });
}

export function createNativeOutlineHorizontal(mask: Texture) {
    const uniforms = {
        maskTexture: { value: mask },
        cropSize: { value: new Vector2(1, 1) },
        radius: { value: 1 },
    };
    const material = overlayMaterial(false);
    material.vertexNode = new ConvertNode<'vec4'>(
        clipPosition({
            coords: uv(),
            lower: vec2(0),
            upper: vec2(1),
        }),
        'vec4',
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        horizontalDistance({
            mask: texture(mask),
            cropSize: uniform(uniforms.cropSize.value),
            radius: uniform(1).onRenderUpdate(() => uniforms.radius.value),
            screen: screenCoordinate,
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms });
}

export function createNativeOutlineComposite(
    mask: Texture,
    horizontal: Texture,
) {
    const uniforms = {
        cropMin: { value: new Vector2() },
        cropSize: { value: new Vector2(1, 1) },
        maskTexture: { value: mask },
        horizontalDistanceTexture: { value: horizontal },
        outlineColor: { value: new Color('white') },
        opacity: { value: 1 },
        radius: { value: 1 },
        screenMax: { value: new Vector2(1, 1) },
        screenMin: { value: new Vector2() },
        thickness: { value: 5 },
    };
    const material = overlayMaterial(true);
    material.vertexNode = new ConvertNode<'vec4'>(
        clipPosition({
            coords: uv(),
            lower: uniform(uniforms.screenMin.value),
            upper: uniform(uniforms.screenMax.value),
        }),
        'vec4',
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        composite({
            mask: texture(mask),
            distance: texture(horizontal),
            screen: screenCoordinate,
            cropMin: uniform(uniforms.cropMin.value),
            cropSize: uniform(uniforms.cropSize.value),
            tint: uniform(uniforms.outlineColor.value),
            opacity: uniform(1).onRenderUpdate(() => uniforms.opacity.value),
            radius: uniform(1).onRenderUpdate(() => uniforms.radius.value),
            thickness: uniform(5).onRenderUpdate(
                () => uniforms.thickness.value,
            ),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms });
}
