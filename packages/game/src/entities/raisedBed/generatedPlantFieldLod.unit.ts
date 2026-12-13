import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { getCameraFrame } from '../../spatial/cameraFrame';
import { getGeneratedPlantDetailPolicy } from './generatedPlantDetailBudget';
import {
    buildGeneratedPlantRaisedBedBounds,
    getGeneratedPlantBatchKey,
    getPlantFocusCoverage,
    isGeneratedPlantRaisedBedGroupVisible,
    projectGeneratedPlantSize,
    resolveGeneratedPlantFieldLod,
} from './generatedPlantFieldLod';

test('a bed approach can reuse the draws only while they cover the moving view', () => {
    const groups = [
        {
            raisedBedId: 1,
            fields: [{ fieldKey: 'a' }, { fieldKey: 'b' }],
            bounds: new THREE.Sphere(),
        },
        {
            raisedBedId: 2,
            fields: [{ fieldKey: 'c' }],
            bounds: new THREE.Sphere(),
        },
    ];
    const frame = {
        projection: new THREE.Matrix4(),
        viewport: { height: 20, width: 20 },
        zoom: 1,
    };
    const mid = { visible: true, level: 'mid', requestedLevel: 'mid' } as const;
    const incomplete = new Map([['a', mid]]);
    assert.equal(
        getPlantFocusCoverage(groups, 1, incomplete, () => 1),
        null,
    );
    incomplete.set('b', mid);
    const covered = getPlantFocusCoverage(groups, 1, incomplete, () => 1);
    assert.ok(covered);
    assert.equal(
        covered({
            ...frame,
            intersectsSphere: (bounds) => bounds === groups[0].bounds,
        }),
        true,
    );
    assert.equal(
        covered({
            ...frame,
            intersectsSphere: (bounds) => bounds === groups[1].bounds,
        }),
        false,
    );
    incomplete.set('c', mid);
    const allDrawn = getPlantFocusCoverage(groups, 1, incomplete, () => 1);
    assert.ok(allDrawn);
    assert.equal(
        allDrawn({
            ...frame,
            intersectsSphere: () =>
                assert.fail('visible beds need no projection'),
        }),
        true,
    );
});

test('a zoom only releases the background once its largest clump reaches sprite size', () => {
    const groups = [
        {
            raisedBedId: 2,
            fields: [
                { fieldKey: 'a', extent: 0.5 },
                { fieldKey: 'b', extent: 1 },
            ],
            bounds: new THREE.Sphere(),
        },
    ];
    const far = { level: 'far', requestedLevel: 'far', visible: true } as const;
    const covered = getPlantFocusCoverage(
        groups,
        1,
        new Map([
            ['a', far],
            ['b', far],
        ]),
        (field) => field.extent,
    );
    assert.ok(covered);
    const frame = {
        projection: new THREE.Matrix4(),
        viewport: { height: 30, width: 20 },
        zoom: 1,
        intersectsSphere: () => false,
    };
    assert.ok(covered(frame));
    assert.equal(covered({ ...frame, zoom: 0 }), false);
    frame.viewport.height = 32;
    assert.equal(covered(frame), false);
});

const overview = {
    currentLevel: 'far',
    focusActive: false,
    isSelectedRaisedBed: false,
    nearPixels: getGeneratedPlantDetailPolicy('medium').nearPixels,
} as const;

test('selected raised beds keep exact detail and background plants stay on cards during close-up', () => {
    assert.equal(
        resolveGeneratedPlantFieldLod({
            ...overview,
            focusActive: true,
            isSelectedRaisedBed: true,
            projectedPixels: 1,
        }),
        'near',
    );
    assert.equal(
        resolveGeneratedPlantFieldLod({
            ...overview,
            currentLevel: 'near',
            focusActive: true,
            projectedPixels: 300,
        }),
        'mid',
    );
});

test('one zoom step at 180 no longer promotes the entire mixed bed', () => {
    const camera = new THREE.OrthographicCamera(-640, 640, 360, -360);
    for (const zoom of [179, 180]) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        const frame = getCameraFrame(camera, { width: 1280, height: 720 });
        const at = new THREE.Vector3(0, 0, -1);
        assert.deepEqual(
            [0.07, 0.35, 0.7].map((extent) =>
                resolveGeneratedPlantFieldLod({
                    ...overview,
                    projectedPixels: projectGeneratedPlantSize(
                        frame,
                        at,
                        extent,
                    ),
                }),
            ),
            ['far', 'mid', 'near'],
        );
    }
});

