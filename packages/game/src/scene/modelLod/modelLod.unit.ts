import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    Bone,
    BoxGeometry,
    type BufferGeometry,
    Color,
    Group,
    Mesh,
    MeshBasicMaterial,
    type Object3D,
    OrthographicCamera,
    PerspectiveCamera,
    Skeleton,
    SkinnedMesh,
    SphereGeometry,
    Uint8BufferAttribute,
    Vector3,
} from 'three';
import { createSnowOverlayGeometry } from '../../snow/createSnowOverlayGeometry';
import { CameraFrame } from '../../spatial/cameraFrame';
import { createAutumnFoliageGeometry } from '../autumnFoliageGeometry';
import { getAutumnPropWindGeometry } from '../autumnPropWind';
import { createFoliagePreview } from '../foliagePreview';
import {
    getModelLodGeometries,
    registerMergedModelLod,
} from '../modelLodGeometries';
import {
    deferBedFocusModelLod,
    getModelLodRadius,
    inheritModelLodRadius,
    keepAuthoredModelDetail,
    keepConfiguredModelScale,
    modelDetailScaleFor,
    modelOverviewThreshold,
    projectedModelDiameter,
    registerModelLodSource,
    selectModelLod,
} from './modelLod';
import { trackModelLodGroup } from './modelLodGraph';

const viewport = { width: 400, height: 400 };
const origin = new Vector3();

test('a pan under Adaptive High preserves pine detail, but a real zoom still changes it', async () => {
    const shape = new SphereGeometry(0.42);
    shape.attributes.uv.array.fill(0);
    const pine = createFoliagePreview(
        shape,
        'pine',
        'clusters',
        'evergreen',
        1,
    );
    keepConfiguredModelScale(pine);
    const mesh = new Mesh(pine, new MeshBasicMaterial());
    const tracker = trackModelLodGroup(new Group().add(mesh), () => {});
    const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 200);
    camera.position.z = 4;
    const frame = new CameraFrame();
    function view(zoom: number, adaptive: number) {
        camera.zoom = zoom;
        camera.position.x += 0.01;
        camera.updateProjectionMatrix();
        const scales = { configured: 1.4, adaptive };
        assert.equal(modelDetailScaleFor(shape, scales), adaptive);
        assert.equal(modelDetailScaleFor(pine, scales), scales.configured);
        tracker.update(frame.update(camera, viewport), 0.2, scales);
    }
    for (const adaptive of [1.4, 1.225, 1.05, 0.98, 1.4]) {
        view(1.65, adaptive);
        assert.equal(mesh.geometry, pine);
    }
    view(1, 0.98);
    const [, , far] = await getModelLodGeometries(pine);
    assert.notEqual(far, pine);
    view(1, 0.98);
    view(1, 0.98);
    assert.equal(mesh.geometry, far);
    view(1.65, 0.98);
    view(1.65, 0.98);
    assert.equal(mesh.geometry, pine);
    tracker.dispose();
    mesh.material.dispose();
    pine.dispose();
    shape.dispose();
});

test('projection uses zoom for orthographic views and depth for perspective views', () => {
    const ortho = new OrthographicCamera(-2, 2, 2, -2, 0.1, 200);
    ortho.position.z = 20;
    const frame = new CameraFrame().update(ortho, viewport);
    assert.equal(projectedModelDiameter(frame, origin, 0.5), 100);
    assert.equal(projectedModelDiameter(frame, origin, 1), 200);
    ortho.position.z = 10;
    ortho.zoom = 2;
    ortho.updateProjectionMatrix();
    frame.update(ortho, viewport);
    assert.equal(projectedModelDiameter(frame, origin, 0.5), 200);
    const perspective = new PerspectiveCamera(60, 1, 0.1, 200);
    perspective.position.z = 10;
    frame.update(perspective, viewport);
    const near = projectedModelDiameter(frame, origin, 0.5);
    assert.equal(
        projectedModelDiameter(frame, new Vector3(0, 0, -10), 0.5),
        near / 2,
    );
    assert.equal(
        projectedModelDiameter(frame, new Vector3(0, 0, 10), 1),
        Infinity,
    );
});

