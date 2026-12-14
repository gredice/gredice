import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { Mesh, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { canGenerateModelLod } from '../scene/modelLodGeometries';
import {
    gameAssetModels,
    lazyGameAssetNames,
} from './gameAssetModels.generated';

const bytes = readFileSync(
    new URL(
        '../../../../apps/garden/public/assets/models/Sunflower.glb',
        import.meta.url,
    ),
);
const model = new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');

describe('sunflower model', () => {
    it('ships a versioned lazy model with one draw per rigid colour group', async () => {
        const version = createHash('sha256')
            .update(bytes)
            .digest('hex')
            .slice(0, 12);
        assert.equal(
            gameAssetModels.Sunflower.url,
            `/assets/models/Sunflower.glb?v=${version}`,
        );
        assert.ok(lazyGameAssetNames.includes('Sunflower'));
        const { scene } = await model;
        const meshes = scene.children.filter((child) => child instanceof Mesh);
        assert.equal(meshes.length, 8);
        let triangles = 0;
        for (const mesh of meshes) {
            assert.ok(!Array.isArray(mesh.material));
            triangles +=
                (mesh.geometry.index?.count ??
                    mesh.geometry.getAttribute('position').count) / 3;
        }
        assert.ok(triangles <= 1700, `Sunflower has ${triangles} triangles`);
    });

    it('shares a local head origin for sway and pickup, with seven seeds in one small mesh', async () => {
        const { scene } = await model;
        const pivot = scene.getObjectByName('Sunflower_Head_Pivot');
        assert.ok(pivot);
        assert.ok(pivot.position.distanceTo(new Vector3(0, 1.33, 0)) < 1e-5);
        for (const part of [
            'Stem',
            'Leaves',
            'Leaves_Dark',
            'Calyx',
            'Petals',
            'Petals_Shadow',
            'Center',
            'Seeds',
        ]) {
            const mesh = scene.getObjectByName(`Sunflower_${part}`);
            assert.ok(mesh instanceof Mesh);
            if (part === 'Stem' || part.startsWith('Leaves')) {
                assert.equal(mesh.position.length(), 0);
            } else {
                assert.ok(mesh.position.equals(pivot.position));
            }
            assert.equal(mesh.quaternion.angleTo(scene.quaternion), 0);
            assert.ok(mesh.scale.equals(scene.scale));
        }

        const seeds = scene.getObjectByName('Sunflower_Seeds');
        assert.ok(seeds instanceof Mesh);
        assert.equal(canGenerateModelLod(seeds.geometry), false);
        // Recreate the standalone head at the reward scale, without the stem.
        const reward = scene.clone();
        const scale = 0.34;
        reward.scale.setScalar(scale);
        for (const child of [...reward.children]) {
            if (!child.position.equals(pivot.position)) {
                reward.remove(child);
            } else {
                child.position.setScalar(0);
            }
        }
        reward.updateMatrixWorld(true);
        for (let i = 0; i < 7; i++) {
            const angle = (i * Math.PI) / 3 + Math.PI / 12;
            const radius = i ? 0.097 * scale : 0;
            const ray = new Raycaster(
                new Vector3(
                    radius * Math.cos(angle),
                    radius * Math.sin(angle),
                    1,
                ),
                new Vector3(0, 0, -1),
            );
            assert.equal(
                ray.intersectObject(reward)[0]?.object.name,
                seeds.name,
            );
        }
    });
});
