import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import {
    AnimationMixer,
    Box3,
    BoxGeometry,
    DoubleSide,
    Float32BufferAttribute,
    Group,
    type Intersection,
    Mesh,
    MeshStandardMaterial,
    type Object3D,
    OrthographicCamera,
    Raycaster,
    Scene,
    ShaderLib,
    SkinnedMesh,
    Texture,
    Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GameAssetName } from '../../data/models';
import { createFakeWebGlRenderer } from '../../scene/fakeWebGlRenderer.fixture';
import {
    getModelLodRadius,
    registerModelLodSource,
} from '../../scene/modelLod/modelLod';
import { modelLodProfiles } from '../../scene/modelLod/modelLodProfiles';
import { buildGameGLTFGraph } from '../../scene/resources/gameGLTFResources';
import { butterflyWingVariants } from '../butterflies/butterflyBehavior';
import { cloneButterflyModel } from '../butterflies/butterflyModel';
import { configureFaunaActorCulling } from './faunaActorCulling';
import { acquireRigidFaunaSkin } from './rigidFaunaSkin';

function rig() {
    const root = new Group();
    const body = new Group();
    const wing = new Group();
    const geometry = new BoxGeometry(0.6, 0.5, 0.4);
    geometry.clearGroups();
    function part(color: string, roughness: number, x: number) {
        const mesh = new Mesh(
            geometry,
            new MeshStandardMaterial({ color, roughness }),
        );
        mesh.position.x = x;
        return mesh;
    }
    const shell = part('#ff0000', 0.25, -0.5);
    const spot = part('#0000ff', 0.75, 0.5);
    const feather = part('#00ff00', 0.5, 1.5);
    body.add(shell, spot);
    wing.add(feather);
    root.add(body, wing);
    return { root, body, wing, shell, spot, feather, geometry };
}

function mergeParts(
    t: TestContext,
    root: Object3D,
    source = root,
    markRendered = () => {},
    renderer: Parameters<typeof acquireRigidFaunaSkin>[2] = {
        initTexture: () => {},
    },
) {
    const lease = acquireRigidFaunaSkin(root, source, renderer, markRendered);
    t.after(lease.release);
    return lease;
}

function meshesOf(root: Object3D) {
    const meshes: Mesh[] = [];
    root.traverse((object) => {
        if (object instanceof Mesh) meshes.push(object);
    });
    return meshes;
}

/** World position of every drawn corner, for a part or for a posed skin. */
function drawnCorners(mesh: Mesh) {
    if (mesh instanceof SkinnedMesh) mesh.skeleton.update();
    const { index, attributes } = mesh.geometry;
    return Array.from(
        { length: index?.count ?? attributes.position.count },
        (_, i) =>
            mesh
                .getVertexPosition(index?.getX(i) ?? i, new Vector3())
                .applyMatrix4(mesh.matrixWorld),
    );
}

function assertSameCorners(actual: Vector3[], expected: Vector3[]) {
    assert.equal(actual.length, expected.length);
    const furthest = Math.max(
        ...actual.map((corner, i) => corner.distanceTo(expected[i])),
    );
    assert.ok(furthest < 1e-6, `${furthest} from the authored part`);
}

async function loadActorGLTF(asset: GameAssetName) {
    const bytes = await readFile(
        path.resolve(
            process.cwd(),
            `../../apps/garden/public/assets/models/${asset}.glb`,
        ),
    );
    const gltf = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        '',
    );
    buildGameGLTFGraph(gltf.scene);
    registerModelLodSource(gltf.scene, modelLodProfiles[asset]);
    return gltf;
}

