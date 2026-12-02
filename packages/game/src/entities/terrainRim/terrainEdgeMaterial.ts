import { type Material, MeshStandardMaterial } from 'three';
import { inheritGardenMaterialOrigin } from '../../scene/resources/gardenMaterialOrigins';
import {
    applyGroundPatchMaterial,
    type GroundPatchSurface,
} from '../helpers/groundPatchMaterial';
import {
    createSharedTerrainRimResources,
    useSharedTerrainRimResource,
} from './terrainRimSharedResources';

/**
 * Ends the name of every terrain edge material, so tools can find the thin
 * pieces (`apps/garden/scripts/game-profile-fenced-frames.mjs` draws them on
 * their own to time them).
 */
export const terrainEdgeMaterialTag = ':TerrainEdge';

/**
 * The ground material of a thin terrain edge piece, a rim lip or a grass
 * verge: the block top's material and colours, with its tonal patches worked
 * out per vertex (#5925). The pieces are a few pixels across, so most of
 * their 2x2 pixel quads are only partly covered and the GPU shades many of
 * their pixels more than once; with the pattern per pixel an edge pixel cost
 * about four lawn pixels. Per vertex the pattern runs once for each corner
 * of a piece's rows, and the patches, a unit or more across, still run on
 * from the top they continue.
 */
export function createTerrainEdgeMaterial(
    source: MeshStandardMaterial,
    surface: GroundPatchSurface,
) {
    const material = applyGroundPatchMaterial(source.clone(), surface, {
        pattern: 'vertex',
    });
    inheritGardenMaterialOrigin(material, source);
    material.name = `${source.name || source.type}${terrainEdgeMaterialTag}`;
    return material;
}

const terrainEdgeMaterials = createSharedTerrainRimResources<Material>(
    (material) => material.dispose(),
);

/**
 * The edge material for `source`, shared by every rim lip and verge of the
 * scene and the HUD preview; undefined for a material it cannot patch, or
 * without a surface.
 */
export function useTerrainEdgeMaterial(
    source: Material | Material[] | null | undefined,
    surface: GroundPatchSurface | null,
) {
    const standard = source instanceof MeshStandardMaterial ? source : null;
    return useSharedTerrainRimResource(
        terrainEdgeMaterials,
        standard && surface
            ? {
                  key: `${surface}:${standard.uuid}`,
                  create: () => createTerrainEdgeMaterial(standard, surface),
              }
            : null,
    );
}