test('a perspective view resolves the same crop by distance to the camera', () => {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.01, 100);
    const frame = getCameraFrame(camera, { width: 1280, height: 720 });
    const projected = (z: number) =>
        projectGeneratedPlantSize(frame, new THREE.Vector3(0, 0, z), 0.3);
    assert.ok(Math.abs(projected(-2) - projected(-1) / 2) < 0.0001);
    assert.equal(projected(1), 0);
    assert.equal(projected(0), 0);
});

test('cards and geometry have distinct entry and exit sizes across quality tiers', () => {
    const resolve = (
        projectedPixels: number,
        currentLevel: 'far' | 'mid' | 'near',
        tier: 'medium' | 'low' | 'high' = 'medium',
    ) =>
        resolveGeneratedPlantFieldLod({
            ...overview,
            currentLevel,
            projectedPixels,
            nearPixels: getGeneratedPlantDetailPolicy(tier).nearPixels,
        });
    assert.equal(resolve(14, 'far'), 'far');
    assert.equal(resolve(16, 'far'), 'mid');
    assert.equal(resolve(14, 'mid'), 'mid');
    assert.equal(resolve(11, 'mid'), 'far');
    assert.equal(resolve(70, 'mid'), 'mid');
    assert.equal(resolve(70, 'near'), 'near');
    assert.equal(resolve(62, 'near'), 'mid');
    assert.equal(resolve(70, 'mid', 'high'), 'near');
    assert.equal(resolve(82, 'mid', 'low'), 'mid');
    assert.equal(resolve(100, 'mid', 'low'), 'near');
});

test('raised-bed bounds cover field spread and tall plants', () => {
    const bounds = buildGeneratedPlantRaisedBedBounds([
        {
            approximatePlantHeight: 0.5,
            position: [0, -0.75, 0],
        },
        {
            approximatePlantHeight: 2,
            position: [1, -0.75, 0],
        },
    ]);

    assert.equal(
        bounds.containsPoint(new THREE.Vector3(-0.4, -0.75, -0.4)),
        true,
    );
    assert.equal(bounds.containsPoint(new THREE.Vector3(1.4, 1.25, 0.4)), true);
});

test('offscreen groups are rejected while the selected group bypasses culling', () => {
    const frustum = new THREE.Frustum(
        new THREE.Plane(new THREE.Vector3(1, 0, 0), 1),
        new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1),
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 1),
        new THREE.Plane(new THREE.Vector3(0, -1, 0), 1),
        new THREE.Plane(new THREE.Vector3(0, 0, 1), 1),
        new THREE.Plane(new THREE.Vector3(0, 0, -1), 1),
    );
    const offscreenBounds = new THREE.Sphere(new THREE.Vector3(10, 0, 0), 0.5);

    assert.equal(
        isGeneratedPlantRaisedBedGroupVisible({
            bounds: offscreenBounds,
            focusActive: false,
            frustum,
            isSelectedRaisedBed: false,
        }),
        false,
    );
    assert.equal(
        isGeneratedPlantRaisedBedGroupVisible({
            bounds: offscreenBounds,
            focusActive: true,
            frustum,
            isSelectedRaisedBed: true,
        }),
        true,
    );
});

test('selected exact batches are bed-local while background batches stay shared', () => {
    assert.notEqual(
        getGeneratedPlantBatchKey({
            focused: true,
            lodLevel: 'near',
            plantType: 'tomato',
            raisedBedId: 29,
        }),
        getGeneratedPlantBatchKey({
            focused: true,
            lodLevel: 'near',
            plantType: 'tomato',
            raisedBedId: 1,
        }),
    );
    assert.equal(
        getGeneratedPlantBatchKey({
            focused: false,
            lodLevel: 'near',
            plantType: 'tomato',
            raisedBedId: 29,
        }),
        getGeneratedPlantBatchKey({
            focused: false,
            lodLevel: 'near',
            plantType: 'tomato',
            raisedBedId: 1,
        }),
    );
});
