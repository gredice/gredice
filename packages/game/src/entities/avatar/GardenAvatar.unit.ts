import assert from 'node:assert/strict';
import test from 'node:test';
import { Object3D, Vector3 } from 'three';
import { avatarStrideLength } from '../../audio/leafStepState';
import {
    animateGardenAvatarRig,
    hasGardenAvatarRoamWaitElapsed,
    prepareGardenAvatarModel,
} from './GardenAvatar';

test('initial roaming does not wait for the capped animation clock', () => {
    assert.equal(
        hasGardenAvatarRoamWaitElapsed(undefined, 0.5, () => 3.999),
        false,
    );
    assert.equal(
        hasGardenAvatarRoamWaitElapsed(undefined, 0.5, () => 4),
        true,
    );
});

test('roaming cooldowns after the first request use simulation time', () => {
    assert.equal(
        hasGardenAvatarRoamWaitElapsed(6, 5, () => 20),
        false,
    );
    assert.equal(
        hasGardenAvatarRoamWaitElapsed(6, 6, () => 20),
        true,
    );
});

test('avatar preparation resolves variant pivots and their local rest heights', () => {
    const assetName = 'GardenRobotAvatar';
    const scene = new Object3D();

    function addPivot(parent: Object3D, name: string, y: number) {
        const pivot = new Object3D();
        pivot.name = `${assetName}_${name}`;
        pivot.position.y = y;
        parent.add(pivot);
        return pivot;
    }

    const root = addPivot(scene, 'Root', 5);
    const body = addPivot(root, 'BodyPivot', 0);
    const head = addPivot(root, 'HeadPivot', 1.58);
    const armLeft = addPivot(root, 'ArmPivot_L', 1.34);
    const armRight = addPivot(root, 'ArmPivot_R', 1.34);
    const elbowLeft = addPivot(armLeft, 'ElbowPivot_L', -0.2);
    const elbowRight = addPivot(armRight, 'ElbowPivot_R', -0.2);
    const legLeft = addPivot(root, 'LegPivot_L', 0.6);
    const legRight = addPivot(root, 'LegPivot_R', 0.6);
    const kneeLeft = addPivot(legLeft, 'KneePivot_L', -0.3);
    const kneeRight = addPivot(legRight, 'KneePivot_R', -0.3);

    const { rig, shadowOnlyMaterial } = prepareGardenAvatarModel(
        scene,
        assetName,
    );
    shadowOnlyMaterial.dispose();
    assert.ok(rig.kind === 'figure');
    const { kind, restY, ...pivots } = rig;
    assert.equal(kind, 'figure');
    assert.deepEqual(pivots, {
        armLeft,
        armRight,
        body,
        elbowLeft,
        elbowRight,
        head,
        kneeLeft,
        kneeRight,
        legLeft,
        legRight,
    });
    assert.deepEqual(restY, {
        armLeft: 1.34,
        armRight: 1.34,
        body: 0,
        head: 1.58,
        legLeft: 0.6,
        legRight: 0.6,
    });
});

function createAvatarRig() {
    const armLeft = new Object3D();
    const armRight = new Object3D();
    const body = new Object3D();
    const head = new Object3D();
    const legLeft = new Object3D();
    const legRight = new Object3D();
    const kneeLeft = new Object3D();
    const kneeRight = new Object3D();
    const footLeft = new Object3D();
    const footRight = new Object3D();

    kneeLeft.position.y = -0.3;
    kneeRight.position.y = -0.3;
    footLeft.position.y = -0.3;
    footRight.position.y = -0.3;
    legLeft.add(kneeLeft);
    legRight.add(kneeRight);
    kneeLeft.add(footLeft);
    kneeRight.add(footRight);

    return {
        footLeft,
        footRight,
        rig: {
            kind: 'figure',
            armLeft,
            armRight,
            body,
            elbowLeft: new Object3D(),
            elbowRight: new Object3D(),
            head,
            kneeLeft,
            kneeRight,
            legLeft,
            legRight,
            restY: {
                armLeft: armLeft.position.y,
                armRight: armRight.position.y,
                body: body.position.y,
                head: head.position.y,
                legLeft: legLeft.position.y,
                legRight: legRight.position.y,
            },
        } satisfies Parameters<typeof animateGardenAvatarRig>[0]['rig'],
    };
}

