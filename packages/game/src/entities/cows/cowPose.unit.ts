import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { Mesh, type Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { defaultGameCameraPosition } from '../../gameCamera';
import {
    idleBreathingAmplitudes,
    idleBreathingPeriod,
} from '../../scene/idleBreathing';
import { cowGrazePose, getCowPoseTargets } from './cowPose';

type CowPoseTargets = ReturnType<typeof getCowPoseTargets>;

async function loadCowModel() {
    const bytes = await readFile(
        new URL(
            '../../../../../apps/garden/public/assets/models/Cow.glb',
            import.meta.url,
        ),
    );
    const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        '',
    );
    return scene;
}

function node(root: Object3D, name: string) {
    const object = root.getObjectByName(name);
    assert.ok(object, `Missing ${name}`);
    return object;
}

/** Writes the head, neck and body offsets as `updateCowPose` settles on them. */
function applyCowPose(root: Object3D, targets: CowPoseTargets) {
    const body = node(root, 'Cow_BodyPivot');
    const neck = node(root, 'Cow_NeckPivot');
    const head = node(root, 'Cow_HeadPivot');
    body.position.y += targets.bodyPositionY;
    body.scale.multiply(
        new Vector3(targets.bodyScaleX, targets.bodyScaleY, targets.bodyScaleZ),
    );
    neck.position.y += targets.neckPositionY;
    neck.position.z += targets.neckPositionZ;
    neck.rotation.x += targets.neckRotationX;
    head.rotation.x += targets.headRotationX;
    head.rotation.z += targets.headRotationZ;
    root.updateMatrixWorld(true);
}

function meshOf(root: Object3D, name: string) {
    const object = node(root, name);
    assert.ok(object instanceof Mesh, `${name} must be a mesh`);
    return object;
}

function lowestPoint(root: Object3D, names: string[]) {
    const point = new Vector3();
    let lowest = Number.POSITIVE_INFINITY;
    for (const name of names) {
        const mesh = meshOf(root, name);
        const positions = mesh.geometry.getAttribute('position');
        for (let index = 0; index < positions.count; index += 1) {
            point.fromBufferAttribute(positions, index);
            lowest = Math.min(lowest, point.applyMatrix4(mesh.matrixWorld).y);
        }
    }
    return lowest;
}

/** Area-weighted outward direction of a mesh in model space. */
function facing(root: Object3D, name: string) {
    const mesh = meshOf(root, name);
    const positions = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    assert.ok(index, `${name} must be indexed`);
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    const sum = new Vector3();
    for (let triangle = 0; triangle < index.count; triangle += 3) {
        a.fromBufferAttribute(positions, index.getX(triangle));
        b.fromBufferAttribute(positions, index.getX(triangle + 1));
        c.fromBufferAttribute(positions, index.getX(triangle + 2));
        a.applyMatrix4(mesh.matrixWorld);
        b.applyMatrix4(mesh.matrixWorld);
        c.applyMatrix4(mesh.matrixWorld);
        sum.add(b.sub(a).cross(c.sub(a)));
    }
    return sum.normalize();
}

const soles = ['Cow_Hoof_FL', 'Cow_Hoof_FR', 'Cow_Hoof_RL', 'Cow_Hoof_RR'];
const muzzle = ['Cow_Muzzle', 'Cow_Nostrils'];
const eyes = ['Cow_Eye_L', 'Cow_Eye_R'];

/**
 * Toward the default game camera from a cow that looks straight at it: the
 * camera's elevation, with the horizontal part along the cow's facing (+Z in
 * model space).
 */
function towardCamera() {
    const [x, y, z] = defaultGameCameraPosition;
    return new Vector3(0, y, Math.hypot(x, z)).normalize();
}

function grazeTargets(breathAmplitude = 0, now = 0) {
    return getCowPoseTargets({
        behavior: 'graze',
        breathAmplitude,
        moving: false,
        now,
        trot: false,
        walkPhase: 0,
    });
}

