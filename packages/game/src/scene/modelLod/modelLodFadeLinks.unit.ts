import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    type BufferGeometry,
    Group,
    Mesh,
    MeshBasicMaterial,
    PerspectiveCamera,
    SphereGeometry,
} from 'three';
import { CameraFrame } from '../../spatial/cameraFrame';
import { getModelLodGeometries } from '../modelLodGeometries';
import { registerModelLodSource } from './modelLod';
import { type ModelLodFadeLink, ModelLodFadeLinks } from './modelLodFadeLinks';
import { trackModelLodGroup } from './modelLodGraph';

test('links queued fades in one call and gives up on a slow driver', () => {
    let now = 0;
    let linked = false;
    const calls: (readonly Mesh[])[] = [];
    const links = new ModelLodFadeLinks(
        (meshes) => calls.push(meshes),
        () => linked,
        () => now,
    );
    const first = new Mesh();
    const second = new Mesh();
    const readFirst = links.add(first);
    const readSecond = links.add(second);
    linked = true;
    // Nothing has linked before the flush, whatever the driver reports.
    assert.equal(readFirst(), 'linking');
    linked = false;
    links.flush();
    links.flush();
    assert.deepEqual(calls, [[first, second]]);
    assert.equal(readFirst(), 'linking');
    now = 499;
    assert.equal(readSecond(), 'linking');
    now = 500;
    assert.equal(readSecond(), 'late');
    linked = true;
    assert.equal(readFirst(), 'linked');
});

test('a model keeps its displayed level until the programs of its fade are linked', async () => {
    const material = new MeshBasicMaterial();
    const source = new SphereGeometry(0.5, 48, 24);
    const mesh = new Mesh<BufferGeometry, MeshBasicMaterial>(source, material);
    registerModelLodSource(mesh);
    const tracker = trackModelLodGroup(new Group().add(mesh), () => {});
    const camera = new PerspectiveCamera(60, 1, 0.1, 200);
    camera.position.z = 3;
    const viewport = { width: 400, height: 400 };
    const frame = new CameraFrame().update(camera, viewport);
    let status: ReturnType<ModelLodFadeLink> = 'linking';
    const linked: Mesh[] = [];
    const update = (z: number, options = {}) => {
        mesh.position.z = z;
        return tracker.update(frame, 0.05, 1, undefined, undefined, {
            admit: () => true,
            advancing: false,
            link: (fade) => {
                linked.push(fade);
                return () => status;
            },
            ...options,
        });
    };
    update(-20);
    const [, , far] = await getModelLodGeometries(source);

    assert.equal(update(-20), true);
    assert.equal(linked.length, 1);
    assert.equal(linked[0]?.geometry, far);
    assert.equal(update(-20), true);
    assert.equal(mesh.material, material);
    assert.equal(mesh.children.length, 0);

    status = 'linked';
    assert.equal(update(-20), true);
    assert.notEqual(mesh.material, material);
    assert.deepEqual(mesh.children, [linked[0]]);
    update(-20, { advancing: true });
    for (let step = 0; step < 4; step++) update(-20, { advancing: true });
    assert.equal(mesh.geometry, far);
    assert.equal(mesh.material, material);

    // The camera turns back while the driver still links.
    status = 'linking';
    assert.equal(update(1.5), true);
    assert.equal(update(-20), false);
    assert.equal(mesh.geometry, far);
    assert.equal(mesh.material, material);

    assert.equal(update(1.5), true);
    status = 'late';
    assert.equal(update(1.5), false);
    assert.equal(mesh.geometry, source);
    assert.equal(mesh.material, material);
    assert.equal(mesh.children.length, 0);

    // Under the loading cover a level needs no fade and no fade program.
    const links = linked.length;
    assert.equal(update(-20, { covered: true }), false);
    assert.equal(mesh.geometry, far);
    assert.equal(linked.length, links);
    tracker.dispose();
    source.dispose();
    material.dispose();
});