test('models below 200 and 80 pixels use the cheaper tiers at Medium quality', () => {
    assert.equal(selectModelLod(200, 1), 0);
    assert.equal(selectModelLod(199, 1), 1);
    assert.equal(selectModelLod(80, 1), 1);
    assert.equal(selectModelLod(79, 1), 2);
    assert.equal(selectModelLod(150, 1.4), 0);
    assert.equal(selectModelLod(100, 0.6), 2);
});

test('zooming out drops detail earlier while small reversals keep the current tier', () => {
    assert.equal(selectModelLod(175, 1, 0), 1);
    assert.equal(selectModelLod(215, 1, 1), 1);
    assert.equal(selectModelLod(225, 1, 1), 0);
    assert.equal(selectModelLod(70, 1, 1), 2);
    assert.equal(selectModelLod(85, 1, 2), 2);
    assert.equal(selectModelLod(90, 1, 2), 1);
});

test('phone crowns stay in the overview through a pinch and retain close-up detail', () => {
    const shape = new SphereGeometry(0.35);
    const crown = createFoliagePreview(shape, 'tree', 'clusters', 'oak', 1);
    const frame = new CameraFrame();
    const camera = new OrthographicCamera();
    for (const scale of [1, 1.4]) {
        for (const [width, height] of [
            [360, 800],
            [844, 390],
        ]) {
            frame.update(camera, { width, height });
            const threshold = modelOverviewThreshold(crown, frame, scale);
            let level: 0 | 1 | 2 = 0;
            const levels = [106, 92, 120, 139, 150, 125, 108, 250].map(
                (size) => {
                    level = selectModelLod(size, scale, level, threshold);
                    return level;
                },
            );
            assert.deepEqual(levels, [2, 2, 2, 2, 1, 1, 2, 0]);
            assert.equal(modelOverviewThreshold(shape, frame, scale), 80);
        }
        frame.update(camera, { width: 1366, height: 768 });
        assert.equal(modelOverviewThreshold(crown, frame, scale), 80);
        frame.update(new PerspectiveCamera(), viewport);
        assert.equal(modelOverviewThreshold(crown, frame, scale), 80);
    }
    crown.dispose();
    shape.dispose();
});

test('model-wide bounds account for different authored node scales and offsets', () => {
    const left = new Mesh(new SphereGeometry(), new MeshBasicMaterial());
    const right = new Mesh(new SphereGeometry(), left.material);
    left.scale.setScalar(2);
    right.position.x = 8;
    const group = new Group().add(left, right);
    registerModelLodSource(group);
    const leftRadius = getModelLodRadius(left.geometry);
    const rightRadius = getModelLodRadius(right.geometry);
    assert.ok(leftRadius && rightRadius);
    assert.equal(leftRadius * 2, rightRadius);
    assert.ok(rightRadius > 5);
});

test('one LOD pass updates shared ancestors once and sees animated or reparented meshes on the next pass', () => {
    class CountedGroup extends Group {
        updates = 0;
        override updateMatrix() {
            this.updates++;
            super.updateMatrix();
        }
    }
    const source = new SphereGeometry();
    const material = new MeshBasicMaterial();
    registerModelLodSource(new Mesh(source, material));
    const root = new CountedGroup();
    const left = new Group();
    const right = new Group();
    root.add(left, right);
    const moving = new Mesh(source, material);
    const fixed = new Mesh(source, material);
    const manual = new Mesh(source, material);
    fixed.matrixAutoUpdate = false;
    fixed.matrix.makeTranslation(0.5, 0, 0);
    manual.matrixWorldAutoUpdate = false;
    manual.matrixWorld.makeTranslation(0, 1, 0);
    left.add(moving, fixed);
    right.add(manual);
    const trackers = [left, right].map((group) =>
        trackModelLodGroup(group, () => {}),
    );
    const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 200);
    camera.position.z = 10;
    const frame = new CameraFrame().update(camera, viewport);
    const measure = () => {
        const updated = new Set<Object3D>();
        for (const tracker of trackers)
            tracker.update(frame, 0.13, 2, undefined, updated);
    };
    left.position.x = -1;
    right.position.x = 1;
    measure();
    assert.equal(root.updates, 1);
    assert.equal(moving.matrixWorld.elements[12], -1);
    assert.equal(fixed.matrixWorld.elements[12], -0.5);
    assert.equal(manual.matrixWorld.elements[12], 0);
    root.position.x = 0.5;
    root.scale.setScalar(1.5);
    right.add(moving);
    moving.position.x = -0.5;
    measure();
    assert.equal(root.updates, 2);
    assert.equal(moving.matrixWorld.elements[12], 1.25);
    assert.equal(fixed.matrixWorld.elements[12], -0.25);
    assert.equal(fixed.matrixWorld.getMaxScaleOnAxis(), 1.5);
    assert.equal(manual.matrixWorld.elements[13], 1);
    for (const tracker of trackers) tracker.dispose();
    source.dispose();
    material.dispose();
});

