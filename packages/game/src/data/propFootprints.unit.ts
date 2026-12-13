import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { treeEntityScale } from '../entities/treeEntityScale';
import { wateringCanScale } from '../entities/WateringCan';

for (const asset of ['WateringCan', 'Tree', 'Pine']) {
    test(`${asset} stays inside its 0.9 tile footprint throughout rotation`, async () => {
        const bytes = readFileSync(
            new URL(
                `../../../../apps/garden/public/assets/models/${asset}.glb`,
                import.meta.url,
            ),
        );
        // Only geometry is needed. Skip browser image decoding for bark and pine.
        const loader = new GLTFLoader().register(() => ({
            name: 'geometry-only',
            loadMaterial: async () => new MeshBasicMaterial(),
        }));
        const { scene } = await loader.parseAsync(
            bytes.buffer.slice(
                bytes.byteOffset,
                bytes.byteOffset + bytes.length,
            ),
            '',
        );
        // The can uses each part's transform under a uniform group scale.
        // Both trees draw the raw geometry at their entity scale.
        if (asset === 'WateringCan') scene.scale.setScalar(wateringCanScale);
        scene.updateMatrixWorld(true);
        const treeScale =
            asset === 'Tree'
                ? new Vector3(...treeEntityScale)
                : new Vector3(0.09, 1, 0.09);
        const point = new Vector3();
        let radius = 0;
        // Include all seasonal meshes. Measuring from the pivot catches an
        // off-centre spout even if the total width fits the tile.
        scene.traverse((object) => {
            if (!(object instanceof Mesh)) return;
            const positions = object.geometry.getAttribute('position');
            for (let i = 0; i < positions.count; i++) {
                point.fromBufferAttribute(positions, i);
                if (asset === 'WateringCan')
                    point.applyMatrix4(object.matrixWorld);
                else point.multiply(treeScale);
                radius = Math.max(radius, Math.hypot(point.x, point.z));
            }
        });
        assert.ok(radius > 0 && radius <= 0.45, `${asset} radius: ${radius}`);
    });
}
