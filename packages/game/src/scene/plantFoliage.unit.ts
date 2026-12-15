import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Mesh, MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getAutumnPropWindGeometry } from './autumnPropWind';
import { getProceduralModelLod } from './modelLod/modelLod';
import {
    canGenerateModelLod,
    getModelLodGeometries,
} from './modelLodGeometries';
import { createPlantFoliage, plantLeafParts } from './plantFoliage';

// Mixed primitives in the released models. A change to a pot, stalk,
// ornament or seed head should never silently turn it into a leaf.
const fixedTriangles = new Map([
    ['AutumnAsterPot_Foliage', 60],
    ['AutumnSeedHeads_Foliage', 1200],
    ['WinterHollyPot_Model', 240],
    ['WinterFir_Model', 140],
    ['WinterAdventWreath_Model', 1656],
    ['WinterGate_Leaf', 2012],
    ['WinterColdFrame_Model', 1748],
    ['WinterSnowdrops_Model', 876],
    ['WinterWheat_Model', 346],
]);

for (const [asset, prefix] of Object.entries(plantLeafParts)) {
    test(`${asset} replaces only leaf islands and keeps their folds through zoom`, async () => {
        const bytes = await readFile(
            new URL(
                `../../../../apps/garden/public/assets/models/${asset}.glb`,
                import.meta.url,
            ),
        );
        const loader = new GLTFLoader().register(() => ({
            name: 'geometry-only',
            loadMaterial: async () => new MeshBasicMaterial(),
        }));
        const { scene } = await loader.parseAsync(
            Uint8Array.from(bytes).buffer,
            '',
        );
        const parts: Mesh[] = [];
        scene.traverse((node) => {
            if (node instanceof Mesh && node.name.startsWith(prefix))
                parts.push(node);
        });
        assert.ok(parts.length > 0);
        for (const node of parts) {
            const source = node.geometry;
            const before = source.clone();
            for (const detail of [1, 0.65]) {
                const generated = createPlantFoliage(source, node.name, detail);
                assert.notEqual(generated, source);
                const geometry =
                    asset === 'AutumnGrassTuft' || asset === 'AutumnSeedHeads'
                        ? getAutumnPropWindGeometry(generated)
                        : generated;
                const topology = getProceduralModelLod(geometry);
                assert.ok(topology);
                const fixed = (fixedTriangles.get(node.name) ?? 0) * 3;
                const index = geometry.index;
                assert.ok(index);
                const count = (index.count - fixed) / 24;
                assert.ok(Number.isInteger(count) && count > 0);
                if (asset === 'WinterSnowdrops') assert.equal(count, 6 * 2);
                if (asset === 'WinterColdFrame') assert.equal(count, 6 * 2);
                if (asset === 'WinterGate') assert.equal(count, 18);
                if (asset === 'WinterAdventWreath') assert.equal(count, 44);
                if (asset === 'WinterWheat') assert.equal(count, 20 + 18 + 14);
                const { position, normal, color } = geometry.attributes;
                for (const attribute of [position, normal, color]) {
                    assert.equal(attribute.count, position.count);
                    assert.ok(attribute.array.every(Number.isFinite));
                }
                const levels = await getModelLodGeometries(geometry);
                for (const [tier, level] of levels.entries()) {
                    assert.equal(level.attributes.color, color);
                    assert.equal(level.attributes.normal, normal);
                    const reduced = level.index;
                    assert.ok(reduced);
                    assert.ok(reduced.array.every((i) => i < position.count));
                    assert.deepEqual(
                        reduced.array.slice(0, fixed),
                        index.array.slice(0, fixed),
                    );
                    const faces = canGenerateModelLod(geometry)
                        ? 8 - tier * 2
                        : 8;
                    assert.equal(reduced.count, fixed + count * faces * 3);
                    const used = new Set(reduced.array);
                    for (
                        let vertex = position.count - count * 9;
                        vertex < position.count;
                        vertex += 9
                    ) {
                        assert.ok(
                            used.has(vertex) &&
                                used.has(vertex + 4) &&
                                used.has(vertex + 8),
                            'root, tip and lit midrib',
                        );
                    }
                }
                generated.dispose();
            }
            assert.deepEqual(source.attributes, before.attributes);
            assert.deepEqual(source.index?.array, before.index?.array);
        }
    });
}
