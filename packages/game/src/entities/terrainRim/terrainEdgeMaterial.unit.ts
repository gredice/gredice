import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MeshStandardMaterial } from 'three';
import {
    createTerrainEdgeMaterial,
    terrainEdgeMaterialTag,
} from './terrainEdgeMaterial';

describe('terrain edge material', () => {
    it('continues the top it edges with the patches worked out per vertex', () => {
        const lawn = new MeshStandardMaterial({
            color: '#5a8f2c',
            name: 'Material.Grass',
            roughness: 0.8,
        });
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
});
