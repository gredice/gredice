import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    AdditiveBlending,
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
import {
    createAdventDecorationBatch,
    createAdventHaloBatch,
    createAdventTrimGeometry,
} from './pineAdventDecorations';
import { adventPineScale } from './pineAdventSnow';

test('Advent decorations change roundness without moving, recolouring or dropping ornaments', () => {
    assert.equal(createAdventDecorationBatch('ball', [], 0.05), null);
    const positions = [
        { x: 0.2, y: 0.1, z: 0, color: '#fc241a' },
        { x: 0, y: -0.4, z: 0.3, color: '#098bef' },
    ];
    const balls = createAdventDecorationBatch('ball', positions, 0.05);
    const lights = createAdventDecorationBatch(
        'bulb',
        [{ x: 0.1, y: 0.1, z: 0.1 }],
        0.02,
    );
    assert.ok(balls && lights);
    const matrix = new Matrix4();
    const color = new Color();
    for (const tier of [0, 1, 2, 0] as const) {
        balls.setLevel(tier);
        lights.setLevel(tier);
        assert.equal(balls.mesh.count, 2);
        assert.equal(lights.mesh.count, 1);
        assert.equal(
            balls.mesh.geometry.index?.count,
            [252, 120, 56][tier] * 3,
        );
        assert.equal(lights.mesh.geometry.index?.count, [80, 36, 20][tier] * 3);
        // Every level is the same size: a ball of the bauble's own radius.
        const corners = balls.mesh.geometry.attributes.position;
        for (let i = 0; i < corners.count; i++) {
            const reach = Math.hypot(
                corners.getX(i),
                corners.getY(i),
                corners.getZ(i),
            );
            assert.ok(Math.abs(reach - 0.05) < 1e-6, String(reach));
        }
        for (const [i, position] of positions.entries()) {
            balls.mesh.getColorAt(i, color);
            assert.equal(
                color.getHexString(),
                new Color(position.color).getHexString(),
            );
            balls.mesh.getMatrixAt(i, matrix);
            // Round at their own size: the tree's narrowing is not theirs.
            assert.deepEqual(
                matrix.elements,
                new Matrix4()
                    .setPosition(position.x, position.y, position.z)
                    .elements.map(Math.fround),
            );
        }
        assert.equal(balls.mesh.castShadow, true);
        assert.equal(lights.mesh.castShadow, false);
        assert.ok(lights.material.emissiveIntensity > 0);
    }
    balls.dispose();
    lights.dispose();
});

test('every bulb glows in one draw that never hides what is behind it', () => {
    assert.equal(createAdventHaloBatch([], 0.02), null);
    const bulbs = [
        { x: 0.3, y: -0.4, z: 0 },
        { x: 0, y: 0.2, z: 0.2 },
        { x: -0.1, y: 0.7, z: 0 },
    ];
    const halos = createAdventHaloBatch(bulbs, 0.02);
    assert.ok(halos);
    assert.equal(halos.mesh.count, bulbs.length);
    assert.equal(halos.material.blending, AdditiveBlending);
    assert.equal(halos.material.depthWrite, false);
    // Two shells round the bulb, the outer one fainter.
    const { position, color } = halos.mesh.geometry.attributes;
    const strengths = new Map<number, number>();
    for (let i = 0; i < position.count; i++) {
        const radius = Math.hypot(
            position.getX(i),
            position.getY(i),
            position.getZ(i),
        );
        strengths.set(Math.round(radius * 1000), color.getX(i));
    }
    const shells = [...strengths].sort(([a], [b]) => a - b);
    assert.equal(shells.length, 2);
    assert.ok(shells[0][0] > 20 && shells[1][0] < 60);
    assert.ok(shells[0][1] > shells[1][1] && shells[1][1] > 0);
    halos.dispose();
});

test('the night glow reaches the copy of a material the idle sway draws with', () => {
    const place = [{ x: 0, y: 0, z: 0 }];
    const lights = createAdventDecorationBatch('bulb', place, 0.02);
    const halos = createAdventHaloBatch(place, 0.02);
    assert.ok(lights && halos);
    const bulbCopy = lights.material.clone();
    const haloCopy = halos.material.clone();
    lights.mesh.material = bulbCopy;
    halos.mesh.material = haloCopy;
    lights.setGlow(1.5);
    halos.setStrength(0.7);
    // The original takes it too, for when the sway hands it back.
    for (const material of [lights.material, bulbCopy])
        assert.equal(material.emissiveIntensity, 1.5);
    for (const material of [halos.material, haloCopy])
        assert.equal(material.opacity, 0.7);
    lights.dispose();
    halos.dispose();
    bulbCopy.dispose();
    haloCopy.dispose();
});

test('the gold trim joins the light string and the bauble caps in one mesh', () => {
    assert.equal(createAdventTrimGeometry([], [], 0.05), null);
    const round = Array.from({ length: 12 }, (_, i) => ({
        x: Math.cos((i * Math.PI) / 6) * 0.4,
        y: -0.5 + 0.03 * Math.sin(i),
        z: Math.sin((i * Math.PI) / 6) * 0.4,
    }));
    const bauble = { x: 0.42, y: -0.3, z: 0 };
    const open = createAdventTrimGeometry(
        [{ points: round.slice(0, 5), closed: false }],
        [],
        0.05,
    );
    const closed = createAdventTrimGeometry(
        [{ points: round, closed: true }],
        [bauble],
        0.05,
    );
    assert.ok(open && closed);
    // Four sides a step: an open string has one span fewer than points.
    assert.equal(open.index?.count, 4 * 4 * 2 * 3);
    assert.equal(closed.index?.count, (12 * 4 * 2 + 6 * 3) * 3);
    closed.computeBoundingBox();
    const box = closed.boundingBox;
    assert.ok(box);
    // The cap stands on top of its bauble, a little above it.
    assert.ok(box.max.y > bauble.y + 0.05 && box.max.y < bauble.y + 0.08);
    assert.ok(box.max.x < 0.42 + 0.05 * 0.34 + 1e-6);
    for (const geometry of [open, closed]) {
        const { position, normal } = geometry.attributes;
        for (let i = 0; i < position.count; i++) {
            assert.ok(
                Number.isFinite(
                    position.getX(i) + position.getY(i) + position.getZ(i),
                ),
            );
            assert.ok(
                Math.abs(
                    Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) -
                        1,
                ) < 1e-4,
            );
        }
        geometry.dispose();
    }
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
    const ball = createAdventDecorationBatch(
        'ball',
        [{ x: 0, y: 1, z: 0 }],
        0.05,
    );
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
        assert.equal(ball.mesh.geometry.index?.count, [252, 120, 56][tier] * 3);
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