test('foliage and wind clones retain the source model size and wind clones follow source lifetime', () => {
    const source = new SphereGeometry();
    registerModelLodSource(new Mesh(source));
    const foliage = createAutumnFoliageGeometry(
        source,
        source,
        new Color('white'),
        0.6,
        'maple',
    );
    const wind = getAutumnPropWindGeometry(source);
    assert.equal(getModelLodRadius(foliage), getModelLodRadius(source));
    assert.equal(getModelLodRadius(wind), getModelLodRadius(source));
    let releases = 0;
    wind.addEventListener('dispose', () => releases++);
    source.dispose();
    source.dispose();
    assert.equal(releases, 1);
    foliage.dispose();
});

test('a moving actor keeps its live mesh and material when a fade reverses or the actor is removed', async () => {
    const material = new MeshBasicMaterial();
    const source = new SphereGeometry(0.5, 48, 24);
    const template = new Mesh(source, material);
    registerModelLodSource(template);
    const mesh = new Mesh<BufferGeometry, MeshBasicMaterial>(
        new BoxGeometry(),
        material,
    );
    const world = new Group();
    let framesRequested = 0;
    const tracker = trackModelLodGroup(world, () => {
        framesRequested++;
    });
    const camera = new PerspectiveCamera(60, 1, 0.1, 200);
    camera.position.z = 3;
    const frame = new CameraFrame().update(camera, viewport);
    // Model added after the initial mount (Suspense or spawned actor).
    world.add(mesh);
    assert.equal(tracker.update(frame, 0.01, 1), false);
    // Same React mesh, with a new geometry prop replacing the placeholder.
    mesh.geometry.dispose();
    mesh.geometry = source;
    mesh.position.z = -20;
    assert.equal(tracker.update(frame, 0.13, 1), false);
    const [, , far] = await getModelLodGeometries(source);
    assert.equal(framesRequested, 1);
    assert.equal(tracker.update(frame, 0.01, 1), true);
    const incoming = mesh.children[0];
    assert.ok(incoming instanceof Mesh);
    assert.equal(incoming.geometry, far);
    assert.equal(incoming.matrixAutoUpdate, false);
    world.updateMatrixWorld();
    assert.deepEqual(incoming.matrixWorld, mesh.matrixWorld);
    mesh.position.x = 0.5;
    world.updateMatrixWorld();
    assert.equal(incoming.matrixWorld.elements[12], 0.5);
    assert.equal(incoming.castShadow, false);
    assert.notEqual(mesh.material, material);
    tracker.update(frame, 0.06, 1);
    mesh.position.z = 0;
    camera.position.z = 2;
    frame.update(camera, viewport);
    assert.equal(tracker.update(frame, 0.08, 1), false);
    assert.equal(mesh.geometry, source);
    assert.equal(mesh.material, material);
    assert.equal(mesh.children.length, 0);

    mesh.position.z = -20;
    tracker.update(frame, 0.13, 1);
    tracker.update(frame, 0.2, 1);
    assert.equal(mesh.geometry, far);
    mesh.position.z = 0;
    tracker.update(frame, 0.13, 1);
    world.remove(mesh);
    assert.equal(mesh.geometry, source);
    assert.equal(mesh.material, material);
    assert.equal(mesh.children.length, 0);
    tracker.dispose();
    source.dispose();
});

