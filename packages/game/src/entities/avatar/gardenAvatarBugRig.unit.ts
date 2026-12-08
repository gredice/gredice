import assert from 'node:assert/strict';
import test from 'node:test';
import { Object3D, Vector3 } from 'three';
import {
    animateGardenAvatarRig,
    prepareGardenAvatarModel,
} from './GardenAvatar';

const restPose = {
    crouchAmount: 0,
    delta: 10,
    distanceWalked: 0,
    elapsed: 0,
    grounded: true,
    headPitch: 0,
    walkAmount: 0,
};

function assertNear(actual: number, expected: number) {
    assert.ok(
        Math.abs(actual - expected) < 1e-10,
        `Expected ${actual} to be near ${expected}`,
    );
}

const seatLift = 0.2;

function createBugHierarchy(
    assetName:
        | 'BumblebeeAvatar'
        | 'ButterflyAvatar'
        | 'GardenFrogAvatar'
        | 'LadybugAvatar',
    bodyY: number,
) {
    function addPivot(
        parent: Object3D,
        name: string,
        x: number,
        y: number,
        z: number,
    ) {
        const pivot = new Object3D();
        pivot.name = `${assetName}_${name}`;
        pivot.position.set(x, y, z);
        parent.add(pivot);
        return pivot;
    }

    const scene = new Object3D();
    const root = addPivot(scene, 'Root', 0, 0, 0);
    const body = addPivot(root, 'BodyPivot', 0, bodyY, 0);
    const head = addPivot(body, 'HeadPivot', 0, 0.12, -0.32);
    return { addPivot, body, head, scene };
}

function createFlyer(assetName: 'BumblebeeAvatar' | 'ButterflyAvatar') {
    const { addPivot, body, head, scene } = createBugHierarchy(assetName, 1);
    const wingLeft = addPivot(body, 'WingPivot_L', -0.1, 0.26, 0.02);
    const wingRight = addPivot(body, 'WingPivot_R', 0.1, 0.26, 0.02);
    const { rig, shadowOnlyMaterial } = prepareGardenAvatarModel(
        scene,
        assetName,
    );
    shadowOnlyMaterial.dispose();
    assert.ok(rig.kind === 'flyer');

    return { body, head, rig, wingLeft, wingRight };
}

function createCrawler() {
    const assetName = 'LadybugAvatar';
    const { addPivot, body, head, scene } = createBugHierarchy(assetName, 0.36);
    const elytraLeft = addPivot(body, 'ElytraPivot_L', -0.03, 0.2, -0.2);
    const elytraRight = addPivot(body, 'ElytraPivot_R', 0.03, 0.2, -0.2);
    const legs = [
        {
            side: -1,
            tripod: 'A',
            object: addPivot(body, 'LegPivot_L1', -0.2, -0.14, -0.2),
        },
        {
            side: -1,
            tripod: 'B',
            object: addPivot(body, 'LegPivot_L2', -0.22, -0.14, 0),
        },
        {
            side: -1,
            tripod: 'A',
            object: addPivot(body, 'LegPivot_L3', -0.2, -0.14, 0.2),
        },
        {
            side: 1,
            tripod: 'B',
            object: addPivot(body, 'LegPivot_R1', 0.2, -0.14, -0.2),
        },
        {
            side: 1,
            tripod: 'A',
            object: addPivot(body, 'LegPivot_R2', 0.22, -0.14, 0),
        },
        {
            side: 1,
            tripod: 'B',
            object: addPivot(body, 'LegPivot_R3', 0.2, -0.14, 0.2),
        },
    ];
    const { rig, shadowOnlyMaterial } = prepareGardenAvatarModel(
        scene,
        assetName,
    );
    shadowOnlyMaterial.dispose();
    assert.ok(rig.kind === 'crawler');

    return { body, elytraLeft, elytraRight, head, legs, rig };
}

function createHopper() {
    const { addPivot, body, head, scene } = createBugHierarchy(
        'GardenFrogAvatar',
        0.32,
    );
    const frontLegs = [
        {
            side: -1,
            object: addPivot(body, 'FrontLegPivot_L', -0.16, -0.02, -0.2),
        },
        {
            side: 1,
            object: addPivot(body, 'FrontLegPivot_R', 0.16, -0.02, -0.2),
        },
    ];
    const hindLegs = [
        {
            side: -1,
            object: addPivot(body, 'HindLegPivot_L', -0.22, -0.1, 0.12),
        },
        {
            side: 1,
            object: addPivot(body, 'HindLegPivot_R', 0.22, -0.1, 0.12),
        },
    ];
    const { rig, shadowOnlyMaterial } = prepareGardenAvatarModel(
        scene,
        'GardenFrogAvatar',
    );
    shadowOnlyMaterial.dispose();
    assert.ok(rig.kind === 'hopper');

    return { body, frontLegs, head, hindLegs, rig };
}

