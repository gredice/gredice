import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
    canStackBlockOnBlock,
    getGardenBlockSpan,
} from '@gredice/js/gardenBlocks';
import { seasonalMaple } from '@gredice/js/seasonalMaple';

import {
    Box3,
    Mesh,
    OrthographicCamera,
    PerspectiveCamera,
    Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import releaseManifest from '../../../../docs/seasonal-maple-2026/release-manifest.json';
import { mapleOverviewMesh } from '../entities/seasonalMapleOverview';
import { mapleOverviewSource } from '../entities/seasonalMapleOverview.generated';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { usesCrownOverview } from '../scene/modelLod/modelLod';
import { getBlockHitboxSize } from '../utils/blockHitbox';
import { getStackHeight } from '../utils/stackHeightCore';
import {
    gameAssetModels,
    lazyGameAssetNames,
} from './gameAssetModels.generated';

const seasonalMaples = [seasonalMaple];

describe('Deciduous seasonal maple release', () => {
    it('records the exact unpublished catalogue, model bytes and every cover/top-down rotation', () => {
        assert.equal(releaseManifest.state, 'unpublished');
        assert.equal(releaseManifest.publicationIssue, 5000);
        assert.deepEqual(
            releaseManifest.items.map(
                ({ catalogueId, cover, topDown, images, ...item }) => item,
            ),
            seasonalMaples,
        );
        for (const item of releaseManifest.items) {
            assert.equal(item.catalogueId, null);
            assert.equal(item.images.length, 10);
        }
        for (const file of [
            releaseManifest.source,
            releaseManifest.overview,
            ...releaseManifest.models,
            ...releaseManifest.items.flatMap((item) => item.images),
        ]) {
            const bytes = readFileSync(
                new URL(`../../../../${file.path}`, import.meta.url),
            );
            assert.equal(
                createHash('sha256').update(bytes).digest('hex'),
                file.sha256,
                file.path,
            );
        }
    });
    it('uses the overview only for a small orthographic crown', () => {
        const camera = new OrthographicCamera();
        for (const zoom of [57, 75, 90, 100, 120]) {
            camera.zoom = zoom;
            assert.ok(usesCrownOverview(camera));
        }
        camera.zoom = 121;
        assert.ok(!usesCrownOverview(camera));
        assert.ok(!usesCrownOverview(new PerspectiveCamera()));
    });

    it('keeps the original surfaces, silhouette extents and cache intact in the overview', async () => {
        const model = releaseManifest.models[0];
        assert.equal(mapleOverviewSource, model.sha256);
        const bytes = readFileSync(
            new URL(`../../../../${model.path}`, import.meta.url),
        );
        const { scene } = await new GLTFLoader().parseAsync(
            Uint8Array.from(bytes).buffer,
            '',
        );
        for (const [part, count] of Object.entries(
            releaseManifest.overview.trianglesByMesh,
        )) {
            const source = scene.getObjectByName(part);
            assert.ok(source instanceof Mesh);
            const original = source.geometry.index.array.slice();
            const mesh = mapleOverviewMesh(source);
            assert.equal(mapleOverviewMesh(source), mesh);
            assert.notEqual(mesh.geometry, source.geometry);
            assert.equal(mesh.material, source.material);
            assert.deepEqual(source.geometry.index.array, original);
            const vertices = mesh.geometry.attributes.position;
            assert.deepEqual(
                vertices.array,
                source.geometry.attributes.position.array,
            );
            assert.deepEqual(
                mesh.geometry.attributes.normal.array,
                source.geometry.attributes.normal.array,
            );
            const index = mesh.geometry.index;
            assert.ok(index);
            assert.equal(index.count, count * 3);
            // Use only referenced vertices. A bounding box over the complete
            // source buffer would miss a dropped extremity or a lifted root.
            const bounds = new Box3();
            const vertex = new Vector3();
            for (const id of index.array) {
                assert.ok(id < vertices.count);
                bounds.expandByPoint(vertex.fromBufferAttribute(vertices, id));
            }
            source.geometry.computeBoundingBox();
            assert.deepEqual(bounds, source.geometry.boundingBox);
            let disposed = 0;
            mesh.geometry.addEventListener('dispose', () => disposed++);
            source.geometry.dispose();
            assert.equal(disposed, 1);
            assert.notEqual(mapleOverviewMesh(source), mesh);
            source.geometry.dispose();
            assert.equal(disposed, 1);
        }
        for (const name of ['SeasonalMaple_Thinning', 'SeasonalMaple_Sparse']) {
            const mesh = scene.getObjectByName(name);
            assert.ok(mesh instanceof Mesh);
            assert.equal(mapleOverviewMesh(mesh), mesh);
        }
    });
    it('keeps the maple placeable on supports, but never supports another block', () => {
        assert.equal(new Set(seasonalMaples.map((item) => item.name)).size, 1);
        const blocks = getLocalSandboxBlockData();
        for (const item of seasonalMaples) {
            const block = blocks.find(
                (entry) => entry.information.name === item.name,
            );
            assert.ok(block);
            assert.deepEqual(block.attributes, item.attributes);
            assert.equal(block.functions.raisedBed, false);
            assert.equal(block.functions.recycler, false);
            assert.ok(block.information.label.startsWith('Ukrasni javor'));
            assert.match(item.information.fullDescription, /ne daje urod/);
            assert.equal(block.attributes.placeableOnWater, false);
            for (let rotation = 0; rotation < 4; rotation++) {
                assert.deepEqual(getGardenBlockSpan(block, rotation), {
                    width: 1,
                    depth: 1,
                });
            }
            for (const belowBlockName of [
                'Block_Grass',
                'Block_Stone',
                'OutletDisplayTable',
                'WoodenWalkway',
            ]) {
                const belowBlockData = blocks.find(
                    (entry) => entry.information.name === belowBlockName,
                );
                assert.ok(belowBlockData);
                assert.equal(
                    canStackBlockOnBlock({
                        aboveBlockName: item.name,
                        aboveBlockData: block,
                        belowBlockName,
                        belowBlockData,
                    }),
                    true,
                );
                const placed = { name: item.name, id: item.name, rotation: 0 };
                const stack = {
                    position: new Vector3(),
                    blocks: [
                        { name: belowBlockName, id: 'support', rotation: 0 },
                        placed,
                    ],
                };
                assert.equal(
                    getStackHeight(blocks, stack, placed),
                    belowBlockData.attributes.height,
                );
            }
            assert.equal(
                canStackBlockOnBlock({
                    aboveBlockName: 'Block_Grass',
                    aboveBlockData: { attributes: { stackable: true } },
                    belowBlockName: item.name,
                    belowBlockData: block,
                }),
                false,
            );
        }
    });

    for (const asset of [
        'SeasonalMaple',
    ] satisfies (keyof typeof gameAssetModels)[]) {
        it(`${asset} has versioned lazy geometry inside every rotation's declared hitbox`, async () => {
            const bytes = readFileSync(
                new URL(
                    `../../../../apps/garden/public/assets/models/${asset}.glb`,
                    import.meta.url,
                ),
            );
            const document = JSON.parse(
                bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString(),
            );
            assert.equal(document.meshes.length, 5);
            assert.equal(document.materials.length, 3);
            assert.equal(document.textures, undefined);
            assert.equal(document.animations, undefined);
            assert.ok(lazyGameAssetNames.includes(asset));
            assert.equal(
                gameAssetModels[asset].url,
                `/assets/models/${asset}.glb?v=${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}`,
            );
            const gltf = await new GLTFLoader().parseAsync(
                bytes.buffer.slice(
                    bytes.byteOffset,
                    bytes.byteOffset + bytes.byteLength,
                ),
                '',
            );
            let triangles = 0;
            gltf.scene.traverse((object) => {
                if (object instanceof Mesh) {
                    triangles +=
                        (object.geometry.index?.count ??
                            object.geometry.getAttribute('position').count) / 3;
                }
            });
            // Five crown pads, five thinner ones and three sparse tufts since
            // the 2026-12 redesign.
            assert.equal(triangles, 3715 + 16); // One four-petal blossom template.
            assert.ok(bytes.length < 250_000);
            for (const material of document.materials) {
                assert.equal(material.pbrMetallicRoughness.metallicFactor, 0);
                // GAME_ART satin band for wood, leaves and stone (float32 factors).
                assert.ok(
                    material.pbrMetallicRoughness.roughnessFactor >=
                        0.5 - 1e-6 &&
                        material.pbrMetallicRoughness.roughnessFactor <=
                            0.6 + 1e-6,
                );
                assert.equal(material.emissiveFactor, undefined);
            }
            for (const item of seasonalMaples) {
                const hitbox = getBlockHitboxSize(
                    getLocalSandboxBlockData().find(
                        (entry) => entry.information.name === item.name,
                    ),
                );
                for (let rotation = 0; rotation < 4; rotation++) {
                    gltf.scene.rotation.y = (rotation * Math.PI) / 2;
                    gltf.scene.updateMatrixWorld(true);
                    const bounds = new Box3().setFromObject(gltf.scene);
                    const width = rotation % 2 ? hitbox.depth : hitbox.width;
                    const depth = rotation % 2 ? hitbox.width : hitbox.depth;
                    assert.ok(
                        bounds.min.x >= -width / 2 && bounds.max.x <= width / 2,
                    );
                    assert.ok(
                        bounds.min.z >= -depth / 2 && bounds.max.z <= depth / 2,
                    );
                    assert.ok(
                        Math.abs(bounds.min.y) < 0.0001 &&
                            bounds.max.y <= hitbox.height,
                    );
                }
            }
        });
    }
});