test('a skin merged from rigid parts fades to another tier in its live pose', async () => {
    const part = new SphereGeometry(0.5, 48, 24);
    registerModelLodSource(new Mesh(part));
    const source = part.clone();
    const { count } = source.attributes.position;
    source.setAttribute(
        'skinIndex',
        new Uint8BufferAttribute(new Uint8Array(count * 4), 4),
    );
    inheritModelLodRadius(source, part);
    const material = new MeshBasicMaterial();
    const skeleton = new Skeleton([new Bone()]);
    const createSkin = () => {
        const skin = new SkinnedMesh(source, material);
        skin.bind(skeleton);
        skin.position.z = -20;
        return skin;
    };
    const world = new Group();
    const tracker = trackModelLodGroup(world, () => {});
    const camera = new PerspectiveCamera(60, 1, 0.1, 200);
    camera.position.z = 3;
    const frame = new CameraFrame().update(camera, viewport);
    // A mesh that bends between bones keeps its authored detail.
    const bending = createSkin();
    world.add(bending);
    tracker.update(frame, 0.13, 1);
    assert.deepEqual(await getModelLodGeometries(source), [
        source,
        source,
        source,
    ]);

    registerMergedModelLod(source, [part]);
    const skin = createSkin();
    world.add(skin);
    tracker.update(frame, 0.13, 1);
    const [, , far] = await getModelLodGeometries(source);
    assert.notEqual(far, source);
    assert.equal(tracker.update(frame, 0.01, 1), true);
    const [incoming] = skin.children;
    assert.ok(incoming instanceof SkinnedMesh);
    assert.equal(incoming.geometry, far);
    assert.equal(incoming.skeleton, skeleton);
    tracker.update(frame, 0.2, 1);
    assert.equal(skin.geometry, far);
    assert.equal(skin.material, material);
    assert.equal(skin.children.length, 0);
    assert.equal(bending.geometry, source);
    tracker.dispose();
    assert.equal(skin.geometry, source);
    source.dispose();
    part.dispose();
});

test('foliage casts once during each fade and refreshes the map only on a committed tier change', async () => {
    const sphere = new SphereGeometry(0.42);
    const source = createFoliagePreview(sphere, 'maple', 'clusters', 'test', 1);
    const mesh = new Mesh(source, new MeshBasicMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    const changes: BufferGeometry[] = [];
    const tracker = trackModelLodGroup(
        new Group().add(mesh),
        () => {},
        false,
        () => changes.push(mesh.geometry),
    );
    const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 200);
    camera.position.z = 4;
    const frame = new CameraFrame();
    function zoom(value: number, delta = 0.01) {
        camera.zoom = value;
        camera.updateProjectionMatrix();
        return tracker.update(frame.update(camera, viewport), delta, 1);
    }
    zoom(1.5);
    const [, middle, far] = await getModelLodGeometries(source);
    for (const [value, expected] of [
        [1.5, middle],
        [1, far],
        [3, source],
    ] as const) {
        const previous = changes.length;
        assert.ok(zoom(value));
        const incoming = mesh.children[0];
        assert.equal(incoming.castShadow, false);
        assert.equal(incoming.receiveShadow, true);
        assert.ok(mesh.castShadow && mesh.receiveShadow);
        assert.equal(changes.length, previous);
        assert.equal(zoom(value, 0.2), false);
        assert.equal(changes.length, previous + 1);
        assert.equal(changes.at(-1), expected);
        assert.equal(mesh.children.length, 0);
    }
    assert.ok(zoom(1.5));
    zoom(1.5, 0.05);
    assert.equal(zoom(3, 0.1), false);
    assert.equal(changes.length, 3);
    mesh.castShadow = false;
    zoom(1.5);
    zoom(1.5, 0.2);
    assert.equal(mesh.geometry, middle);
    assert.equal(changes.length, 3);
    tracker.dispose();
    mesh.material.dispose();
    source.dispose();
    sphere.dispose();
});