function tipOffset(object: Object3D, tip: Vector3) {
    return object.localToWorld(tip).sub(object.getWorldPosition(new Vector3()));
}

test('bug rigs resolve their named animated pivots and capture local rest transforms', () => {
    for (const assetName of [
        'BumblebeeAvatar',
        'ButterflyAvatar',
    ] satisfies Array<Parameters<typeof createFlyer>[0]>) {
        const { body, head, rig, wingLeft, wingRight } = createFlyer(assetName);
        for (const [pivot, node] of [
            [rig.body, body],
            [rig.head, head],
            [rig.wingLeft, wingLeft],
            [rig.wingRight, wingRight],
        ] satisfies Array<[typeof rig.body, Object3D]>) {
            assert.equal(pivot?.object, node);
            assert.deepEqual(pivot?.restPosition, node.position);
            assert.ok(pivot?.restRotation.equals(node.rotation));
        }
    }

    const { body, elytraLeft, elytraRight, head, legs, rig } = createCrawler();
    assert.equal(rig.legs.length, 6);
    const legPivotsByObject = new Map(
        rig.legs.map(({ pivot }) => [pivot?.object, pivot]),
    );
    for (const [pivot, node] of [
        [rig.body, body],
        [rig.head, head],
        [rig.elytraLeft, elytraLeft],
        [rig.elytraRight, elytraRight],
    ] satisfies Array<[typeof rig.body, Object3D]>) {
        assert.equal(pivot?.object, node);
        assert.deepEqual(pivot?.restPosition, node.position);
        assert.ok(pivot?.restRotation.equals(node.rotation));
    }
    for (const { object } of legs) {
        const pivot = legPivotsByObject.get(object);
        assert.ok(pivot);
        assert.deepEqual(pivot.restPosition, object.position);
        assert.ok(pivot.restRotation.equals(object.rotation));
    }

    const hopper = createHopper();
    assert.equal(hopper.rig.body?.object, hopper.body);
    assert.equal(hopper.rig.head?.object, hopper.head);
    assert.deepEqual(
        hopper.rig.frontLegs.map(({ pivot, side }) => [pivot?.object, side]),
        hopper.frontLegs.map(({ object, side }) => [object, side]),
    );
    assert.deepEqual(
        hopper.rig.hindLegs.map(({ pivot, side }) => [pivot?.object, side]),
        hopper.hindLegs.map(({ object, side }) => [object, side]),
    );
});

test('flyer wing tips rise on both sides and use each species beat and sweep', () => {
    const species = [
        {
            assetName: 'BumblebeeAvatar',
            beat: 30,
            sweep: 0.55,
            lift: 0.1,
            perchedLift: 0.1,
        },
        {
            assetName: 'ButterflyAvatar',
            beat: 11,
            sweep: 0.7,
            lift: 0.3,
            perchedLift: 0.9,
        },
    ] satisfies Array<{
        assetName: Parameters<typeof createFlyer>[0];
        beat: number;
        sweep: number;
        lift: number;
        perchedLift: number;
    }>;

    for (const { assetName, beat, sweep, lift, perchedLift } of species) {
        const { body, head, rig, wingLeft, wingRight } = createFlyer(assetName);
        const elapsed = Math.PI / (2 * beat);
        const delta = 0.02;
        // The first frame takes the pose outright; later frames ease.
        animateGardenAvatarRig({ ...restPose, delta, elapsed: 0, rig });
        assertNear(wingRight.rotation.z, lift);
        animateGardenAvatarRig({ ...restPose, delta, elapsed, rig });
        assertNear(
            wingRight.rotation.z,
            lift + sweep * (1 - Math.exp(-12 * delta)),
        );

        animateGardenAvatarRig({ ...restPose, elapsed, rig });
        assertNear(wingLeft.rotation.z, -(lift + sweep));
        assertNear(wingRight.rotation.z, lift + sweep);
        const leftTip = wingLeft.localToWorld(new Vector3(-0.5, 0, 0));
        const rightTip = wingRight.localToWorld(new Vector3(0.5, 0, 0));
        assert.ok(leftTip.y > wingLeft.getWorldPosition(new Vector3()).y);
        assert.ok(rightTip.y > wingRight.getWorldPosition(new Vector3()).y);

        animateGardenAvatarRig({
            ...restPose,
            crouchAmount: 0.4,
            elapsed,
            grounded: false,
            headPitch: 1,
            rig,
            walkAmount: 0.8,
        });
        assertNear(
            wingRight.rotation.z,
            lift + sweep * Math.sin(1.35 * beat * elapsed),
        );
        assertNear(body.position.y, 1 + 0.05 * Math.sin(2.4 * elapsed) - 0.12);
        assertNear(body.rotation.x, -0.24 * 0.8 + 0.12);
        assertNear(body.rotation.z, 0.04 * Math.sin(1.3 * elapsed));
        assertNear(head.rotation.x, 0.41);

        animateGardenAvatarRig({
            ...restPose,
            crouchAmount: 1,
            elapsed: 0.5,
            rig,
            seated: true,
            walkAmount: 1,
        });
        assertNear(
            wingRight.rotation.z,
            perchedLift + 0.18 * Math.sin(2.2 * 0.5),
        );
        assertNear(body.rotation.x, 0);
        assertNear(
            body.position.y,
            1 + 0.05 * Math.sin(2.4 * 0.5) - 0.3 + seatLift,
        );
    }
});