for (const asset of [
    'Bat',
    'Bee',
    'BirdSmall',
    'Cat',
    'Chicken',
    'Cow',
    'Dog',
    'Frog',
    'Goat',
    'Horse',
    'Ladybug',
    'Piglet',
    'Rabbit',
    'Sheep',
    'Squirrel',
] satisfies GameAssetName[]) {
    test(`${asset} draws all its parts as one skin that follows every pose`, async (t) => {
        const { scene, animations } = await loadActorGLTF(asset);
        const model = scene.clone(true);
        const nodes: Object3D[] = [];
        model.traverse((object) => {
            if (object !== model) nodes.push(object);
        });
        const parts = meshesOf(model);
        const { skins, release } = mergeParts(t, model, scene);
        const [skin] = skins;
        assert.equal(skins.length, 1);
        assert.ok(parts.every((mesh) => !mesh.visible));
        assert.ok(getModelLodRadius(skin.geometry));

        // Every clip stays well inside the sphere that decides on culling.
        const { boundingSphere } = skin;
        assert.ok(boundingSphere);
        const mixer = new AnimationMixer(model);
        for (const clip of animations) {
            const action = mixer.clipAction(clip).play();
            for (const progress of [0, 0.2, 0.4, 0.6, 0.8]) {
                mixer.setTime(clip.duration * progress);
                model.updateMatrixWorld(true);
                for (const corner of drawnCorners(skin))
                    assert.ok(
                        corner.distanceTo(boundingSphere.center) <
                            boundingSphere.radius * 0.7,
                        clip.name,
                    );
            }
            action.stop();
        }

        for (const [i, node] of nodes.entries()) {
            node.position.x += Math.sin(i) * 0.1;
            node.rotation.set(Math.sin(i * 2), Math.sin(i * 3), Math.sin(i));
            node.scale.set(
                1 + Math.sin(i) * 0.4,
                1 + Math.sin(i * 2) * 0.4,
                1 + Math.sin(i * 3) * 0.4,
            );
        }
        model.position.set(12, 0.4, -31);
        model.scale.setScalar(0.4);
        model.updateMatrixWorld(true);
        assertSameCorners(drawnCorners(skin), parts.flatMap(drawnCorners));

        release();
        assert.ok(parts.every((mesh) => mesh.visible));
        assert.deepEqual(meshesOf(model), parts);
    });
}

test('a butterfly keeps its unshadowed wings apart and its hidden markings hidden', async (t) => {
    const { scene: source } = await loadActorGLTF('Butterfly');
    for (const variant of butterflyWingVariants) {
        const { scene } = cloneButterflyModel(source, variant);
        const shown = meshesOf(scene).filter((mesh) => mesh.visible);
        const { skins, release } = mergeParts(t, scene, source);
        assert.equal(skins.length, 2);
        scene.updateMatrixWorld(true);
        for (const skin of skins)
            assertSameCorners(
                drawnCorners(skin),
                shown
                    .filter((mesh) => mesh.receiveShadow === skin.receiveShadow)
                    .flatMap(drawnCorners),
            );
        release();
        assert.deepEqual(
            meshesOf(scene).filter((mesh) => mesh.visible),
            shown,
        );
    }
});

test('an actor that appears at scale zero is merged like any other', (t) => {
    const { root, shell, spot, feather } = rig();
    const actor = new Group().add(root);
    actor.scale.setScalar(0);
    const { skins } = mergeParts(t, root);
    assert.equal(skins.length, 1);
    actor.scale.setScalar(0.3);
    actor.updateMatrixWorld(true);
    assertSameCorners(
        drawnCorners(skins[0]),
        [shell, spot, feather].flatMap(drawnCorners),
    );
});

test('each part keeps its own colour, roughness and metalness', (t) => {
    const { root, shell, spot, feather, geometry } = rig();
    spot.material.metalness = 0.5;
    const { skins } = mergeParts(t, root);
    const { color, faunaFinish } = skins[0].geometry.attributes;
    for (const [i, { material }] of [shell, spot, feather].entries()) {
        const vertex = i * geometry.attributes.position.count;
        assert.deepEqual(
            [color.getX(vertex), color.getY(vertex), color.getZ(vertex)],
            material.color.toArray(),
        );
        assert.equal(faunaFinish.getX(vertex), material.roughness);
        assert.equal(faunaFinish.getY(vertex), material.metalness);
    }
});

