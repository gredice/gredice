import { type Camera, type Mesh, OrthographicCamera } from 'three';
import { mapleOverviewIndices } from './seasonalMapleOverview.generated';

// At 120 CSS pixels per tile, the 0.83-tile crown is still under 100 px
// across. Close-ups and perspective views retain the authored detail.
export function usesMapleOverview(camera: Camera) {
    return camera instanceof OrthographicCamera && camera.zoom <= 120;
}

const overviewMeshes = new WeakMap<Mesh, Mesh>();

/** One indexed variant per loaded GLB part. Never modify the cached model. */
export function mapleOverviewMesh(source: Mesh) {
    const cached = overviewMeshes.get(source);
    if (cached) return cached;
    const name = source.name;
    if (name !== 'SeasonalMaple_Full' && name !== 'SeasonalMaple_Wood')
        return source;
    const mesh = source.clone(false);
    mesh.geometry = source.geometry.clone();
    mesh.geometry.setIndex(mapleOverviewIndices[name]);
    overviewMeshes.set(source, mesh);
    function dispose() {
        source.geometry.removeEventListener('dispose', dispose);
        overviewMeshes.delete(source);
        mesh.geometry.dispose();
    }
    source.geometry.addEventListener('dispose', dispose);
    return mesh;
}