test('crawler alternates tripod lifts and each leg swings its tip forward', () => {
    const { legs, rig } = createCrawler();
    for (const [tripod, distance] of [
        ['A', 0],
        ['B', 0.15],
    ] satisfies Array<[string, number]>) {
        animateGardenAvatarRig({
            ...restPose,
            distanceWalked: distance,
            rig,
            walkAmount: 1,
        });
        for (const { object, side, tripod: legTripod } of legs) {
            const tip = object.localToWorld(new Vector3(side * 0.3, 0, 0));
            const pivot = object.getWorldPosition(new Vector3());
            assertNear(
                tip.y - pivot.y,
                legTripod === tripod ? 0.3 * Math.sin(0.35) : 0,
            );
        }

        animateGardenAvatarRig({
            ...restPose,
            distanceWalked: distance + 0.075,
            rig,
            walkAmount: 1,
        });
        for (const { object, side, tripod: legTripod } of legs) {
            const tip = object.localToWorld(new Vector3(side * 0.3, 0, 0));
            const pivot = object.getWorldPosition(new Vector3());
            const direction = legTripod === tripod ? -1 : 1;
            assertNear(tip.z - pivot.z, direction * 0.3 * Math.sin(0.42));
        }
    }
});

test('crawler splays while crouching and tucks its legs when seated', () => {
    const { body, head, legs, rig } = createCrawler();
    animateGardenAvatarRig({
        ...restPose,
        crouchAmount: 1,
        headPitch: -1,
        rig,
        walkAmount: 1,
    });
    assertNear(body.position.y, 0.36 - 0.04);
    assertNear(head.rotation.x, -0.4 * 0.82);
    for (const { object, side, tripod } of legs) {
        assertNear(
            object.rotation.z,
            side * (0.25 + (tripod === 'A' ? 0.35 : 0)),
        );
    }

    animateGardenAvatarRig({
        ...restPose,
        crouchAmount: 1,
        distanceWalked: 0.075,
        rig,
        seated: true,
        walkAmount: 1,
    });
    assertNear(body.position.y, 0.36 - 0.15 + seatLift);
    for (const { object, side } of legs) {
        assertNear(object.rotation.y, 0);
        assertNear(object.rotation.z, side * 0.5);
    }
});

test('crawler elytra open in the air and close on the ground', () => {
    const { elytraLeft, elytraRight, rig } = createCrawler();
    animateGardenAvatarRig({ ...restPose, grounded: false, rig });
    assertNear(elytraLeft.rotation.x, -0.35);
    assertNear(elytraRight.rotation.x, -0.35);
    assertNear(elytraLeft.rotation.z, -0.85);
    assertNear(elytraRight.rotation.z, 0.85);

    animateGardenAvatarRig({ ...restPose, rig });
    assertNear(elytraLeft.rotation.x, 0);
    assertNear(elytraRight.rotation.x, 0);
    assertNear(elytraLeft.rotation.z, 0);
    assertNear(elytraRight.rotation.z, 0);
});

