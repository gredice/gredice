import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fireworkBoxCollection } from '@gredice/js/fireworkBoxes';
import { getDefaultGardenBlockRotation } from '@gredice/js/gardenBlockDefaultRotation';
import { Box3, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { entityNameMap } from '../entities/entityNameMap';
import { FireworkBox, getFuseFlicker } from '../entities/FireworkBox';
import { fireworkBoxes } from '../fireworkBoxes/fireworkBoxes';
import { fireworkBoxMouthHeights } from '../fireworkBoxes/lightFireworkBox';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { blockAssetRequirements } from '../scene/resources/gardenSceneManifest';
import {
    gameAssetModels,
    lazyGameAssetNames,
} from './gameAssetModels.generated';

const garden = new URL('../../../../apps/garden/public', import.meta.url);
const website = new URL('../../../../apps/www/public', import.meta.url);

test('the catalogue sells exactly the boxes that can be launched', () => {
    assert.deepEqual(
        fireworkBoxCollection.map(({ name }) => name),
        fireworkBoxes.map(({ name }) => name),
    );
});

test('every box has its own label, texts and price', () => {
    for (const pick of [
        (item: (typeof fireworkBoxCollection)[number]) =>
            item.information.label,
        (item: (typeof fireworkBoxCollection)[number]) =>
            item.information.shortDescription,
        (item: (typeof fireworkBoxCollection)[number]) =>
            item.information.fullDescription,
    ]) {
        assert.equal(new Set(fireworkBoxCollection.map(pick)).size, 7);
    }
    for (const { name, sunflowers } of fireworkBoxCollection) {
        assert.ok(Number.isInteger(sunflowers) && sunflowers > 0, name);
    }
});

test('a sandbox box is drawn by its entity, faces the player and loads only its own model', () => {
    const rows = getLocalSandboxBlockData();
    for (const { name, attributes, information } of fireworkBoxCollection) {
        const matches = rows.filter((row) => row.information.name === name);
        assert.equal(matches.length, 1, name);
        assert.equal(matches[0].information.label, information.label);
        assert.deepEqual(matches[0].attributes, attributes, name);
        assert.equal(matches[0].prices.sunflowers, 0);
        assert.equal(entityNameMap[name], FireworkBox, name);
        assert.equal(getDefaultGardenBlockRotation(name), 2, name);
        assert.deepEqual(blockAssetRequirements[name].assets, [name]);
        assert.ok(lazyGameAssetNames.includes(name));
    }
});

test('the models fit one tile, rest on the ground and open where fireworks come out', async () => {
    const loader = new GLTFLoader();
    for (const { name, attributes } of fireworkBoxCollection) {
        const bytes = readFileSync(
            `${garden.pathname}/assets/models/${name}.glb`,
        );
        const version = createHash('sha256')
            .update(bytes)
            .digest('hex')
            .slice(0, 12);
        assert.equal(
            gameAssetModels[name].url,
            `/assets/models/${name}.glb?v=${version}`,
        );
        const { scene } = await loader.parseAsync(
            Uint8Array.from(bytes).buffer,
            '',
        );
        const meshes = new Map<string, Mesh>();
        scene.traverse((node) => {
            if (node instanceof Mesh) meshes.set(node.name, node);
        });
        assert.deepEqual(
            [...meshes.keys()].sort(),
            ['Body', 'Glow', 'Lid', 'Spark'].map((part) => `${name}_${part}`),
        );
        for (const part of ['Body', 'Lid']) {
            const mesh = meshes.get(`${name}_${part}`);
            assert.ok(mesh, `${name} ${part}`);
            assert.ok(mesh.geometry.hasAttribute('color'), `${name} ${part}`);
            assert.ok(mesh.material instanceof MeshStandardMaterial);
            assert.ok(mesh.material.vertexColors, `${name} ${part}`);
        }
        const lid = meshes.get(`${name}_Lid`);
        assert.ok(lid);
        assert.ok(
            Math.abs(lid.position.y - fireworkBoxMouthHeights[name]) < 1e-4,
            `${name} hinge at ${lid.position.y}`,
        );
        // The spark shows only while a box fires and may reach past its foot.
        meshes.get(`${name}_Spark`)?.removeFromParent();
        const { min, max } = new Box3().setFromObject(scene);
        assert.ok(Math.abs(min.y) < 1e-4, name);
        assert.ok(max.y <= attributes.height + 1e-4, `${name} ${max.y}`);
        assert.ok(attributes.height - max.y < 0.02, `${name} ${max.y}`);
        for (const edge of [-min.x, max.x, -min.z, max.z])
            assert.ok(edge <= attributes.hitboxWidth / 2 + 1e-4, name);
    }
});

test('every box has a shop cover and a 2D image at each rotation', () => {
    for (const { name } of fireworkBoxCollection)
        for (const suffix of ['', '_1', '_2', '_3', '_4'])
            for (const path of [
                `${website.pathname}/assets/blocks/${name}${suffix}.webp`,
                `${garden.pathname}/assets/blocks/top-down/${name}${suffix}.webp`,
            ])
                assert.ok(existsSync(path), path);
});

test('the fuse flickers gently around its still size', () => {
    const samples = Array.from({ length: 400 }, (_, index) =>
        getFuseFlicker(index / 40),
    );
    assert.ok(Math.min(...samples) >= 0.76 && Math.max(...samples) <= 1.24);
    const mean = samples.reduce((sum, value) => sum + value, 0) / 400;
    assert.ok(Math.abs(mean - 1) < 0.02);
});
