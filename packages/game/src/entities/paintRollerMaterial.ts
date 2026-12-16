import type { Color, MeshStandardMaterial, Object3D } from 'three';
import { getGameBackgroundPalette } from '../scene/backgroundPalettes';
import { acquireOwnedSharedGardenMaterial } from '../scene/gardenMaterials';

// Keep mutable paint local to this scene. The loaded GLTF can be in use
// in another garden or preview with a different palette.
export function acquirePaintRollerMaterial(
    scene: Object3D,
    sleeve: MeshStandardMaterial,
) {
    return acquireOwnedSharedGardenMaterial(
        `paint-roller:${scene.uuid}:${sleeve.uuid}`,
        () => sleeve.clone(),
    );
}

export function setPaintRollerColor(
    paint: Color,
    original: Color,
    paletteIndex: number,
) {
    const palette = getGameBackgroundPalette(paletteIndex);
    // The daylight swatch is the pigment's sunlit target. Convert to linear
    // albedo and let the scene light the glossy paint through dusk and night.
    if (palette.kind === 'color') {
        paint.set(palette.dayColor).multiplyScalar(1 / 3.2);
    } else {
        paint.copy(original);
    }
}
