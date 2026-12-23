import type { MeshStandardMaterial } from 'three';
import { screenCoordinate, screenSize, uniform, vec2, wgslFn } from 'three/tsl';
import { ConvertNode } from 'three/webgpu';
import { createNativeStandardMaterial } from '../../scene/webgpu/nativeStandardMaterial';
import type { SlugVisibility } from './slugFade';

const slugNativeMask = wgslFn(`
fn grediceSlugFade(pixel: vec2f, visibility: f32) -> bool {
    let bayer = array<f32, 16>(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    let cell = vec2u(pixel) & vec2u(3);
    return (bayer[cell.y * 4 + cell.x] + 0.5) / 16.0 < visibility;
}`);

export function createNativeSlugFade(
    source: MeshStandardMaterial,
    visibility: SlugVisibility,
) {
    const material = createNativeStandardMaterial(source);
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