describe('cow procedural pose targets', () => {
    it('combines breathing, ear/head motion, and tail swats while idle', () => {
        const now = Math.PI / (2 * 1.8);
        const pose = getCowPoseTargets({
            behavior: 'idle',
            moving: false,
            now,
            trot: false,
            walkPhase: 0,
        });

        assert.notEqual(pose.bodyScaleZ, 1);
        assert.notEqual(pose.earRotationZ, 0);
        assert.notEqual(pose.headRotationX, 0);
        assert.ok(pose.tailTipRotationY > pose.tailBaseRotationY);
    });

    it('lowers the neck to graze and moves the jaw while chewing cud', () => {
        const grazing = getCowPoseTargets({
            behavior: 'graze',
            moving: false,
            now: 0,
            trot: false,
            walkPhase: 0,
        });
        const chewing = getCowPoseTargets({
            behavior: 'chew-cud',
            moving: false,
            now: Math.PI / (2 * 4.2),
            trot: false,
            walkPhase: 0,
        });

        assert.equal(grazing.neckRotationX, cowGrazePose.neckRotationX);
        assert.equal(grazing.headRotationX, cowGrazePose.headRotationX);
        assert.equal(grazing.neckPositionY, cowGrazePose.neckPositionY);
        assert.equal(grazing.neckPositionZ, cowGrazePose.neckPositionZ);
        // The face looks about 40° down, not the 64° that showed only the crown.
        const facePitch = -(grazing.neckRotationX + grazing.headRotationX);
        assert.ok(
            facePitch > (35 * Math.PI) / 180 &&
                facePitch < (45 * Math.PI) / 180,
            `face pitch ${(facePitch * 180) / Math.PI}°`,
        );
        assert.ok(chewing.jawRotationY > 0.09);
        assert.equal(Math.abs(chewing.neckPositionY), 0);
        assert.equal(Math.abs(chewing.neckRotationX), 0);
    });

    it('brings the grazing muzzle to the grass without sinking it, breathing included', async () => {
        const rest = await loadCowModel();
        rest.updateMatrixWorld(true);
        const ground = lowestPoint(rest, soles);
        const grazing = await loadCowModel();
        applyCowPose(grazing, grazeTargets());
        const muzzleHeight = lowestPoint(grazing, muzzle) - ground;

        // Model units; the cow is drawn at 0.59, so this is 0.006 to 0.035
        // game units above the grass the hoof soles stand on (the model
        // rests its muzzle 0.045 above the soles, 0.026 game units).
        assert.ok(
            muzzleHeight > 0.01 && muzzleHeight < 0.06,
            `muzzle ${muzzleHeight} above the soles`,
        );
        assert.equal(lowestPoint(grazing, soles), ground);

        // At the top of a breath the body pivot stretches, lowering the head
        // with the feet (GAME_ART.md, "Known exceptions"); the muzzle still
        // stays above the ground the cow stands on.
        const inhale = await loadCowModel();
        const breath = grazeTargets(
            idleBreathingAmplitudes.animal,
            idleBreathingPeriod(0) / 4,
        );
        assert.ok(
            Math.abs(breath.bodyScaleY - 1 - idleBreathingAmplitudes.animal) <
                1e-9,
        );
        applyCowPose(inhale, breath);
        assert.ok(lowestPoint(inhale, muzzle) - ground > 0);
    });

    it('keeps the grazing eyes turned toward the default game camera', async () => {
        const camera = towardCamera();
        const rest = await loadCowModel();
        rest.updateMatrixWorld(true);
        const grazing = await loadCowModel();
        applyCowPose(grazing, grazeTargets());
        const steepGraze = await loadCowModel();
        applyCowPose(steepGraze, {
            ...grazeTargets(),
            headRotationX: -0.62,
            neckPositionY: 0,
            neckPositionZ: 0,
            neckRotationX: -0.5,
        });

        for (const eye of eyes) {
            const atRest = facing(rest, eye).dot(camera);
            const grazed = facing(grazing, eye).dot(camera);
            const crownOnly = facing(steepGraze, eye).dot(camera);
            // The cosine of the angle between the eye and the camera sets how
            // much of the eye shows: about half the rest view while grazing;
            // the old 64° pitch turned the eyes nearly edge-on.
            assert.ok(grazed > 0.45 * atRest, `${eye}: ${grazed} of ${atRest}`);
            assert.ok(crownOnly < 0.25 * atRest, `${eye}: ${crownOnly}`);
        }
    });

    it('uses a stronger diagonal gait and body weight shift for the heavy trot', () => {
        const walking = getCowPoseTargets({
            behavior: 'roam',
            moving: true,
            now: 0,
            trot: false,
            walkPhase: Math.PI / 4,
        });
        const trotting = getCowPoseTargets({
            behavior: 'trot',
            moving: true,
            now: 0,
            trot: true,
            walkPhase: Math.PI / 4,
        });

        assert.ok(
            Math.abs(trotting.legRotations[0] ?? 0) >
                Math.abs(walking.legRotations[0] ?? 0),
        );
        assert.ok(trotting.bodyPositionY > walking.bodyPositionY);
    });
});
