import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferGeometry, Mesh, Raycaster, Vector3 } from 'three';
import { foliageDefaults, foliageDetail } from '../FoliageDetails';
import { gameQualityProfiles } from './gameQuality';
import { getModelLodRadius, selectModelLod } from './modelLod/modelLod';
import { getModelLodGeometries } from './modelLodGeometries';
import { sunflowerScale } from './plantFoliage';
import { getSunflowerHead } from './sunflowerHead';

test('plant detail is available on Medium and High and disabled on constrained profiles', () => {
    assert.equal(foliageDetail(gameQualityProfiles.low.modelDetailScale), 0);
    assert.equal(foliageDetail(0.8), 0);
    assert.ok(foliageDetail(gameQualityProfiles.medium.modelDetailScale) > 0);
    assert.equal(foliageDetail(gameQualityProfiles.high.modelDetailScale), 1);
});

test('tree details default on and plant details stay independent of the tree setting', () => {
    const off = { trees: false, plants: false };
    assert.deepEqual(foliageDefaults({}), { trees: true, plants: false });
    assert.deepEqual(
        foliageDefaults({ enableGardenTreeDetailsFlag: false }),
        off,
    );
    assert.deepEqual(foliageDefaults({ foliagePreview: 'layers' }), off);
    assert.deepEqual(foliageDefaults({ enableGardenTreeDetailsFlag: true }), {
        ...off,
        trees: true,
    });
    assert.deepEqual(foliageDefaults({ foliagePreview: 'clusters' }), {
        trees: true,
        plants: true,
    });
    assert.deepEqual(
        foliageDefaults({
            foliagePreview: 'clusters',
            enableGardenPlantDetailsFlag: false,
        }),
        { trees: true, plants: false },
    );
});

test('sunflower heads share one mipmapped material and release it with the original asset', () => {
    const source = new BufferGeometry();
    const head = getSunflowerHead(source);
    assert.equal(getSunflowerHead(source), head);
    const texture = head.material.map;
    assert.ok(texture?.generateMipmaps);
    assert.ok(head.material.vertexColors);
    const disposed = new Set<string>();
    for (const obj of [head.geometry, head.material, texture]) {
        obj.addEventListener('dispose', () => disposed.add(obj.uuid));
    }
    source.dispose();
    assert.equal(disposed.size, 3);
    const next = getSunflowerHead(source);
    assert.notEqual(next, head);
    source.dispose();
});

test('the bloom keeps a solid pickable disk, both petal rows and the same UVs at every zoom', async () => {
    const source = new BufferGeometry();
    const { geometry, material } = getSunflowerHead(source);
    const levels = await getModelLodGeometries(geometry);
    const radius = getModelLodRadius(geometry);
    assert.ok(radius);
    // The smaller reward can drop a tier earlier than a planted flower.
    assert.equal(selectModelLod(2 * radius * sunflowerScale * 360, 1), 0);
    assert.equal(selectModelLod(2 * radius * 0.34 * 360, 1), 1);
    assert.equal(selectModelLod(2 * radius * 0.34 * 150, 1), 2);
    let previous = 700;
    for (const level of levels) {
        const index = level.index;
        assert.ok(index);
        assert.ok(index.count / 3 < previous);
        previous = index.count / 3;
        for (const [name, attribute] of Object.entries(geometry.attributes)) {
            assert.equal(level.attributes[name], attribute);
            assert.ok(attribute.array.every(Number.isFinite));
        }
        const used = new Set(index.array);
        const { position, uv } = level.attributes;
        // A petal has ten rim points, with the tip opposite its root,
        // followed by a raised fold.
        for (let petal = 0; petal < 30; petal++) {
            const tip = petal * 11 + 5;
            assert.ok(used.has(tip) && used.has(tip + 5));
            assert.ok(
                Math.hypot(position.getX(tip), position.getY(tip)) > 0.435,
            );
            assert.ok(uv.getX(tip) < 0.05 && uv.getY(tip) < 0.05);
        }
        const mesh = new Mesh(level, material);
        for (let i = 0; i < 32; i++) {
            const angle = (i * Math.PI) / 16;
            for (const distance of [0, 0.12, 0.19]) {
                const ray = new Raycaster(
                    new Vector3(
                        distance * Math.cos(angle),
                        distance * Math.sin(angle),
                        1,
                    ),
                    new Vector3(0, 0, -1),
                );
                const hit = ray.intersectObject(mesh)[0];
                assert.ok(
                    hit?.uv && hit.uv.x > 0.05 && hit.uv.y > 0.05,
                    'seeds face the camera without holes',
                );
            }
        }
        // Never interpolate across the atlas seam on the edge of the disk.
        for (let i = 0; i < index.count; i += 3) {
            const vertices: number[] = [
                index.getX(i),
                index.getX(i + 1),
                index.getX(i + 2),
            ];
            assert.ok(vertices.every((v) => v < position.count));
            assert.equal(
                new Set(vertices.map((v) => uv.getX(v) < 0.05)).size,
                1,
            );
        }
    }
    assert.ok(previous <= 200);
    source.dispose();
});
