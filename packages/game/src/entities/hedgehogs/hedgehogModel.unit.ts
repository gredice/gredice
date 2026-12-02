import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import {
    AnimationMixer,
    Box3,
    type BufferGeometry,
    Group,
    Mesh,
    OrthographicCamera,
    Raycaster,
    SphereGeometry,
    Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    getModelLodRadius,
    registerModelLodSource,
} from '../../scene/modelLod/modelLod';
import { trackModelLodGroup } from '../../scene/modelLod/modelLodGraph';
import { getModelLodGeometries } from '../../scene/modelLodGeometries';
import { CameraFrame } from '../../spatial/cameraFrame';
import { cloneHedgehogModel } from './hedgehogModel';

async function model(name: string) {
    const bytes = readFileSync(
        new URL(
            `../../../../../apps/garden/public/assets/models/${name}.glb`,
            import.meta.url,
        ),
    );
    return new GLTFLoader().parseAsync(
        bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
        ),
        '',
    );
}
it('exports readable independent idle/walk/sniff clips within the bounded actor footprint', async () => {
    const gltf = await model('Hedgehog');
    assert.deepEqual(gltf.animations.map((a) => a.name).sort(), [
        'HedgehogIdle',
        'HedgehogSniff',
        'HedgehogWalk',
    ]);
    let triangles = 0,
        meshes = 0;
    gltf.scene.traverse((n) => {
        if (n instanceof Mesh) {
            meshes++;
            triangles +=
                (n.geometry.index?.count ??
                    n.geometry.getAttribute('position').count) / 3;
        }
    });
    assert.equal(meshes, 6);
    assert.equal(triangles, 2208);
    for (const clip of gltf.animations) {
        const root = gltf.scene.clone(true);
        const mixer = new AnimationMixer(root);
        mixer.clipAction(clip).play();
        const snapshots = [];
        for (const t of [0, 0.25, 0.5, 0.75]) {
            mixer.setTime(t);
            root.updateMatrixWorld(true);
            const b = new Box3().setFromObject(root);
            assert.ok(b.min.y >= -0.012, `${clip.name}: ${b.min.y}`);
            assert.ok(
                b.getSize(new Vector3()).x <= 0.25 &&
                    b.getSize(new Vector3()).z <= 0.46 &&
                    b.max.y <= 0.27,
            );
            snapshots.push(
                root
                    .getObjectByName(
                        clip.name === 'HedgehogWalk'
                            ? 'Hedgehog_LegPivot0'
                            : clip.name === 'HedgehogSniff'
                              ? 'Hedgehog_HeadPivot'
                              : 'Hedgehog_BodyPivot',
                    )
                    ?.matrixWorld.elements.join(','),
            );
        }
        assert.ok(
            new Set(snapshots).size > 1,
            `${clip.name} must animate its intended part`,
        );
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
    }
});
it('keeps every visitor at its authored geometry, so LOD never sinks the face details', async () => {
    const gltf = await model('Hedgehog');
    // useGameGLTF registers every model for LOD before Hedgehog.tsx clones it.
    registerModelLodSource(gltf.scene);
    const visitor = cloneHedgehogModel(gltf.scene);
    const authored = new Map<string, BufferGeometry>();
    visitor.traverse((n) => {
        if (n instanceof Mesh) {
            authored.set(n.name, n.geometry);
            assert.equal(getModelLodRadius(n.geometry), undefined, n.name);
            assert.equal(n.castShadow, false);
            assert.notEqual(n.raycast, Mesh.prototype.raycast);
        }
    });
    assert.equal(authored.size, 6);
    // About 50 pixels across: the far tier for a tracked model.
    const camera = new OrthographicCamera(-200, 200, 200, -200, 0.1, 100);
    camera.zoom = 90;
    camera.position.set(5, 5, 5);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    const frame = new CameraFrame().update(camera, { width: 400, height: 400 });
    const tracker = trackModelLodGroup(new Group().add(visitor), () => {});
    tracker.update(frame, 0.13, 1);
    const probe = new SphereGeometry(0.5, 48, 24);
    await getModelLodGeometries(probe);
    tracker.update(frame, 0.13, 1);
    let triangles = 0;
    visitor.traverse((n) => {
        if (n instanceof Mesh) {
            assert.ok(n.geometry === authored.get(n.name), n.name);
            triangles += (n.geometry.index?.count ?? 0) / 3;
        }
    });
    assert.equal(triangles, 2208);
    tracker.dispose();
    probe.dispose();
});
it('keeps the authored shelter corridor open for the hedgehog body', async () => {
    const gltf = await model('HedgehogShelter');
    gltf.scene.updateMatrixWorld(true);
    for (const x of [-0.12, 0, 0.12])
        for (const y of [0.05, 0.14, 0.25]) {
            const ray = new Raycaster(
                new Vector3(x, y, -0.8),
                new Vector3(0, 0, 1),
                0,
                0.95,
            );
            assert.equal(
                ray.intersectObject(gltf.scene, true).length,
                0,
                'The corridor from entrance to interior must be clear of roof and walls',
            );
        }
});