test('a model kept at authored detail never queues or swaps in cheaper geometry', async () => {
    const material = new MeshBasicMaterial();
    const source = new SphereGeometry(0.5, 48, 24);
    const template = new Group().add(new Mesh(source, material));
    registerModelLodSource(template);
    keepAuthoredModelDetail(template);
    assert.equal(getModelLodRadius(source), undefined);
    const mesh = new Mesh(source, material);
    mesh.position.z = -20;
    const world = new Group().add(mesh);
    let framesRequested = 0;
    const tracker = trackModelLodGroup(world, () => {
        framesRequested++;
    });
    const camera = new PerspectiveCamera(60, 1, 0.1, 200);
    camera.position.z = 3;
    const frame = new CameraFrame().update(camera, viewport);
    assert.equal(tracker.update(frame, 0.13, 1), false);
    // A tracked copy this far away would have queued its tiers; anything
    // queued resolves before this later request does.
    const probe = new SphereGeometry(0.5, 48, 24);
    await getModelLodGeometries(probe);
    assert.equal(tracker.update(frame, 0.13, 1), false);
    assert.equal(framesRequested, 0);
    assert.equal(mesh.geometry, source);
    assert.equal(mesh.material, material);
    assert.equal(mesh.children.length, 0);
    tracker.dispose();
    probe.dispose();
    source.dispose();
    material.dispose();
});

test('a sibling snow shell holds only its matching foliage clone at full detail', async () => {
    const source = new SphereGeometry(0.5, 48, 24);
    const material = new MeshBasicMaterial();
    registerModelLodSource(new Mesh(source, material));
    const foliage = createAutumnFoliageGeometry(
        source,
        source,
        new Color('white'),
        0.6,
        'maple',
    );
    const crown = new Mesh(foliage, material);
    const dryCopy = new Mesh(foliage, material);
    dryCopy.position.x = 1;
    const world = new Group().add(crown, dryCopy);
    const tracker = trackModelLodGroup(world, () => {});
    const camera = new PerspectiveCamera(60, 1, 0.1, 200);
    camera.position.z = 20;
    const frame = new CameraFrame().update(camera, viewport);
    tracker.update(frame, 0.01, 1);
    const [, , far] = await getModelLodGeometries(foliage);
    assert.notEqual(far, foliage);
    assert.equal(tracker.update(frame, 0.01, 1), true);

    // Snow starts mid-fade. Both copies use the same source but only the
    // first shares the shell's local transform.
    const shell = new Mesh(createSnowOverlayGeometry(source), material);
    world.add(shell);
    tracker.update(frame, 0.2, 1);
    assert.equal(crown.children.length, 0);
    assert.equal(crown.geometry, foliage);
    assert.equal(dryCopy.geometry, far);
    world.remove(shell);
    assert.equal(tracker.update(frame, 0.01, 1), true);
    tracker.update(frame, 0.2, 1);
    assert.equal(crown.geometry, far);
    tracker.dispose();
    source.dispose();
    foliage.dispose();
    material.dispose();
});

test('only an active inbound bed move defers model detail changes', () => {
    const active = {
        closeupBlock: { id: 'bed', name: 'Raised_Bed', rotation: 0 },
        closeupCameraActive: true,
        closeupCameraSettled: false,
    };
    const focusing = { ...active, view: 'closeup' } satisfies Parameters<
        typeof deferBedFocusModelLod
    >[0];
    assert.equal(deferBedFocusModelLod(focusing), true);
    assert.equal(
        deferBedFocusModelLod({ ...focusing, closeupCameraSettled: true }),
        false,
    );
    assert.equal(
        deferBedFocusModelLod({ ...focusing, closeupCameraActive: false }),
        false,
    );
    assert.equal(deferBedFocusModelLod({ ...focusing, view: 'normal' }), false);
    assert.equal(
        deferBedFocusModelLod({
            ...focusing,
            closeupBlock: { ...active.closeupBlock, name: 'GardenBox' },
        }),
        false,
    );
});
