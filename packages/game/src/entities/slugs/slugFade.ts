import { type Material, type Mesh, MeshStandardMaterial } from 'three';
import { screenCoordinate, screenSize, uniform, vec2, wgslFn } from 'three/tsl';
import { ConvertNode, MeshStandardNodeMaterial } from 'three/webgpu';

/** One value per slug, shared by all of its materials: 0 hidden, 1 whole. */
export type SlugVisibility = { value: number };

const slugFadeUniform = 'uniform float slugVisibility;';
const slugFadeChunk = '#include <clipping_planes_fragment>';
// A 4 x 4 ordered (Bayer) dither anchored to the pixel: at half visibility
// it keeps every other pixel in a checkerboard, which reads as an even
// half-tone, where interleaved gradient noise (the model LOD fade's mask)
// draws diagonal hatching over a fade this long.
const slugFadeMask = `${slugFadeChunk}
    const float slugFadeBayer[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
    ivec2 slugFadePixel = ivec2(gl_FragCoord.xy) & 3;
    if ((slugFadeBayer[slugFadePixel.y * 4 + slugFadePixel.x] + 0.5) / 16.0 >= slugVisibility) discard;`;
const slugFadeProgramKey = 'slug-fade';

const slugNativeMask = wgslFn(`
fn grediceSlugFade(pixel: vec2f, visibility: f32) -> bool {
    let bayer = array<f32, 16>(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    let cell = vec2u(pixel) & vec2u(3);
    return (bayer[cell.y * 4 + cell.x] + 0.5) / 16.0 < visibility;
}`);

/**
 * A slug fades in after rain and out when it leaves. Its body is four
 * segments, each carrying a dome inside its neighbour, so fading by
 * blending would show every dome through the outer surface as a band.
 * The fade is a screen-door mask instead: every part of one slug drops the
 * same pixels, so the pixels kept show the nearest surface whole, and the
 * share kept is the slug's visibility.
 *
 * The material stays in the transparent list, as the slug's always has, so
 * model LOD and the opaque scene caches leave the jointed body alone. Its
 * opacity stays 1, so nothing blends.
 */
export function createSlugFadeMaterial(
    source: Material,
    visibility: SlugVisibility,
    webgpu = false,
) {
    if (webgpu && source instanceof MeshStandardMaterial) {
        const material = new MeshStandardNodeMaterial();
        MeshStandardMaterial.prototype.copy.call(material, source);
        material.transparent = true;
        material.depthWrite = true;
        material.opacity = 1;
        material.maskNode = new ConvertNode<'bool'>(
            slugNativeMask({
                pixel: vec2(
                    screenCoordinate.x,
                    screenSize.y.sub(screenCoordinate.y),
                ),
                visibility: uniform(visibility.value).onRenderUpdate(
                    () => visibility.value,
                ),
            }),
            'bool',
        );
        return material;
    }
    const material = source.clone();
    material.transparent = true;
    material.depthWrite = true;
    material.opacity = 1;
    material.onBeforeCompile = (shader) => {
        shader.uniforms.slugVisibility = visibility;
        shader.fragmentShader = `${slugFadeUniform}\n${shader.fragmentShader.replace(
            slugFadeChunk,
            slugFadeMask,
        )}`;
    };
    material.customProgramCacheKey = () => slugFadeProgramKey;
    return material;
}

export function prepareSlugMesh(
    mesh: Mesh,
    materials: Material[],
    visibility: SlugVisibility,
    webgpu = false,
) {
    if (Array.isArray(mesh.material)) {
        const clones = mesh.material.map((material) =>
            createSlugFadeMaterial(material, visibility, webgpu),
        );
        mesh.material = clones;
        materials.push(...clones);
    } else {
        const clone = createSlugFadeMaterial(mesh.material, visibility, webgpu);
        mesh.material = clone;
        materials.push(clone);
    }
    mesh.receiveShadow = false;
}