test('the skin shader reaches every chunk it replaces', (t) => {
    const { skins } = mergeParts(t, rig().root);
    const { material } = skins[0];
    assert.ok(material instanceof MeshStandardMaterial);
    const shader = {
        fragmentShader: ShaderLib.standard.fragmentShader,
        uniforms: {},
        vertexShader: ShaderLib.standard.vertexShader,
    };
    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
    assert.doesNotMatch(
        shader.vertexShader,
        /#include <(skinbase|skinnormal|skinning)_vertex>/,
    );
    assert.match(shader.vertexShader, /transformed = \( faunaPart/);
    assert.match(shader.vertexShader, /vFaunaFinish = faunaFinish/);
    assert.match(shader.fragmentShader, /roughnessFactor = vFaunaFinish.x/);
    assert.match(shader.fragmentShader, /metalnessFactor = vFaunaFinish.y/);
});

test('hiding a pivot hides only its parts', (t) => {
    const { root, body, wing, shell, spot, feather, geometry } = rig();
    const { skins } = mergeParts(t, root);
    const authored = () => [shell, spot, feather].flatMap(drawnCorners);
    root.position.set(3, 1, -2);
    wing.visible = false;
    root.updateMatrixWorld(true);
    const corners = drawnCorners(skins[0]);
    const count = geometry.index?.count ?? 0;
    assertSameCorners(
        corners.slice(0, count * 2),
        authored().slice(0, count * 2),
    );
    assert.ok(
        corners
            .slice(count * 2)
            .every((corner) => corner.equals(root.position)),
    );
    wing.visible = true;
    body.rotation.y = 0.4;
    root.updateMatrixWorld(true);
    assertSameCorners(drawnCorners(skins[0]), authored());
});

test('a frame sends every pose to the GPU before it draws anything', (t) => {
    const { renderer } = createFakeWebGlRenderer();
    const scene = new Scene();
    for (const x of [-2, 2]) {
        const { root } = rig();
        root.position.x = x;
        scene.add(root);
        mergeParts(t, root, root, undefined, renderer);
    }
    const camera = new OrthographicCamera(-4, 4, 4, -4, -4, 4);
    renderer.render(scene, camera);
    const calls: string[] = [];
    for (const name of ['clear', 'drawElements', 'texSubImage2D'])
        Reflect.set(renderer.getContext(), name, () => calls.push(name));
    renderer.render(scene, camera);
    assert.deepEqual(calls, [
        'texSubImage2D',
        'texSubImage2D',
        'clear',
        'drawElements',
        'drawElements',
    ]);
});

test('live actors of one model share a geometry and a material that only their skins own', (t) => {
    const { root, shell, geometry } = rig();
    const twin = root.clone(true);
    const dyed = root.clone(true);
    const [dyedShell] = meshesOf(dyed);
    const dye = shell.material.clone();
    dye.color.set('#ffffff');
    dyedShell.material = dye;
    let borrowed = 0;
    geometry.addEventListener('dispose', () => borrowed++);
    shell.material.addEventListener('dispose', () => borrowed++);
    const leases = [root, twin, dyed].map((actor) =>
        mergeParts(t, actor, root),
    );
    const [first, second, third] = leases.map(({ skins }) => skins[0]);
    assert.equal(first.geometry, second.geometry);
    assert.notEqual(first.geometry, third.geometry);
    assert.equal(first.material, second.material);
    assert.equal(first.material, third.material);
    assert.notEqual(first.skeleton, second.skeleton);
    assert.ok(!Array.isArray(first.material));
    const disposed: string[] = [];
    first.geometry.addEventListener('dispose', () => disposed.push('shape'));
    first.material.addEventListener('dispose', () => disposed.push('surface'));
    leases[0].release();
    leases[0].release();
    assert.deepEqual(disposed, []);
    leases[1].release();
    assert.deepEqual(disposed, ['shape']);
    leases[2].release();
    assert.deepEqual(disposed, ['shape', 'surface']);
    assert.equal(borrowed, 0);
});

test('the pointer hits the same parts at the same places', (t) => {
    const { root, wing, shell } = rig();
    const rays = [-0.5, 0.45, 1.6, 4].map(
        (x) => new Raycaster(new Vector3(x, 0.05, 5), new Vector3(0, 0, -1)),
    );
    const cast = () => {
        root.updateMatrixWorld(true);
        return rays.map((ray) =>
            ray
                .intersectObject(root, true)
                .map(({ object, distance, uv, faceIndex }) => ({
                    part: object.uuid,
                    distance,
                    uv,
                    faceIndex,
                })),
        );
    };
    wing.rotation.y = 0.2;
    const authored = cast();
    assert.deepEqual(
        authored.map((hits) => hits.length),
        [1, 1, 1, 0],
    );
    const { release } = mergeParts(t, root);
    assert.deepEqual(cast(), authored);
    // Pickers that visit only what is drawn still end on the authored part.
    const hits: Intersection[] = [];
    root.traverseVisible((object) => object.raycast(rays[0], hits));
    assert.deepEqual(
        hits.map(({ object }) => object),
        [shell],
    );
    release();
    assert.deepEqual(cast(), authored);
});

test('the skin adds nothing to bounds that its parts already answer', (t) => {
    const { root, body } = rig();
    body.rotation.z = 0.5;
    const authored = new Box3().setFromObject(root);
    mergeParts(t, root);
    assert.ok(new Box3().setFromObject(root).equals(authored));
});

test('a drawn skin wakes the pose of its actor', (t) => {
    const { root } = rig();
    const culling = configureFaunaActorCulling(root);
    const { skins } = mergeParts(t, root, root, culling.markRendered);
    culling.consumeRendered();
    assert.equal(culling.consumeRendered(), false);
    Reflect.apply(skins[0].onBeforeRender, skins[0], []);
    assert.equal(culling.consumeRendered(), true);
});

for (const [difference, change] of Object.entries({
    side: (part) => {
        part.material.side = DoubleSide;
    },
    'flat shading': (part) => {
        part.material.flatShading = true;
    },
    'received shadow': (part) => {
        part.receiveShadow = true;
    },
    'render order': (part) => {
        part.renderOrder = 1;
    },
    layers: (part) => {
        part.layers.enable(3);
    },
} satisfies Record<string, (part: ReturnType<typeof rig>['spot']) => void>)) {
    test(`parts that differ in ${difference} never share a draw`, (t) => {
        const { root, shell, spot, feather } = rig();
        change(spot);
        const { skins } = mergeParts(t, root);
        assert.equal(skins.length, 1);
        assert.equal(spot.visible, true);
        assert.ok(!shell.visible && !feather.visible);
    });
}

for (const [reason, change] of Object.entries({
    'a transparent material': ({ material }) => {
        material.transparent = true;
    },
    'vertex colours': ({ material }) => {
        material.vertexColors = true;
    },
    'a texture': ({ material }) => {
        material.map = new Texture();
    },
    'a custom shader': ({ material }) => {
        material.onBeforeCompile = () => {};
    },
    'child nodes': (part) => {
        part.add(new Group());
    },
    'its draw switched off': (part) => {
        part.visible = false;
    },
    'a cast shadow': (part) => {
        part.castShadow = true;
    },
    'a mirrored scale': (part) => {
        part.scale.x = -1;
    },
    'morph targets': (part) => {
        part.geometry = part.geometry.clone();
        part.geometry.morphAttributes.position = [
            new Float32BufferAttribute(new Float32Array(72), 3),
        ];
    },
    'a partial draw range': (part) => {
        part.geometry = part.geometry.clone();
        part.geometry.setDrawRange(0, 3);
    },
    'a manual matrix': (part) => {
        part.matrixAutoUpdate = false;
    },
    'a render callback': (part) => {
        part.onBeforeRender = () => {};
    },
    'a raycast callback': (part) => {
        part.raycast = () => {};
    },
} satisfies Record<string, (part: ReturnType<typeof rig>['spot']) => void>)) {
    test(`a part with ${reason} keeps its own draw`, (t) => {
        const { root, spot } = rig();
        change(spot);
        const { visible, raycast } = spot;
        const { skins, release } = mergeParts(t, root);
        assert.equal(skins.length, 1);
        assert.equal(skins[0].skeleton.bones.length, 2);
        assert.equal(spot.visible, visible);
        assert.equal(spot.raycast, raycast);
        release();
        assert.equal(spot.visible, visible);
        assert.equal(spot.raycast, raycast);
    });
}
