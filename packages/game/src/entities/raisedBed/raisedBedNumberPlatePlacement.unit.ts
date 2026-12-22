import assert from 'node:assert/strict';
import test from 'node:test';
import { getRaisedBedFootprintSegments } from '../../utils/raisedBedBlocks';
import {
    getRaisedBedNumberPlateTransform,
    getRaisedBedNumberPlateWidth,
    type RaisedBedNumberPlatePlacement,
    raisedBedNumberPlateDepth,
    raisedBedNumberPlateHeight,
    resolveRaisedBedNumberPlateFace,
    resolveRaisedBedNumberPlateLabel,
} from './raisedBedNumberPlatePlacement';

function platesOfBed(
    blockRotation: number,
    worldRotation: number,
    placement?: RaisedBedNumberPlatePlacement,
) {
    return getRaisedBedFootprintSegments(blockRotation).flatMap((segment) => {
        const face = resolveRaisedBedNumberPlateFace(
            segment.shapeRotation,
            worldRotation,
            placement,
        );
        return face ? [{ blockIndex: segment.blockIndex, face }] : [];
    });
}

test('a raised bed carries exactly one number plate in every view', () => {
    for (const blockRotation of [0, 1, 2, 3]) {
        for (const worldRotation of [-5, -1, 0, 1, 2, 3, 4, 7]) {
            assert.equal(
                platesOfBed(blockRotation, worldRotation).length,
                1,
                `bed turn ${blockRotation}, camera turn ${worldRotation}`,
            );
        }
    }
});

test('Farm places one plate on the nearer short end through every bed and camera turn', () => {
    // At home the camera looks from -x, -z. Turn it through the four corners.
    for (const [worldRotation, camera] of [
        { x: -1, z: -1 },
        { x: -1, z: 1 },
        { x: 1, z: 1 },
        { x: 1, z: -1 },
    ].entries()) {
        for (const blockRotation of [0, 1, 2, 3]) {
            const nearBlock =
                blockRotation % 2 ? Number(camera.x < 0) : Number(camera.z > 0);
            assert.deepEqual(
                platesOfBed(blockRotation, worldRotation, 'short-end'),
                [{ blockIndex: nearBlock, face: 'end' }],
            );
        }
    }
});

test('the plate hangs on the wall that faces the lower right of the screen', () => {
    // A bed along x (block rotation 1) shows the camera of quarter turn 0
    // its -x short end on the lower right, and each camera turn moves the
    // plate one wall on: long side, far short end, other long side.
    assert.deepEqual(
        [0, 1, 2, 3].map((worldRotation) => platesOfBed(1, worldRotation)),
        [
            [{ blockIndex: 1, face: 'end' }],
            [{ blockIndex: 0, face: 'side' }],
            [{ blockIndex: 0, face: 'end' }],
            [{ blockIndex: 1, face: 'side' }],
        ],
    );
    // A bed along z (block rotation 0) shows a long side there first.
    assert.deepEqual(
        [0, 1, 2, 3].map((worldRotation) => platesOfBed(0, worldRotation)),
        [
            [{ blockIndex: 1, face: 'side' }],
            [{ blockIndex: 1, face: 'end' }],
            [{ blockIndex: 0, face: 'side' }],
            [{ blockIndex: 0, face: 'end' }],
        ],
    );
});

test('camera turns wrap and unfinished values fall back to the home view', () => {
    assert.deepEqual(platesOfBed(1, 4), platesOfBed(1, 0));
    assert.deepEqual(platesOfBed(1, -1), platesOfBed(1, 3));
    assert.deepEqual(platesOfBed(1, Number.NaN), platesOfBed(1, 0));
});

test('the plate sits in the upper right corner of its wall, outside the frame', () => {
    const width = getRaisedBedNumberPlateWidth('42');
    const end = getRaisedBedNumberPlateTransform('end', width);
    const side = getRaisedBedNumberPlateTransform('side', width);
    const wallTop = -1 + 0.3;
    const postInnerEdge = 0.32;
    const plankFace = 0.48;

    for (const { position } of [end, side]) {
        const top = position[1] + raisedBedNumberPlateHeight / 2;
        assert.ok(top <= wallTop, 'the plate stays under the wall top');
        assert.ok(top > wallTop - 0.04, 'the plate hangs near the wall top');
        assert.ok(
            position[1] - raisedBedNumberPlateHeight / 2 > -1,
            'the plate clears the floor',
        );
    }

    // On the short end the viewer's right is the segment's +z, on the -z
    // long side it is the segment's -x: the plate stops just short of the
    // corner post on that side and stands proud of the planks.
    const endRightEdge = end.position[2] + width / 2;
    assert.ok(endRightEdge < postInnerEdge && endRightEdge > 0.28);
    assert.ok(end.position[2] - width / 2 > -postInnerEdge);
    assert.ok(-end.position[0] + raisedBedNumberPlateDepth / 2 > plankFace);
    assert.ok(-end.position[0] - raisedBedNumberPlateDepth / 2 < plankFace);
    assert.equal(end.rotationY, -Math.PI / 2);

    const sideRightEdge = -side.position[0] + width / 2;
    assert.ok(sideRightEdge < postInnerEdge && sideRightEdge > 0.28);
    assert.ok(-side.position[2] + raisedBedNumberPlateDepth / 2 > plankFace);
    assert.ok(-side.position[2] - raisedBedNumberPlateDepth / 2 < plankFace);
    assert.equal(side.rotationY, Math.PI);
});

test('the plate grows with the number and still fits between the posts', () => {
    const widths = ['7', '42', '128', '1024', '10245'].map(
        getRaisedBedNumberPlateWidth,
    );
    assert.equal(widths[0], widths[1]);
    assert.ok((widths[1] ?? 0) < (widths[2] ?? 0));
    assert.ok((widths[2] ?? 0) < (widths[3] ?? 0));
    assert.equal(widths[3], widths[4]);
    // 0.64 of plank shows between the two posts of a short end.
    assert.ok(Math.max(...widths) <= 0.6);
});

test('a bed without a physical id has no plate label', () => {
    assert.equal(resolveRaisedBedNumberPlateLabel(null), null);
    assert.equal(resolveRaisedBedNumberPlateLabel(undefined), null);
    assert.equal(resolveRaisedBedNumberPlateLabel('   '), null);
    assert.equal(resolveRaisedBedNumberPlateLabel(' 42 '), '42');
});
