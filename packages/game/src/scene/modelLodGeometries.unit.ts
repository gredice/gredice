import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
    BoxGeometry,
    BufferAttribute,
    type BufferGeometry,
    DynamicDrawUsage,
    Mesh,
    PlaneGeometry,
    SphereGeometry,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { registerModelLodSource } from './modelLod/modelLod';
import {
    canGenerateModelLod,
    getModelLodGeometries,
    getRenderedModelLodLevel,
    joinGeometryIndices,
    registerMergedModelLod,
} from './modelLodGeometries';

function triangleCount(geometry: BufferGeometry) {
    return (geometry.index?.count ?? geometry.attributes.position.count) / 3;
}

test('the exported seasonal maple gets two smaller tiers without changing its vertices or the authored topology', async () => {
    const bytes = await readFile(
        new URL(
            '../../../../apps/garden/public/assets/models/SeasonalMaple.glb',
            import.meta.url,
        ),
    );
    const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        '',
    );
    const originals: BufferGeometry[] = [];
    scene.traverse((node) => {
        if (node instanceof Mesh) originals.push(node.geometry);
    });
    const totals = [0, 0, 0];
    for (const original of originals) {
        const originalIndex = original.index?.array.slice();
        const levels = await getModelLodGeometries(original);
        assert.equal(levels[0], original);
        for (const [i, level] of levels.entries()) {
            totals[i] += triangleCount(level);
            assert.equal(
                getRenderedModelLodLevel(level),
                levels.indexOf(level),
            );
            assert.deepEqual(
                Object.keys(level.attributes),
                Object.keys(original.attributes),
            );
            for (const name of Object.keys(original.attributes)) {
                assert.equal(level.attributes[name], original.attributes[name]);
            }
            assert.ok(
                level.index?.array.every(
                    (index) => index < original.attributes.position.count,
                ),
            );
        }
        assert.deepEqual(original.index?.array, originalIndex);
        original.dispose();
    }
    assert.ok(totals[0] > 0);
    assert.ok(totals[1] < totals[0] * 0.65);
    assert.ok(totals[2] < totals[1] * 0.65);
});

test('both indexed and unindexed material groups keep their own faces and shared source buffers', async () => {
    const box = new BoxGeometry(1, 1, 1, 8, 8, 8);
    for (const source of [box, box.toNonIndexed()]) {
        const levels = await getModelLodGeometries(source);
        for (const geometry of levels.slice(1)) {
            assert.ok(triangleCount(geometry) < triangleCount(source));
            assert.equal(geometry.groups.length, 6);
            const indices = geometry.index?.array;
            assert.ok(indices);
            for (const [i, group] of geometry.groups.entries()) {
                const original = source.groups[i];
                const originalIndices = new Set<number>();
                for (
                    let j = original.start;
                    j < original.start + original.count;
                    j++
                )
                    originalIndices.add(source.index?.getX(j) ?? j);
                assert.equal(group.materialIndex, original.materialIndex);
                assert.ok(group.count >= 6);
                assert.ok(
                    indices
                        .slice(group.start, group.start + group.count)
                        .every((index) => originalIndices.has(index)),
                );
            }
        }
        source.dispose();
    }
});

test('requests share the work and disposing the source releases every reduced geometry exactly once', async () => {
    const sphere = new SphereGeometry(1, 32, 24);
    const pending = getModelLodGeometries(sphere);
    assert.equal(getModelLodGeometries(sphere), pending);
    const [near, medium, far] = await pending;
    assert.notEqual(near, medium);
    assert.notEqual(medium, far);
    let disposed = 0;
    for (const geometry of [medium, far])
        geometry.addEventListener('dispose', () => disposed++);
    sphere.dispose();
    sphere.dispose();
    assert.equal(disposed, 2);

    const next = getModelLodGeometries(sphere);
    assert.notEqual(next, pending);
    sphere.dispose();
    assert.deepEqual(await next, [sphere, sphere, sphere]);
});

test('overlapping or incomplete groups retain their authored topology', async () => {
    for (const [start, count] of [
        [0, 96],
        [96, 96],
        [12, 96],
        [0, 95],
    ]) {
        const source = new SphereGeometry(1, 32, 16);
        source.addGroup(0, 96, 0);
        source.addGroup(start, count, 1);
        assert.deepEqual(await getModelLodGeometries(source), [
            source,
            source,
            source,
        ]);
        source.dispose();
    }
});

test('small, deforming, dynamic and partially drawn geometry uses the authored mesh', async () => {
    const box = new BoxGeometry();
    const dynamic = new SphereGeometry();
    assert.ok(dynamic.attributes.position instanceof BufferAttribute);
    dynamic.attributes.position.setUsage(DynamicDrawUsage);
    const cropped = new SphereGeometry();
    cropped.setDrawRange(3, 60);
    const morph = new SphereGeometry();
    morph.morphAttributes.position = [morph.attributes.position];
    for (const geometry of [box, dynamic, cropped, morph]) {
        assert.equal(canGenerateModelLod(geometry), false);
        assert.deepEqual(await getModelLodGeometries(geometry), [
            geometry,
            geometry,
            geometry,
        ]);
    }
});

test('a merged model joins the tiers of its parts and keeps the smallest as authored', async () => {
    const body = new SphereGeometry(1, 32, 24);
    const glint = new PlaneGeometry(0.1, 0.1, 5, 6);
    const detail = new SphereGeometry(0.1, 32, 24);
    for (const geometry of [body, glint])
        registerModelLodSource(new Mesh(geometry));
    const parts = [body, glint, detail];
    const merged = mergeGeometries(parts);
    registerMergedModelLod(merged, parts);
    const levels = await getModelLodGeometries(merged);
    const bodyLevels = await getModelLodGeometries(body);
    const [, , farGlint] = await getModelLodGeometries(glint);
    assert.ok(triangleCount(farGlint) < triangleCount(glint));
    assert.equal(levels[0], merged);
    for (const tier of [1, 2] as const) {
        assert.deepEqual(
            levels[tier].index?.array,
            joinGeometryIndices([bodyLevels[tier], glint, detail]),
        );
        assert.equal(getRenderedModelLodLevel(levels[tier]), tier);
        assert.equal(
            levels[tier].attributes.position,
            merged.attributes.position,
        );
        assert.ok(
            triangleCount(levels[tier]) < triangleCount(levels[tier - 1]),
        );
    }
    let disposed = 0;
    for (const level of levels.slice(1))
        level.addEventListener('dispose', () => disposed++);
    merged.dispose();
    assert.equal(disposed, 2);
    // Only authored details: nothing to switch to.
    const details = mergeGeometries([detail, glint]);
    registerMergedModelLod(details, [detail, glint]);
    assert.deepEqual(await getModelLodGeometries(details), [
        details,
        details,
        details,
    ]);
    for (const geometry of [...parts, details]) geometry.dispose();
});
