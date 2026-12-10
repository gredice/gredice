import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    BoxGeometry,
    Color,
    DirectionalLight,
    Fog,
    FogExp2,
    Group,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshStandardMaterial,
    Scene,
    Texture,
    Vector3,
} from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { createOpaquePreviewScene } from './opaquePreviewScene';

void test('opaque controls borrow the same indexed geometry and copy instance transforms', () => {
    const source = new Scene();
    const geometry = new BoxGeometry();
    const map = new Texture();
    const material = new MeshStandardMaterial({ map });
    const group = new Group();
    group.position.x = 5;
    source.add(group);
    const instances = new InstancedMesh(geometry, material, 2);
    instances.name = 'StaticRenderPacket:grass';
    instances.castShadow = true;
    instances.receiveShadow = true;
    instances.setMatrixAt(1, new Matrix4().makeTranslation(3, 0, 0));
    group.add(instances);
    const lifted = new Mesh(geometry, material);
    lifted.name = 'BlockInstances:TerrainRim:lifted';
    group.add(lifted);
    const water = new Mesh(
        geometry,
        new MeshStandardMaterial({ transparent: true }),
    );
    water.name = 'MergedBlockChunk:water';
    group.add(water);
    const sun = new DirectionalLight();
    sun.castShadow = true;
    source.add(sun, sun.target);

    const webgl = createOpaquePreviewScene(source, 'webgl');
    const webgpu = createOpaquePreviewScene(source, 'webgpu');
    assert.deepEqual(webgl.stats, webgpu.stats);
    assert.equal(webgpu.meshCount, 1);
    assert.equal(webgpu.stats.texturedMeshes, 1);
    const mesh = webgpu.scene.getObjectByName(instances.name);
    assert.ok(mesh instanceof InstancedMesh);
    assert.equal(mesh.geometry, geometry);
    assert.ok(mesh.material instanceof MeshStandardNodeMaterial);
    assert.equal(mesh.material.map, map);
    assert.notEqual(mesh.instanceMatrix, instances.instanceMatrix);
    const matrix = new Matrix4();
    mesh.getMatrixAt(1, matrix);
    assert.equal(matrix.elements[12], 3);
    assert.equal(mesh.matrix.elements[12], 5);
    assert.equal(mesh.castShadow, true);
    assert.equal(mesh.receiveShadow, true);

    const light = webgpu.scene.children.find(
        (child) => child instanceof DirectionalLight,
    );
    assert.ok(light instanceof DirectionalLight);
    assert.notEqual(light.shadow, sun.shadow);
    assert.equal(light.shadow.autoUpdate, false);
    light.shadow.needsUpdate = false;
    sun.target.position.set(1, 2, 3);
    webgpu.update();
    assert.deepEqual(light.target.position, new Vector3(1, 2, 3));
    assert.equal(light.shadow.needsUpdate, true);

    const disposed: string[] = [];
    material.addEventListener('dispose', () => {
        disposed.push('material');
    });
    geometry.addEventListener('dispose', () => {
        disposed.push('geometry');
    });
    webgpu.dispose();
    webgl.dispose();
    assert.deepEqual(disposed, []);
});

void test('inline display output follows WebGL clear and fog colours without mutating the source scene', () => {
    const source = new Scene();
    const sky = new Color('#4895af');
    source.background = sky;
    const fog = new Fog('#95ba5b', 4, 20);
    source.fog = fog;
    const native = createOpaquePreviewScene(source, 'webgpu', true);
    native.update();
    assert.deepEqual(
        native.scene.background,
        new Color().copyLinearToSRGB(sky),
    );
    assert.notEqual(native.scene.background, sky);
    assert.ok(native.scene.fog instanceof Fog);
    assert.notEqual(native.scene.fog, fog);
    assert.deepEqual(
        native.scene.fog.color,
        new Color().copyLinearToSRGB(fog.color),
    );
    fog.near = 7;
    fog.far = 40;
    native.update();
    assert.equal(native.scene.fog.near, 7);
    assert.equal(native.scene.fog.far, 40);
    source.fog = new FogExp2('#123456', 0.1);
    native.update();
    const readFog = (scene: Scene) => scene.fog;
    const exponential = readFog(native.scene);
    assert.ok(exponential instanceof FogExp2);
    assert.equal(exponential.density, 0.1);
    source.fog = null;
    source.background = null;
    native.update();
    assert.equal(native.scene.fog, null);
    assert.equal(native.scene.background, null);
    native.dispose();
});
