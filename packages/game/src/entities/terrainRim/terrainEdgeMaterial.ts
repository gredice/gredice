import { type Material, MeshStandardMaterial } from 'three';
import {
    getGardenMaterialShaderHookSignature,
    registerGardenMaterialShaderHooks,
} from '../../scene/gardenMaterials';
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
 * Marks a patched ground material as a terrain edge: the tag on its name and
 * a shader hook signature of its own. Static render packets share one
 * material between materials whose signatures match and ignore the name, so
 * without its own signature an edge material set up like the block top (the
 * pattern per pixel, as before #5925) would draw the tops too, and the
 * profiler would count every top as an edge.
 */
export function tagTerrainEdgeMaterial(
    material: MeshStandardMaterial,
    sourceName: string,
) {
    material.name = `${sourceName}${terrainEdgeMaterialTag}`;
    const signature = getGardenMaterialShaderHookSignature(material);
    if (signature) {
        registerGardenMaterialShaderHooks(
            material,
            `${signature}>terrain-edge`,
        );
    }
    return material;
}

/**
 * The ground material of a thin terrain edge piece, a rim lip or a grass
 * verge: the block top's material and colours, with its tonal patches worked
 * out per vertex (#5925). The pieces are a few pixels across, so most of
 * their 2x2 pixel quads are only partly covered and the GPU shades many of
 * their pixels more than once; with the pattern per pixel an edge pixel cost
 * about four lawn pixels.
 *
 * The trade-off: the pattern exists only at the piece's vertices and is
 * blended between them. A lip's sweep has one column, and greedy meshing
 * joins a straight lip's rows across tiles, so along a straight run the lip
 * shows one tone blended between the run's two ends. Broad patches (the
 * lawn's) still meet the top without a seam; fine pattern (sand ripples,
 * soil and moss specks, snow islands) stops at the lip's edge.
 */
export function createTerrainEdgeMaterial(
    source: MeshStandardMaterial,
    surface: GroundPatchSurface,
) {
    const material = applyGroundPatchMaterial(source.clone(), surface, {
        pattern: 'vertex',
    });
    inheritGardenMaterialOrigin(material, source);
    return tagTerrainEdgeMaterial(material, source.name || source.type);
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
