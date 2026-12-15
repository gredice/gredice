import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { meshBufferTransferables } from '../scene/compiler/meshBuffers';
import { GameAssetLoadScheduler } from '../scene/resources/gameAssetLoadScheduler';
import { packGridModel, unpackGridModel } from './entityGridModel';
import { EntityGridStream } from './entityGridStream';

test('nearby assets load first and cached completions share the next frame', async () => {
    const frames: (() => void)[] = [];
    const stream = new EntityGridStream(
        ['Bucket', 'Raised_Bed', 'Tree'].map((name, index) => ({
            position: new Vector3(index - 1, 0, 0),
            blocks: [{ id: name, name, rotation: 0 }],
        })),
        (callback) => frames.push(callback),
    );
    assert.ok(stream.canMount('Block_Water'));
    assert.ok(!stream.canMount('Raised_Bed'));
    let notifications = 0;
    const unsubscribe = stream.subscribe(() => notifications++);
    const started: string[] = [];
    const scheduler = new GameAssetLoadScheduler<
        'Bucket' | 'RaisedBed' | 'Seed'
    >({
        concurrency: 2,
        isLoaded: stream.has,
        compare: stream.compare,
        load: (name) => {
            started.push(name);
            return stream.release(name);
        },
        requestIdle: () => 0,
        cancelIdle: () => {},
    });
    try {
        scheduler.setPlan([
            { name: 'Bucket', priority: 'current' },
            { name: 'Seed', priority: 'current' },
            { name: 'RaisedBed', priority: 'current' },
        ]);
        assert.deepEqual(started, ['RaisedBed', 'Seed']);
        assert.ok(!stream.canMount('Raised_Bed'));
        assert.equal(frames.length, 1);
        frames.shift()?.();
        await Promise.resolve();
        assert.equal(notifications, 1);
        assert.ok(stream.canMount('Raised_Bed'));
        assert.equal(started[2], 'Bucket');
        assert.ok(!stream.canMount('Bucket'));
    } finally {
        scheduler.dispose();
        unsubscribe();
        frames.shift()?.();
    }
});

test('a transferred catalog model preserves geometry, names, transforms and linear material colors', async () => {
    const bytes = readFileSync(
        new URL(
            '../../../../apps/garden/public/assets/models/ChestnutRoastingCart.glb',
            import.meta.url,
        ),
    );
    const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        '',
    );
    const packet = packGridModel(scene);
    const transfer = [
        ...new Set(
            [...packet.geometry.values()].flatMap(meshBufferTransferables),
        ),
    ];
    assert.ok(transfer.length);
    const before = scene.getObjectByName('ChestnutRoastingCart_Cart');
    assert.ok(before instanceof Mesh);
    const positions = before.geometry.attributes.position.array.slice();
    const restored = unpackGridModel(structuredClone(packet, { transfer }));
    const cart = restored.getObjectByName('ChestnutRoastingCart_Cart');
    assert.ok(cart instanceof Mesh);
    assert.deepEqual(cart.geometry.attributes.position.array, positions);
    assert.deepEqual(cart.material.color, before.material.color);
    assert.equal(cart.material.name, before.material.name);
    assert.deepEqual(cart.matrixWorld, before.matrixWorld);
});
