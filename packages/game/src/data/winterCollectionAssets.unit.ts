import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { winterCollection } from '@gredice/js/winterCollection';
import { Box3, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getWinterPropParts } from '../entities/winterPropParts';
import {
    getWinterSpecies,
    winterAnimalModelScales,
} from '../entities/winterWildlife';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { blockAssetRequirements } from '../scene/resources/gardenSceneManifest';
import {
    gameAssetModels,
    lazyGameAssetNames,
} from './gameAssetModels.generated';

test('winter sandbox items load only their own versioned model', () => {
    const rows = getLocalSandboxBlockData();
    for (const { name, attributes, information } of winterCollection) {
        const matches = rows.filter((row) => row.information.name === name);
        assert.equal(matches.length, 1, name);
        assert.equal(matches[0].information.label, information.label);
        assert.deepEqual(matches[0].attributes, attributes, name);
        assert.equal(matches[0].prices.sunflowers, 0);
        assert.deepEqual(blockAssetRequirements[name].assets, [name]);
        assert.ok(lazyGameAssetNames.includes(name));
    }
});

test('winter models have the expected parts, fit their footprints and rest on the ground', async () => {
    const loader = new GLTFLoader();
    for (const { name, attributes } of winterCollection) {
        const bytes = readFileSync(
            new URL(
                `../../../../apps/garden/public/assets/models/${name}.glb`,
                import.meta.url,
            ),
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
        const species = getWinterSpecies(name);
        const parts = species
            ? ['Body', 'Head', 'EyeL', 'EyeR', 'LegFL', 'LegFR']
            : [];
        if (species) {
            const fliesOrSwims = [
                'WinterRobin',
                'WinterPenguin',
                'WinterOwl',
                'WinterWoodpecker',
            ].includes(name);
            if (fliesOrSwims) parts.push('WingL', 'WingR');
            else parts.push('LegBL', 'LegBR', 'EarL', 'EarR');
            if (name !== 'WinterPenguin') parts.push('Tail');
        }
        if (name === 'WinterGate') parts.push('Leaf');
        if (name === 'WinterColdFrame') parts.push('Glass');
        if (name.startsWith('WinterSnowBorder'))
            parts.push('EndA', 'EndB', 'Ends');
        if (name === 'WinterCliff') parts.push('Edges', 'Cap', 'Lip');
        if (name === 'WinterLakeIce' || name === 'WinterMagicIce')
            parts.push('Glints');
        if (
            name === 'WinterIceLantern' ||
            name === 'WinterMagicIce' ||
            name === 'WinterAdventWreath'
        )
            parts.push('Glow');
        if (!species) {
            const meshes = new Map<string, Mesh>();
            scene.traverse((node) => {
                if (node instanceof Mesh) meshes.set(node.name, node);
            });
            const surfaces = getWinterPropParts(
                name,
                Object.fromEntries(meshes),
            );
            assert.ok(surfaces.length > 0, name);
            for (const { node, roughness } of surfaces) {
                const material = meshes.get(node)?.material;
                assert.ok(material instanceof MeshStandardMaterial, node);
                assert.ok(
                    Math.abs(material.roughness - roughness) < 1e-6,
                    node,
                );
                assert.ok(material.vertexColors, node);
                assert.equal(material.metalness, 0, node);
            }
            const expected = [
                ...parts.map((part) => `${name}_${part}`),
                ...surfaces.map(({ node }) => node),
            ];
            assert.deepEqual([...meshes.keys()].sort(), expected.sort(), name);
            if (name === 'WinterGate')
                assert.ok(meshes.has('WinterGate_Model'));
            if (name === 'WinterLakeIce' || name === 'WinterMagicIce')
                assert.ok(meshes.has(`${name}_Wet`), name);
            for (const { node } of surfaces) {
                parts.push(node.slice(name.length + 1));
            }
        }
        for (const part of parts) {
            const node = scene.getObjectByName(`${name}_${part}`);
            assert.ok(
                node instanceof Mesh && node.geometry.hasAttribute('color'),
                `${name}_${part}`,
            );
            if (species && part !== 'Body') {
                assert.ok(
                    node.position.lengthSq() > 0,
                    `${name}_${part} pivot`,
                );
            }
            assert.ok(
                node.geometry.getAttribute('position').count > 2,
                `${name}_${part}`,
            );
        }
        if (name.startsWith('WinterSledTrack')) {
            const node = scene.getObjectByName(`${name}_Matte`);
            assert.ok(node instanceof Mesh);
            const vertices = node.geometry.getAttribute('position');
            // All three pieces share the parked sled's 0.4 runner gauge.
            const ends = new Set<string>();
            for (let i = 0; i < vertices.count; i++) {
                const x = Math.round(vertices.getX(i) * 1000);
                const y = Math.round(vertices.getY(i) * 1000);
                const z = Math.round(vertices.getZ(i) * 1000);
                if (
                    y === 400 ||
                    (name === 'WinterSledTrack_Angle' && x === -500 && y === 0)
                ) {
                    if (Math.abs(x) === 500) ends.add(`x${x}:${z}`);
                    if (Math.abs(z) === 500) ends.add(`z${z}:${x}`);
                }
            }
            const endpoints =
                name === 'WinterSledTrack'
                    ? ['z-500', 'z500']
                    : name === 'WinterSledTrackCurve'
                      ? ['z-500', 'x500']
                      : ['x-500', 'x500'];
            for (const end of endpoints) {
                for (const side of [-236, -164, 164, 236]) {
                    assert.ok(
                        ends.has(`${end}:${side}`),
                        `${name} ${end} ${side}`,
                    );
                }
            }
        }
        // Each species is drawn at one scale everywhere, so its catalogue
        // height and hitbox describe the drawn size.
        if (species) scene.scale.setScalar(winterAnimalModelScales[species]);
        const { min, max } = new Box3().setFromObject(scene);
        assert.ok(Math.abs(min.y) < 0.0001, name);
        // The glints on the otherwise flat ice rise two thousandths above the walk surface.
        assert.ok(max.y <= attributes.height + 0.003, name);
        assert.ok(
            Math.max(Math.abs(min.x), max.x) <=
                attributes.hitboxWidth / 2 + 0.0001,
            name,
        );
        assert.ok(
            Math.max(Math.abs(min.z), max.z) <=
                attributes.hitboxDepth / 2 + 0.0001,
            name,
        );
    }
});
