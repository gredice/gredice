import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    BoxGeometry,
    Group,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshStandardMaterial,
    PlaneGeometry,
    Scene,
    ShaderMaterial,
} from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { ActorGroundingShadowRegistry } from '../../entities/animals/actorGroundingShadowRegistry';
import { createModelLodFadeMaterial } from '../modelLod/modelLodFade';
import { createOpaquePreviewLighting } from './opaquePreviewLighting';
import { createPreviewFauna } from './previewFauna';
import {
    previewActorMeshes,
    registerPreviewFauna,
} from './previewFaunaSources';

void test('late actor mounts keep authored palettes, articulated poses, culling feedback and parent visibility', () => {
    const source = new Scene();
    const target = new Scene();
    const fauna = createPreviewFauna(
        source,
        target,
        createOpaquePreviewLighting(),
    );
    fauna.update();
    assert.equal(target.children.length, 0);
    const actor = new Group();
    const wing = new Mesh(
        new BoxGeometry(),
        new MeshStandardMaterial({ color: '#b04a8e' }),
    );
    actor.add(wing);
    const pivot = new Group();
    source.add(pivot);
    pivot.add(actor);
    wing.name = 'Butterfly_WingFore_L';
    wing.receiveShadow = true;
    let renders = 0;
    wing.onBeforeRender = () => {
        renders++;
    };
    const unmount = registerPreviewFauna(source, {
        kind: 'actor',
        meshes: previewActorMeshes(actor),
        id: 'Butterfly/1',
    });
    pivot.position.x = 2;
    wing.rotation.z = 0.4;
    source.updateMatrixWorld();
    assert.equal(fauna.update(), false);
    const projected = target.getObjectByName(wing.name);
    assert.ok(projected instanceof Mesh);
    assert.equal(projected.userData.gardenPreviewActor, 'Butterfly/1');
    assert.ok(projected.material instanceof MeshStandardNodeMaterial);
    assert.equal(
        projected.material.color.getHex(),
        wing.material.color.getHex(),
    );
    assert.equal(projected.receiveShadow, true);
    assert.ok(projected.matrix.equals(wing.matrixWorld));
    Reflect.apply(projected.onBeforeRender, projected, []);
    assert.equal(renders, 1);
    const lod = new BoxGeometry(0.5, 0.5, 0.5);
    wing.geometry = lod;
    actor.position.y = 1;
    pivot.visible = false;
    source.updateMatrixWorld();
    fauna.update();
    assert.equal(projected.geometry, lod);
    assert.ok(projected.matrix.equals(wing.matrixWorld));
    assert.equal(projected.visible, false);
    pivot.visible = true;
    fauna.update();
    assert.equal(projected.visible, true);
    const disposed: string[] = [];
    projected.material.addEventListener('dispose', () =>
        disposed.push('native'),
    );
    wing.material.addEventListener('dispose', () => disposed.push('source'));
    lod.addEventListener('dispose', () => disposed.push('geometry'));
    unmount();
    fauna.update();
    fauna.dispose();
    assert.equal(target.children.length, 0);
    assert.deepEqual(disposed, ['native']);
});

void test('both preview renderers compact the same live visible actor shadow slots', () => {
    const source = new Scene();
    const registry = new ActorGroundingShadowRegistry(4);
    const root = new InstancedMesh(
        new PlaneGeometry(2, 2),
        new ShaderMaterial(),
        4,
    );
    root.name = 'ActorGroundingShadows';
    root.renderOrder = 1;
    source.add(root);
    const removeBatch = registerPreviewFauna(source, {
        kind: 'shadows',
        root,
        registry,
    });
    registry.register({
        id: 'other',
        kind: 'actor',
        species: 'avatar',
        primaryCasterCount: 0,
    });
    const bird = registry.register({
        id: 'bird:1',
        kind: 'actor',
        species: 'bird',
        primaryCasterCount: 0,
    });
    registry.register({
        id: 'butterfly:2',
        kind: 'actor',
        species: 'butterfly',
        primaryCasterCount: 0,
    });
    const matrix = new Matrix4()
        .makeScale(0.2, 0.3, 0.4)
        .setPosition(5, 0.01, 7);
    root.setMatrixAt(1, matrix);
    root.setMatrixAt(2, new Matrix4().makeScale(0, 0, 0));
    root.count = 3;
    root.instanceMatrix.needsUpdate = true;
    const targets = [new Scene(), new Scene()];
    const projections = targets.map((target, i) =>
        createPreviewFauna(
            source,
            target,
            i === 1 ? createOpaquePreviewLighting() : undefined,
        ),
    );
    for (const [i, projection] of projections.entries()) {
        projection.update();
        const projected = targets[i].getObjectByName(root.name);
        assert.ok(projected instanceof InstancedMesh);
        assert.equal(projected.userData.gardenPreviewGrounding, true);
        assert.equal(projected.count, 1);
        assert.equal(projected.visible, true);
        assert.equal(projected.renderOrder, 1);
        root.getMatrixAt(1, matrix);
        const actual = new Matrix4();
        projected.getMatrixAt(0, actual);
        assert.ok(actual.equals(matrix));
        if (i === 1) {
            assert.equal(projected.material.depthWrite, false);
            assert.equal(
                projected.material.forceSinglePass,
                root.material.forceSinglePass,
            );
            assert.equal(
                projected.geometry.getAttribute('groundingOpacity').getX(0),
                matrix.elements[5],
            );
        } else {
            assert.equal(projected.material, root.material);
        }
    }
    bird.unregister();
    for (const [i, projection] of projections.entries()) {
        projection.update();
        assert.equal(targets[i].getObjectByName(root.name)?.visible, false);
    }
    removeBatch();
    for (const [i, projection] of projections.entries()) {
        projection.update();
        assert.equal(targets[i].children.length, 0);
        projection.dispose();
    }
});

void test('actor projection starting in a crossfade follows resolved LODs and permanent material changes', () => {
    const source = new Scene();
    const target = new Scene();
    const artist = new MeshStandardMaterial({ color: '#b5c3c0' });
    const body: Mesh = new Mesh(new BoxGeometry(), artist);
    source.add(body);
    const meshes = previewActorMeshes(body);
    const progress = { value: 0.1 };
    const outgoing = createModelLodFadeMaterial(artist, false, progress);
    const incoming = new Mesh(
        new BoxGeometry(),
        createModelLodFadeMaterial(artist, true, progress),
    );
    body.add(incoming);
    body.material = outgoing;
    registerPreviewFauna(source, { kind: 'actor', meshes, id: 'Bird/1' });
    const projection = createPreviewFauna(source, target);
    projection.update();
    assert.equal(target.children.length, 1);
    const draw = target.children[0];
    assert.ok(draw instanceof Mesh);
    assert.equal(draw.material, artist);
    progress.value = 1;
    body.remove(incoming);
    body.geometry = incoming.geometry;
    body.material = artist;
    outgoing.dispose();
    incoming.material.dispose();
    projection.update();
    assert.equal(draw.geometry, incoming.geometry);
    assert.equal(draw.material, artist);
    body.material = new MeshStandardMaterial({ color: '#ff0033' });
    projection.update();
    assert.equal(draw.material, body.material);
    projection.dispose();
});
