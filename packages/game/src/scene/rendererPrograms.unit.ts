import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import {
    BoxGeometry,
    DirectionalLight,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    OrthographicCamera,
    Scene,
    ShaderMaterial,
} from 'three';
import { createFakeWebGlRenderer } from './fakeWebGlRenderer.fixture';
import { openHidablePage } from './hidablePage.fixture';
import {
    createProgramRetention,
    linkMeshesAhead,
    linkObjectPrograms,
    RendererProgramRetention,
    readMaterialsOnceLinked,
    readObjectPrograms,
} from './rendererPrograms';

function createScene() {
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 10);
    camera.position.z = 5;
    const scene = new Scene();
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    scene.add(new DirectionalLight(), mesh);
    return { camera, mesh, scene };
}

test('Three deletes a program with its last material and links it again', () => {
    const { renderer, state } = createFakeWebGlRenderer();
    const { camera, mesh, scene } = createScene();
    renderer.render(scene, camera);
    assert.equal(state.linked, 1);

    mesh.material.dispose();
    mesh.material = new MeshStandardMaterial();
    renderer.render(scene, camera);
    assert.deepEqual([state.linked, state.deleted], [2, 1]);
});

test('a retained program serves the next material with the same shader', () => {
    const { renderer, state } = createFakeWebGlRenderer();
    const { camera, mesh, scene } = createScene();
    const retention = createProgramRetention(renderer);
    renderer.render(scene, camera);
    retention.retain();
    retention.retain();
    assert.equal(renderer.info.programs?.[0]?.usedTimes, 2);

    for (let fade = 0; fade < 3; fade++) {
        mesh.material.dispose();
        mesh.material = new MeshStandardMaterial();
        renderer.render(scene, camera);
        retention.retain();
    }
    assert.deepEqual([state.linked, state.deleted], [1, 0]);
    assert.equal(renderer.info.programs?.length, 1);
    assert.equal(renderer.info.programs?.[0]?.usedTimes, 2);
});

test('programs of custom shaders are left to Three, which cannot find them again', () => {
    const { renderer, state } = createFakeWebGlRenderer();
    const { camera, scene } = createScene();
    const retention = createProgramRetention(renderer);
    const createMaterial = () =>
        new ShaderMaterial({
            fragmentShader: 'void main() {}',
            vertexShader: 'void main() {}',
        });
    const custom = new Mesh(new BoxGeometry(), createMaterial());
    scene.add(custom);
    renderer.render(scene, camera);
    retention.retain();
    assert.equal(state.linked, 2);

    custom.material.dispose();
    assert.equal(state.deleted, 1);
    custom.material = createMaterial();
    renderer.render(scene, camera);
    assert.equal(state.linked, 3);
});

test('retention stops at its limit and starts over in a restored context', () => {
    const { renderer, restoreContext, state } = createFakeWebGlRenderer();
    const { camera, mesh, scene } = createScene();
    const second = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    const retention = createProgramRetention(renderer, 1);
    renderer.render(scene, camera);
    retention.retain();
    scene.add(second);
    renderer.render(scene, camera);
    retention.retain();
    assert.deepEqual(
        renderer.info.programs?.map(({ usedTimes }) => usedTimes),
        [2, 1],
    );

    second.removeFromParent();
    restoreContext();
    mesh.material = new MeshStandardMaterial();
    renderer.render(scene, camera);
    retention.retain();
    assert.equal(state.linked, 3);
    assert.deepEqual(
        renderer.info.programs?.map(({ usedTimes }) => usedTimes),
        [2],
    );
});

test('a closing scene frees the programs its materials still use', () => {
    const { renderer, state } = createFakeWebGlRenderer();
    const { camera, mesh, scene } = createScene();
    const retention = createProgramRetention(renderer);
    renderer.render(scene, camera);
    retention.retain();
    retention.release();
    retention.release();
    assert.equal(renderer.info.programs?.[0]?.usedTimes, 1);
    mesh.material.dispose();
    assert.equal(state.deleted, 1);
});

test('programs outlast a hidden page and go with a closed one', async (t) => {
    const { renderer, state } = createFakeWebGlRenderer();
    const page = await openHidablePage(
        t,
        renderer,
        createElement(RendererProgramRetention),
    );
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    page.scene.add(new DirectionalLight(), mesh);
    renderer.render(page.scene, new OrthographicCamera());
    page.drawFrame();
    const { linked } = state;

    // The scene's owners dispose their materials and create them again.
    await page.hide();
    mesh.material.dispose();
    await page.show();
    mesh.material = new MeshStandardMaterial();
    renderer.render(page.scene, new OrthographicCamera());
    page.drawFrame();
    assert.deepEqual([state.linked, state.deleted], [linked, 0]);

    await page.close();
    mesh.material.dispose();
    assert.equal(state.deleted, linked);
});

test('meshes linked ahead ask the driver nothing at their first draw', () => {
    const { renderer, restoreContext, state } = createFakeWebGlRenderer();
    const { camera, scene } = createScene();
    const later = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    const link = () => linkMeshesAhead(renderer, [later], camera, scene);
    state.ready = false;
    assert.deepEqual([link(), link(), state.linked], [false, false, 1]);
    assert.equal(state.read, 0);
    state.ready = true;
    assert.deepEqual([link(), state.read], [true, 1]);

    scene.clear();
    scene.add(new DirectionalLight(), later);
    renderer.render(scene, camera);
    assert.deepEqual([state.linked, state.read], [1, 1]);

    restoreContext();
    assert.deepEqual([link(), state.linked], [true, 2]);
});

test('compiled objects ask the driver nothing at their first draw', async () => {
    const { renderer, state } = createFakeWebGlRenderer();
    const { camera, scene } = createScene();
    await renderer.compileAsync(scene, camera);
    assert.deepEqual([state.linked, state.read], [1, 0]);
    readObjectPrograms(renderer, scene);
    assert.equal(state.read, 1);
    renderer.render(scene, camera);
    assert.deepEqual([state.linked, state.read], [1, 1]);
});

test('programs linked ahead are read once the driver is done', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { renderer, state } = createFakeWebGlRenderer();
    const { camera, mesh, scene } = createScene();
    state.ready = false;
    linkObjectPrograms(renderer, [mesh], camera, scene);
    readMaterialsOnceLinked(renderer, [mesh.material]);
    t.mock.timers.tick(300);
    assert.deepEqual([state.linked, state.read], [1, 0]);

    state.ready = true;
    t.mock.timers.tick(100);
    assert.equal(state.read, 1);
    renderer.render(scene, camera);
    assert.deepEqual([state.linked, state.read], [1, 1]);
});

test('reading ahead stops at a driver that never answers', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { renderer, state } = createFakeWebGlRenderer();
    const { camera, mesh, scene } = createScene();
    state.ready = false;
    linkObjectPrograms(renderer, [mesh], camera, scene);
    readMaterialsOnceLinked(renderer, [mesh.material]);
    // A mocked tick runs a timer that starts the next one only once.
    for (let poll = 0; poll < 50; poll++) t.mock.timers.tick(100);
    state.ready = true;
    t.mock.timers.tick(100);
    assert.equal(state.read, 0);
});

test('without parallel links nothing is read ahead', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { renderer, state } = createFakeWebGlRenderer({
        parallelCompile: false,
    });
    const { camera, mesh, scene } = createScene();
    linkObjectPrograms(renderer, [mesh], camera, scene);
    readMaterialsOnceLinked(renderer, [mesh.material]);
    t.mock.timers.tick(1_000);
    assert.deepEqual([state.linked, state.read], [1, 0]);
});
