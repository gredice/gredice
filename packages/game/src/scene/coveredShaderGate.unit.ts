import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    BatchedMesh,
    Bone,
    BoxGeometry,
    BufferGeometry,
    Color,
    DirectionalLight,
    DoubleSide,
    Float32BufferAttribute,
    Fog,
    FrontSide,
    InstancedMesh,
    Mesh,
    MeshBasicMaterial,
    MeshLambertMaterial,
    MeshStandardMaterial,
    OrthographicCamera,
    Points,
    PointsMaterial,
    Scene,
    ShaderMaterial,
    Skeleton,
    SkinnedMesh,
    Texture,
    Uint16BufferAttribute,
} from 'three';
import {
    createCoveredShaderGate,
    maximumCoveredWaitMs,
} from './coveredShaderGate';
import { createFakeWebGlRenderer } from './fakeWebGlRenderer.fixture';

function createStartup() {
    const { renderer, state } = createFakeWebGlRenderer();
    const camera = new OrthographicCamera(-5, 5, 5, -5, 0, 10);
    camera.position.z = 5;
    const scene = new Scene();
    scene.add(new DirectionalLight());
    let covered = true;
    let requests = 0;
    const createGate = () =>
        createCoveredShaderGate({
            isCovered: () => covered,
            renderer,
            requestRender: () => {
                requests++;
            },
            scene,
        });
    let gate = createGate();
    let now = 0;
    return {
        renderer,
        requests: () => requests,
        restart() {
            gate = createGate();
        },
        reveal() {
            covered = false;
        },
        scene,
        state,
        /** One covered frame. Null once it draws everything and may reveal. */
        frame(elapsedMs = 16) {
            now += elapsedMs;
            const mask = gate.prepareFrame(camera, now);
            const restore = mask?.();
            const visible = scene.children.filter(({ layers }) => layers.mask);
            renderer.render(scene, camera);
            restore?.();
            return mask && visible;
        },
    };
}

function createWaterfall() {
    return new Mesh(
        new BoxGeometry(),
        new MeshStandardMaterial({ side: DoubleSide, transparent: true }),
    );
}

test('links every kind of object together and leaves nothing to link for the draw', () => {
    const { frame, requests, scene, state } = createStartup();
    const geometry = new BoxGeometry();
    const bones = Array.from({ length: 4 * 24 }, () => 0);
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(bones, 4));
    // One material needs its own program for each kind of mesh it draws.
    const shared = new MeshStandardMaterial();
    const instanced = new InstancedMesh(geometry, shared, 1);
    const tinted = new InstancedMesh(geometry, shared, 1);
    tinted.setColorAt(0, new Color());
    const batched = new BatchedMesh(1, 24, 36, shared);
    batched.addInstance(batched.addGeometry(geometry));
    const skinned = new SkinnedMesh(geometry, shared);
    skinned.bind(new Skeleton([new Bone()]));
    const objects = [
        new Mesh(geometry, shared),
        instanced,
        tinted,
        batched,
        skinned,
        createWaterfall(),
        new Mesh(geometry, [new MeshLambertMaterial(), shared]),
        new Mesh(
            geometry,
            new ShaderMaterial({
                fragmentShader: 'void main() {}',
                vertexShader: 'void main() {}',
            }),
        ),
        new Points(
            new BufferGeometry().setAttribute(
                'position',
                new Float32BufferAttribute([0, 0, 0], 3),
            ),
            new PointsMaterial(),
        ),
    ];
    const hidden = new Mesh(geometry, new MeshBasicMaterial());
    hidden.visible = false;
    const otherLayer = new Mesh(geometry, new MeshBasicMaterial());
    otherLayer.layers.set(3);
    scene.add(...objects, hidden, otherLayer);

    state.ready = false;
    assert.ok(frame());
    // Five kinds of mesh, two waterfall sides, Lambert, custom and points.
    assert.equal(state.linked, 10);
    assert.ok(frame());
    assert.deepEqual([state.linked, state.read, state.draws], [10, 0, 0]);
    assert.ok(objects.every(({ layers }) => layers.mask === 1));
    assert.equal(requests(), 2);

    state.ready = true;
    const drawn = frame();
    assert.ok(drawn && objects.every((object) => drawn.includes(object)));
    assert.deepEqual([state.linked, state.read], [10, 10]);
    assert.ok(state.draws > 0);
    assert.equal(frame(), null);
    assert.deepEqual([state.linked, state.read], [10, 10]);
});

test('waits for the first draws before it reads another program or reveals', () => {
    const { frame, scene, state } = createStartup();
    const early = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const late = new Mesh(new BoxGeometry(), new MeshLambertMaterial());
    scene.add(early);
    assert.deepEqual(frame(), [scene.children[0], early]);
    assert.equal(state.read, 1);

    state.gpuBusy = true;
    scene.add(late);
    const { draws } = state;
    assert.ok(frame());
    assert.ok(frame());
    // The link starts at once. Nothing is read or drawn again meanwhile.
    assert.deepEqual([state.linked, state.read, state.draws], [2, 1, draws]);

    state.gpuBusy = false;
    assert.ok(frame()?.includes(late));
    assert.equal(state.read, 2);
    assert.equal(frame(), null);
});

