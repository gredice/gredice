import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    Color,
    Group,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    OrthographicCamera,
    SphereGeometry,
} from 'three';
import { createFoliagePreview } from '../scene/foliagePreview';
import {
    keepConfiguredModelScale,
    registerModelLodSource,
} from '../scene/modelLod/modelLod';
import {
    linkModelLodParts,
    trackModelLodGroup,
} from '../scene/modelLod/modelLodGraph';
import { getModelLodGeometries } from '../scene/modelLodGeometries';
import {
    createSnowOverlayGeometry,
    getSnowOverlaySource,
} from '../snow/createSnowOverlayGeometry';
import { CameraFrame } from '../spatial/cameraFrame';
import { createAdventDecorationBatch } from './pineAdventDecorations';
import { adventPineScale } from './pineAdventSnow';

test('Advent decorations change roundness without moving, recolouring or dropping ornaments', () => {
    assert.equal(createAdventDecorationBatch('ball', []), null);
    const positions = [
        { x: 2, y: 1.1, z: 0, color: '#fc241a' },
        { x: 0, y: 0.6, z: 3, color: '#098bef' },
    ];
    const balls = createAdventDecorationBatch('ball', positions);
    const lights = createAdventDecorationBatch('bulb', [{ x: 1, y: 1, z: 1 }]);
    assert.ok(balls && lights);
    const matrix = new Matrix4();
    const color = new Color();
    for (const tier of [0, 1, 2, 0] as const) {
        balls.setLevel(tier);
        lights.setLevel(tier);
        assert.equal(balls.mesh.count, 2);
        assert.equal(lights.mesh.count, 1);
        assert.equal(balls.mesh.geometry.index?.count, [140, 64, 36][tier] * 3);
        assert.equal(lights.mesh.geometry.index?.count, [80, 36, 20][tier] * 3);
        for (const [i, position] of positions.entries()) {
            balls.mesh.getColorAt(i, color);
            assert.equal(
                color.getHexString(),
                new Color(position.color).getHexString(),
            );
            balls.mesh.getMatrixAt(i, matrix);
            assert.deepEqual(matrix.elements.slice(12, 15), [
                position.x,
                Math.fround(position.y - 0.6),
                position.z,
            ]);
            assert.equal(matrix.elements[5], Math.fround(adventPineScale[0]));
        }
        assert.equal(balls.mesh.castShadow, true);
        assert.equal(lights.mesh.castShadow, false);
        assert.ok(lights.mesh.material.emissiveIntensity > 0);
    }
    balls.dispose();
    lights.dispose();
});

test('the decorated crown, winter snow shell and ornaments commit one tier together', async () => {
    const shape = new SphereGeometry(0.42);
    // Pine uses a single palette UV per face. Mixed wood/leaf vertices
    // would leave incomplete triangles when the original leaves are stripped.
    shape.attributes.uv.array.fill(0);
    const pine = createFoliagePreview(
        shape,
        'pine',
        'clusters',
        'evergreen',
        1,
    );
    keepConfiguredModelScale(pine);
    const material = new MeshBasicMaterial();
    const crown = new Mesh(pine, material);
    crown.castShadow = true;
    crown.receiveShadow = true;
    crown.scale.set(...adventPineScale);
    const snow = new Mesh(createSnowOverlayGeometry(pine), material);
    crown.add(snow);
    const ball = createAdventDecorationBatch('ball', [{ x: 0, y: 1, z: 0 }]);
    assert.ok(ball);
    const unlink = linkModelLodParts(crown, {
        footprintRadius: 0.5,
        setLevel: ball.setLevel,
    });
    const world = new Group().add(crown, ball.mesh);
    let shadowChanges = 0;
    const tracker = trackModelLodGroup(
        world,
        () => {},
        false,
        () => shadowChanges++,
    );
    const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 200);
    camera.position.z = 4;
    const frame = new CameraFrame();
    function view(zoom: number, adaptive = 1.4) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        return tracker.update(
            frame.update(camera, { width: 400, height: 400 }),
            0.2,
            {
                configured: 1.4,
                adaptive,
            },
        );
    }
    view(1);
    const levels = await getModelLodGeometries(pine);
    assert.equal(new Set(levels).size, 3);
    for (const [zoom, tier] of [
        [1, 2],
        [1.5, 1],
        [1.65, 0],
        [1.5, 0],
        [1, 2],
    ] as const) {
        assert.equal(view(zoom, 0.98), false);
        assert.equal(crown.geometry, levels[tier]);
        assert.equal(getSnowOverlaySource(snow.geometry), crown.geometry);
        assert.equal(ball.mesh.geometry.index?.count, [140, 64, 36][tier] * 3);
        assert.ok(crown.castShadow && crown.receiveShadow);
    }
    assert.equal(shadowChanges, 4);
    snow.visible = false;
    view(1.7);
    snow.visible = true;
    assert.equal(getSnowOverlaySource(snow.geometry), pine);
    view(1);
    // Snow melts and returns during a dry fade. Neither a stale shell nor
    // an extra transition mesh should survive the change.
    crown.remove(snow);
    assert.equal(view(1.7), true);
    crown.add(snow);
    assert.equal(view(1.7), false);
    assert.deepEqual(crown.children, [snow]);
    assert.equal(crown.geometry, pine);
    assert.equal(getSnowOverlaySource(snow.geometry), pine);
    view(1);
    tracker.dispose();
    assert.equal(crown.geometry, pine);
    assert.equal(getSnowOverlaySource(snow.geometry), pine);
    unlink();
    ball.dispose();
    material.dispose();
    shape.dispose();
    pine.dispose();
});

test('classic Advent pine uses the tile footprint without changing the shared GLTF', async () => {
    const source = new SphereGeometry(4, 48, 24);
    const material = new MeshBasicMaterial();
    const crown = new Mesh(source, material);
    registerModelLodSource(crown);
    crown.scale.set(...adventPineScale);
    crown.castShadow = true;
    const shell = new Mesh(createSnowOverlayGeometry(source), material);
    crown.add(shell);
    const ordinary = new Mesh(source, material);
    ordinary.scale.copy(crown.scale);
    const levels = await getModelLodGeometries(source);
    assert.equal(new Set(levels).size, 3);
    let active = -1;
    const unlink = linkModelLodParts(crown, {
        footprintRadius: 0.5,
        setLevel(level) {
            active = level;
        },
    });
    const world = new Group().add(crown, ordinary);
    let shadows = 0;
    const tracker = trackModelLodGroup(
        world,
        () => {},
        false,
        () => shadows++,
    );
    const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 200);
    camera.position.z = 8;
    const frame = new CameraFrame();
    for (const [zoom, tier] of [
        [0.4, 2],
        [1, 1],
        [2.5, 0],
    ] as const) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        frame.update(camera, { width: 400, height: 400 });
        tracker.update(frame, 0.2, 1);
        await getModelLodGeometries(source);
        tracker.update(frame, 0.2, 1);
        assert.equal(active, tier);
        assert.equal(crown.geometry, levels[tier]);
        assert.equal(getSnowOverlaySource(shell.geometry), crown.geometry);
        assert.equal(ordinary.geometry, source);
    }
    assert.equal(shadows, 3);
    tracker.dispose();
    unlink();
    material.dispose();
    source.dispose();
});