test('hopper hops: the body rises mid-hop, hind legs kick back and front legs reach forward', () => {
    const { body, frontLegs, hindLegs, rig } = createHopper();
    for (const distance of [0, 1, 2]) {
        animateGardenAvatarRig({
            ...restPose,
            distanceWalked: distance,
            rig,
            walkAmount: 1,
        });
        assertNear(body.position.y, 0.32);
        assertNear(body.rotation.x, 0);
        for (const { object } of [...frontLegs, ...hindLegs]) {
            assertNear(object.rotation.x, 0);
        }
    }

    animateGardenAvatarRig({
        ...restPose,
        distanceWalked: 1.5,
        rig,
        walkAmount: 1,
    });
    assertNear(body.position.y, 0.32 + 0.28);
    assertNear(body.rotation.x, 0);
    for (const { object } of hindLegs) {
        const tip = tipOffset(object, new Vector3(0, -0.2, 0));
        assertNear(tip.z, 0.2 * Math.sin(0.9));
    }
    for (const { object } of frontLegs) {
        const tip = tipOffset(object, new Vector3(0, -0.3, 0));
        assertNear(tip.z, -0.3 * Math.sin(0.5));
    }

    animateGardenAvatarRig({
        ...restPose,
        distanceWalked: 0.25,
        rig,
        walkAmount: 0.5,
    });
    assertNear(body.position.y, 0.32 + 0.28 * Math.sin(Math.PI / 4) * 0.5);
    assertNear(body.rotation.x, 0.2 * 0.5);
    assert.ok(tipOffset(body, new Vector3(0, 0, -0.4)).y > 0);

    animateGardenAvatarRig({
        ...restPose,
        distanceWalked: 0.75,
        rig,
        walkAmount: 1,
    });
    assertNear(body.rotation.x, -0.2);
    assert.ok(tipOffset(body, new Vector3(0, 0, -0.4)).y < 0);
});

test('hopper stretches out in a jump and looks with its head', () => {
    const { body, frontLegs, head, hindLegs, rig } = createHopper();
    animateGardenAvatarRig({
        ...restPose,
        distanceWalked: 0.5,
        grounded: false,
        headPitch: -0.5,
        rig,
        walkAmount: 1,
    });
    assertNear(body.position.y, 0.32);
    assertNear(body.rotation.x, 0.18);
    assertNear(head.rotation.x, -0.25);
    for (const { object } of hindLegs) {
        assertNear(object.rotation.x, -0.9);
    }
    for (const { object } of frontLegs) {
        assertNear(object.rotation.x, 0.5);
    }
});

test('hopper splays its legs while crouching and sits up when seated', () => {
    const { body, frontLegs, hindLegs, rig } = createHopper();
    animateGardenAvatarRig({ ...restPose, crouchAmount: 1, rig });
    assertNear(body.position.y, 0.32 - 0.03);
    for (const { object, side } of [...frontLegs, ...hindLegs]) {
        assertNear(object.rotation.z, side * 0.5);
        const tip = tipOffset(object, new Vector3(0, -0.2, 0));
        assert.ok(tip.x * side > 0);
        assert.ok(tip.y > -0.2);
    }

    animateGardenAvatarRig({
        ...restPose,
        crouchAmount: 1,
        distanceWalked: 0.5,
        rig,
        seated: true,
        walkAmount: 1,
    });
    assertNear(body.position.y, 0.32 + seatLift);
    assertNear(body.rotation.x, 0.12);
    for (const { object } of frontLegs) {
        assertNear(object.rotation.x, -0.12);
        assertNear(object.rotation.z, 0);
    }
    for (const { object } of hindLegs) {
        assertNear(object.rotation.x, 0);
        assertNear(object.rotation.z, 0);
    }
});

test('a model put on mid-pose takes that pose on its first frame', () => {
    const { body, frontLegs, rig } = createHopper();
    animateGardenAvatarRig({
        ...restPose,
        crouchAmount: 1,
        delta: 1 / 60,
        rig,
        seated: true,
    });
    assertNear(body.position.y, 0.32 + seatLift);
    assertNear(body.rotation.x, 0.12);
    for (const { object } of frontLegs) {
        assertNear(object.rotation.x, -0.12);
    }

    animateGardenAvatarRig({ ...restPose, delta: 1 / 60, rig });
    const damping = 1 - Math.exp(-12 / 60);
    assertNear(body.position.y, 0.32 + seatLift * (1 - damping));
});