test('objects whose programs were drawn before cost no covered frame', () => {
    const { frame, restart, scene, state } = createStartup();
    scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    assert.ok(frame());
    assert.equal(frame(), null);

    scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    assert.equal(frame(), null);
    // The next garden on the same canvas starts with these programs.
    restart();
    assert.equal(frame(), null);
    assert.equal(state.linked, 1);
});

test('links what the shadow pass draws and lets it wait for every caster', () => {
    const { frame, renderer, scene, state } = createStartup();
    const sun = new DirectionalLight();
    sun.castShadow = true;
    const geometry = new BoxGeometry();
    const thin = new MeshStandardMaterial({ side: DoubleSide });
    const mapped = new MeshStandardMaterial({ map: new Texture() });
    // Three picks a depth program for the first mesh, the instances and the
    // mesh after them. The second mesh keeps the program of the first.
    const casters = [
        new Mesh(geometry, mapped),
        new Mesh(geometry, new MeshStandardMaterial()),
        new InstancedMesh(geometry, new MeshStandardMaterial(), 1),
        new Mesh(geometry, thin),
    ];
    for (const caster of casters) caster.castShadow = true;
    scene.add(sun, ...casters);
    const { shadowMap } = renderer;
    Object.assign(shadowMap, {
        autoUpdate: false,
        enabled: true,
        needsUpdate: true,
    });

    state.ready = false;
    assert.ok(frame());
    assert.equal(shadowMap.needsUpdate, true);
    // Four surfaces and three depth programs.
    assert.equal(state.linked, 7);
    state.ready = true;
    assert.ok(frame());
    assert.equal(shadowMap.needsUpdate, false);
    assert.equal(state.linked, 7);
});

test('a two-pass material does not start over after every draw', () => {
    const { frame, scene, state } = createStartup();
    const waterfall = createWaterfall();
    scene.add(waterfall);
    assert.ok(frame());
    assert.equal(frame(), null);
    const { version } = waterfall.material;
    assert.equal(frame(), null);
    // Only the draw's own two passes.
    assert.equal(waterfall.material.version, version + 2);
    assert.equal(state.linked, 2);
});

test('fog, lights and changed materials link again before they are drawn', () => {
    const { frame, scene, state } = createStartup();
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    scene.add(mesh);
    assert.ok(frame());
    assert.equal(frame(), null);

    const changes = [
        () => {
            scene.fog = new Fog('white');
        },
        () => scene.add(new DirectionalLight()),
        () => {
            mesh.material.defines = { ...mesh.material.defines, SNOW: '' };
            mesh.material.needsUpdate = true;
        },
    ];
    for (const [index, change] of changes.entries()) {
        change();
        state.ready = false;
        assert.ok(frame());
        assert.deepEqual([state.linked, state.read], [index + 2, index + 1]);
        state.ready = true;
        assert.ok(frame());
        assert.equal(frame(), null);
        assert.deepEqual([state.linked, state.read], [index + 2, index + 2]);
    }
});

test('a model that arrives after the reveal gets the ordinary draw', () => {
    const { frame, reveal, scene, state } = createStartup();
    scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    assert.ok(frame());
    assert.equal(frame(), null);
    reveal();
    state.ready = false;
    scene.add(new Mesh(new BoxGeometry(), new MeshLambertMaterial()));
    assert.equal(frame(), null);
});

test('a hung driver or GPU gets the ordinary draw for the rest of the startup', () => {
    for (const hang of [{ ready: false }, { gpuBusy: true }]) {
        const { frame, requests, scene, state } = createStartup();
        Object.assign(state, hang);
        scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
        assert.ok(frame());
        assert.ok(frame(maximumCoveredWaitMs - 1));
        assert.equal(frame(1), null);

        scene.add(new Mesh(new BoxGeometry(), new MeshLambertMaterial()));
        assert.equal(frame(), null);
        assert.equal(requests(), 2);
    }
});

test('an interrupted link restores both sides and leaves the draw to Three', () => {
    const { frame, scene, state } = createStartup();
    const waterfall = createWaterfall();
    let interrupted = false;
    waterfall.material.onBeforeCompile = () => {
        if (interrupted) return;
        interrupted = true;
        assert.notEqual(waterfall.material.side, DoubleSide);
        throw new Error('shader link interrupted');
    };
    scene.add(waterfall);
    assert.equal(frame(), null);
    assert.equal(waterfall.material.side, DoubleSide);
    assert.notEqual(waterfall.material.side, FrontSide);
    assert.equal(state.linked, 2);
    assert.equal(frame(), null);
});
