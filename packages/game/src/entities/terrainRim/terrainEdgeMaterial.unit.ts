import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MeshStandardMaterial } from 'three';
import {
    getGardenMaterialShaderHookSignature,
    getGardenMaterialSignature,
} from '../../scene/gardenMaterials';
import {
    applyGroundPatchMaterial,
    createGroundPatchMaterial,
} from '../helpers/groundPatchMaterial';
import {
    createTerrainEdgeMaterial,
    tagTerrainEdgeMaterial,
    terrainEdgeMaterialTag,
} from './terrainEdgeMaterial';

function createLawn() {
    return new MeshStandardMaterial({
        color: '#5a8f2c',
        name: 'Material.Grass',
        roughness: 0.8,
    });
}

describe('terrain edge material', () => {
    it('continues the top it edges with the patches worked out per vertex', () => {
        const lawn = createLawn();
        const edge = createTerrainEdgeMaterial(lawn, 'grass');

        assert.notEqual(edge, lawn);
        assert.equal(edge.name, `Material.Grass${terrainEdgeMaterialTag}`);
        assert.equal(edge.color.getHexString(), lawn.color.getHexString());
        assert.equal(edge.roughness, lawn.roughness);
        assert.match(edge.customProgramCacheKey(), /ground-patch:grass/);
        assert.match(edge.customProgramCacheKey(), /:vertex-pattern$/);
        // The block top keeps its own name and per-pixel pattern.
        assert.equal(lawn.name, 'Material.Grass');
    });

    it('owns code-coloured ground like the blocks do', () => {
        const edge = createTerrainEdgeMaterial(
            new MeshStandardMaterial({ color: '#ffffff' }),
            'sand',
        );
        assert.equal(
            edge.name,
            `MeshStandardMaterial${terrainEdgeMaterialTag}`,
        );
        assert.notEqual(edge.color.getHexString(), 'ffffff');
    });

    it('never shares a static packet material with the top it edges', () => {
        const lawn = createLawn();
        const top = createGroundPatchMaterial(lawn, 'grass', {});
        const edge = createTerrainEdgeMaterial(lawn, 'grass');
        const edgeSignature = getGardenMaterialShaderHookSignature(edge);

        assert.match(edgeSignature ?? '', />terrain-edge$/);
        assert.notEqual(
            edgeSignature,
            getGardenMaterialShaderHookSignature(top),
        );
        // Equal edges still share one material and one packet.
        assert.equal(
            getGardenMaterialSignature(edge),
            getGardenMaterialSignature(
                createTerrainEdgeMaterial(lawn, 'grass'),
            ),
        );
    });

    it('keeps an edge set up like the top apart from it', () => {
        // An edge patched exactly like the top (the pattern per pixel)
        // matches the top's signature until it is tagged. Packets would then
        // draw the tops with the tagged material, and the profiler's edge
        // probe would count every top as an edge.
        const lawn = createLawn();
        const top = createGroundPatchMaterial(lawn, 'grass', {});
        const edge = applyGroundPatchMaterial(lawn.clone(), 'grass', {});
        assert.equal(
            getGardenMaterialSignature(edge),
            getGardenMaterialSignature(top),
        );

        tagTerrainEdgeMaterial(edge, lawn.name);

        assert.equal(edge.name, `Material.Grass${terrainEdgeMaterialTag}`);
        assert.ok(getGardenMaterialSignature(edge));
        assert.notEqual(
            getGardenMaterialSignature(edge),
            getGardenMaterialSignature(top),
        );
        // The program stays the top's: only packet sharing changes.
        assert.equal(edge.customProgramCacheKey(), top.customProgramCacheKey());
    });
});
