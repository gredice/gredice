import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { autumnShrub } from '@gredice/js/autumnShrub';
import { seasonalMaple } from '@gredice/js/seasonalMaple';
import { Box3, Color, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mapleOverviewMesh } from '../entities/seasonalMapleOverview';
import { autumnPaletteSeeds } from './autumnPalette';
import { bushTextureColor } from './bushFoliage';
import { createFoliagePreview } from './foliagePreview';
import { getModelLodGeometries } from './modelLodGeometries';
import { seasonalRoles } from './seasonalRoles';

async function loadModel(name: string) {
    const file = readFileSync(
        new URL(
            `../../../../apps/garden/public/assets/models/${name}.glb`,
            import.meta.url,
        ),
    );
    const loader = new GLTFLoader().register(() => ({
        name: 'geometry-only',
        loadMaterial: async () => new MeshBasicMaterial(),
    }));
    const { scene } = await loader.parseAsync(Uint8Array.from(file).buffer, '');
    return (part: string) => {
        const node = scene.getObjectByName(part);
        assert.ok(node instanceof Mesh, part);
        return node;
    };
}

test('flowers keep their pink on textured and tinted crowns through both leaf reductions', async () => {
    const pink = new Color(seasonalRoles.blossomPink.albedo);
    for (const [asset, part, crown, tint] of [
        ['Tree', 'Tree_SpringFull', 'tree', new Color('white')],
        ['Bush', 'Bush_1_1', 'bush', bushTextureColor],
        ['AutumnShrub', 'AutumnShrub_FullGold', 'shrub', new Color('#417930')],
        ['SeasonalMaple', 'SeasonalMaple_Full', 'maple', new Color('white')],
    ] as const) {
        const node = await loadModel(asset);
        const source = node(part).geometry;
        const flower = node(`${asset}_Blossom`).geometry;
        const plain = createFoliagePreview(
            source,
            crown,
            'clusters',
            'test',
            1,
        );
        const blooming = createFoliagePreview(
            source,
            crown,
            'clusters',
            'test',
            1,
            'full',
            flower,
            tint,
        );
        const start = plain.attributes.position.count;
        const extra = blooming.attributes.position.count - start;
        assert.ok(extra > 0);
        assert.equal(extra % flower.attributes.position.count, 0);
        const color = new Color();
        let petals = 0;
        for (let i = start; i < start + extra; i++) {
            color
                .fromBufferAttribute(blooming.attributes.color, i)
                .multiply(tint);
            if (color.getHex() === pink.getHex()) petals++;
        }
        assert.ok(petals > extra / 2, asset);
        assert.equal(blooming.groups.length, 0);
        assert.equal(source.getAttribute('color'), undefined);
        for (const level of await getModelLodGeometries(blooming)) {
            const index = level.index;
            assert.ok(index);
            const used = new Set(index.array);
            for (let i = start; i < start + extra; i++) assert.ok(used.has(i));
            assert.ok(index.array.every((i) => i < start + extra));
        }
        plain.dispose();
        blooming.dispose();
    }
});

test('overview maple flowers sit on retained pads inside the hitbox for every palette', async () => {
    const node = await loadModel('SeasonalMaple');
    const source = mapleOverviewMesh(node('SeasonalMaple_Full')).geometry;
    const blossom = node('SeasonalMaple_Blossom').geometry;
    const index = source.getIndex();
    assert.ok(index);
    const retained = Array.from(new Set(index.array), (i) =>
        new Vector3().fromBufferAttribute(source.attributes.position, i),
    );
    for (const seed of autumnPaletteSeeds) {
        const crown = createFoliagePreview(
            source,
            'maple',
            undefined,
            seed,
            0,
            'full',
            blossom,
        );
        const { position } = crown.attributes;
        const start = source.attributes.position.count;
        assert.ok(position.count > start);
        for (let i = start; i < position.count; i++) {
            assert.ok(Math.abs(position.getX(i)) <= 0.45);
            assert.ok(Math.abs(position.getZ(i)) <= 0.45);
        }
        // Each cup's heart must meet a vertex used by the overview index.
        const vertex = new Vector3();
        let contacts = 0;
        for (let i = start; i < position.count; i++) {
            vertex.fromBufferAttribute(position, i);
            if (retained.some((point) => point.distanceTo(vertex) < 0.002))
                contacts++;
        }
        assert.equal(
            contacts,
            (position.count - start) / blossom.attributes.position.count,
        );
        crown.dispose();
    }
});

test('clustered maple and shrub leaves and flowers stay inside their placement boxes', async () => {
    const maple = await loadModel(seasonalMaple.name);
    const shrub = await loadModel(autumnShrub.name);
    // Each maple stage has all four seasonal seeds. Each shrub lobe has
    // its own fixed seed. The sparse shrub uses its authored fallen leaves.
    for (const [crown, part, stage] of [
        ['maple', 'Full', 'full'],
        ['maple', 'Thinning', 'thinning'],
        ['maple', 'Sparse', 'sparse'],
        ['shrub', 'FullGold', 'full'],
        ['shrub', 'FullRusset', 'full'],
        ['shrub', 'ThinningGold', 'thinning'],
        ['shrub', 'ThinningRusset', 'thinning'],
    ] as const) {
        const node = crown === 'maple' ? maple : shrub;
        const asset = crown === 'maple' ? seasonalMaple : autumnShrub;
        const name = `${asset.name}_${part}`;
        const source = node(name).geometry;
        const blossom = node(`${asset.name}_Blossom`).geometry;
        const { hitboxWidth, hitboxHeight, hitboxDepth } = asset.attributes;
        const placement = new Box3(
            new Vector3(-hitboxWidth / 2, 0, -hitboxDepth / 2),
            new Vector3(hitboxWidth / 2, hitboxHeight, hitboxDepth / 2),
        );
        const seeds = crown === 'maple' ? autumnPaletteSeeds : [name];
        for (const seed of seeds) {
            for (const detail of [0.35, 0.65, 1]) {
                const grow = (spring: boolean) =>
                    createFoliagePreview(
                        source,
                        crown,
                        'clusters',
                        seed,
                        detail,
                        stage,
                        spring ? blossom : undefined,
                    );
                const leaves = grow(false);
                const flowers = grow(true);
                const label = `${name} ${seed} ${detail}`;
                const start = leaves.attributes.position.count;
                const extra = flowers.attributes.position.count - start;
                assert.ok(extra > 0, label);
                assert.equal(extra % blossom.attributes.position.count, 0);
                for (const geometry of [leaves, flowers]) {
                    geometry.computeBoundingBox();
                    assert.ok(
                        geometry.boundingBox &&
                            placement.containsBox(geometry.boundingBox),
                        label,
                    );
                    geometry.dispose();
                }
            }
        }
    }
});