test('seated avatar bends both legs forward with lower legs hanging down', () => {
    const { footLeft, footRight, rig } = createAvatarRig();

    animateGardenAvatarRig({
        crouchAmount: 1,
        delta: 1,
        distanceWalked: 0,
        elapsed: 0,
        grounded: true,
        headPitch: 0,
        rig,
        seated: true,
        walkAmount: 0,
    });

    assert.ok(rig.legLeft.rotation.x > 1);
    assert.ok(rig.legRight.rotation.x > 1);
    assert.ok(rig.kneeLeft.rotation.x < -1);
    assert.ok(rig.kneeRight.rotation.x < -1);
    assert.ok(rig.elbowLeft.rotation.x < -0.3);
    assert.ok(rig.elbowRight.rotation.x < -0.3);

    rig.legLeft.updateWorldMatrix(true, true);
    rig.legRight.updateWorldMatrix(true, true);
    const leftKneePosition = rig.kneeLeft.getWorldPosition(new Vector3());
    const rightKneePosition = rig.kneeRight.getWorldPosition(new Vector3());
    const leftFootPosition = footLeft.getWorldPosition(new Vector3());
    const rightFootPosition = footRight.getWorldPosition(new Vector3());

    assert.ok(leftKneePosition.z < 0);
    assert.ok(rightKneePosition.z < 0);
    assert.ok(leftFootPosition.z < 0);
    assert.ok(rightFootPosition.z < 0);
    assert.ok(leftFootPosition.y < leftKneePosition.y);
    assert.ok(rightFootPosition.y < rightKneePosition.y);
});

test('figure walking and crouching retain the previous pose at any scene time', () => {
    for (const elapsed of [0, 7.25]) {
        const { rig } = createAvatarRig();
        const delta = 0.02;
        const damping = 1 - Math.exp(-12 * delta);

        animateGardenAvatarRig({
            crouchAmount: 0.5,
            delta,
            distanceWalked: avatarStrideLength / 4,
            elapsed,
            grounded: true,
            headPitch: 1,
            rig,
            walkAmount: 0.75,
        });

        const actual = [
            rig.body.position.y,
            rig.body.rotation.z,
            rig.head.position.y,
            rig.head.rotation.x,
            rig.head.rotation.z,
            rig.armLeft.rotation.x,
            rig.armRight.rotation.x,
            rig.elbowLeft.rotation.x,
            rig.elbowRight.rotation.x,
            rig.legLeft.position.y,
            rig.legRight.position.y,
            rig.legLeft.rotation.x,
            rig.legRight.rotation.x,
            rig.kneeLeft.rotation.x,
            rig.kneeRight.rotation.x,
        ];
        const legDrop = -0.41 * (1 - Math.cos(0.41));
        const targets = [
            -0.15875,
            0.0135,
            -0.17,
            0.82,
            -0.009,
            -0.255,
            0.255,
            -0.1856,
            -0.2312,
            legDrop,
            legDrop,
            0.33,
            -0.33,
            0.41,
            0.695,
        ];

        // A rig's first frame takes the pose outright.
        for (const [index, target] of targets.entries()) {
            assert.ok(Math.abs(actual[index] - target) < 1e-10);
        }

        // Later frames ease toward the next pose: standing up from the crouch
        // raises the body 0.17 at the damping rate.
        animateGardenAvatarRig({
            crouchAmount: 0,
            delta,
            distanceWalked: avatarStrideLength / 4,
            elapsed,
            grounded: true,
            headPitch: 1,
            rig,
            walkAmount: 0.75,
        });
        assert.ok(
            Math.abs(rig.body.position.y - (-0.15875 + 0.17 * damping)) < 1e-10,
        );
    }
});
