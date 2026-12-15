import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
    Box3,
    Group,
    Mesh,
    OrthographicCamera,
    Quaternion,
    Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    cameraBearing,
    easeFoxCurl,
    foxCurlSide,
    foxCurlTurnSeconds,
    isCameraCut,
    turnFoxCurl,
} from './winterFoxCurl';
import { createWinterRig } from './winterRig';

const quarter = Math.PI / 2;
const frame = 1 / 60;

// Where `GameCameraRig` puts the garden camera, from its target.
function cameraDirection(worldRotation: number) {
    const azimuth = worldRotation * quarter + Math.PI / 4 + Math.PI;
    return new Vector3(
        Math.sin(azimuth) * Math.hypot(100, 100),
        100,
        Math.cos(azimuth) * Math.hypot(100, 100),
    ).normalize();
}

function gardenCamera(worldRotation: number) {
    const camera = new OrthographicCamera();
    camera.position.copy(cameraDirection(worldRotation)).multiplyScalar(100);
    camera.lookAt(0, 0, 0);
    return camera;
}

async function loadFox() {
    const bytes = readFileSync(
        new URL(
            '../../../../apps/garden/public/assets/models/WinterFox.glb',
            import.meta.url,
        ),
    );
    const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        '',
    );
    const rig = createWinterRig(scene, 'WinterFox', 'winter');
    const actor = new Group();
    actor.add(rig.scene);
    function part(name: string) {
        const node = rig.scene.getObjectByName(`WinterFox_${name}`);
        assert.ok(node instanceof Mesh);
        return node;
    }
    const head = part('Head');
    const tail = part('Tail');
    const tip = part('TailTip');
    const eye = part('EyeL');
    return {
        rig,
        actor,
        head,
        tail,
        tip,
        eye,
        // Fall asleep on `side`: an awake fox takes its side at once.
        sleepOn(side: number, time = 0) {
            rig.pose(time, { rest: 0, curl: side });
            rig.pose(time, { rest: 1, curl: side });
        },
        // The chin, the nose and the end of the brush tip, as in
        // `winterWildlife.unit.ts`.
        chin: () => head.localToWorld(new Vector3(0, -0.06, 0.16)),
        nose: () => head.localToWorld(new Vector3(0, 0.016, 0.287)),
        brushEnd: () => tip.localToWorld(new Vector3(0.18, 0.17, 0.084)),
        // How squarely the face points along `direction`.
        facing(direction: Vector3) {
            actor.updateMatrixWorld(true);
            const centre = head.getWorldPosition(new Vector3());
            return head
                .localToWorld(new Vector3(0, 0.016, 0.287))
                .sub(centre)
                .normalize()
                .dot(direction);
        },
    };
}

test('the fox curls to the side the camera looks from, for every quarter turn and heading', () => {
    // Facing quarter turn 0, the fox has cameras 0 and 1 on its right and
    // cameras 2 and 3 on its left. Turning the fox turns that with it.
    const facingZero = [-1, -1, 1, 1];
    for (let worldRotation = -6; worldRotation <= 9; worldRotation++) {
        const bearing = cameraBearing(gardenCamera(worldRotation));
        for (let heading = -5; heading <= 8; heading++) {
            const side = foxCurlSide(bearing, heading * quarter);
            assert.equal(
                side,
                facingZero[(((worldRotation - heading) % 4) + 4) % 4],
                `camera ${worldRotation}, heading ${heading}`,
            );
            // The same answer from the scene: is the camera on the side
            // the fox's left flank points to?
            const fox = new Group();
            fox.rotation.y = heading * quarter;
            fox.updateMatrixWorld(true);
            const left = fox.localToWorld(new Vector3(1, 0, 0));
            assert.equal(
                side,
                Math.sign(left.dot(cameraDirection(worldRotation))),
            );
        }
    }
    // Dead ahead or dead behind, neither side shows more face.
    const bearing = cameraBearing(gardenCamera(0));
    const ahead = quarter / 2 + Math.PI;
    assert.equal(foxCurlSide(bearing, ahead), 0);
    assert.equal(foxCurlSide(bearing, ahead + Math.PI), 0);
    assert.equal(foxCurlSide(bearing, ahead + 0.1), 0);
    assert.equal(foxCurlSide(bearing, ahead - 0.3), 1);
    assert.equal(foxCurlSide(bearing, ahead + 0.3), -1);
    // Nor from straight above, where the camera has no bearing.
    const above = new OrthographicCamera();
    above.position.set(0, 100, 0);
    above.lookAt(0, 0, 0);
    assert.equal(cameraBearing(above), undefined);
    assert.equal(foxCurlSide(undefined, 1), 0);
});

test('a quarter turn of the camera is a cut and a sweep is not', () => {
    for (let worldRotation = -6; worldRotation <= 9; worldRotation++) {
        const bearing = cameraBearing(gardenCamera(worldRotation));
        for (const turn of [-1, 1, 2])
            assert.ok(
                isCameraCut(
                    bearing,
                    cameraBearing(gardenCamera(worldRotation + turn)),
                ),
            );
        assert.equal(isCameraCut(bearing, bearing), false);
        // A close-up takes a second to swing round, at any frame rate the
        // game runs at.
        assert.equal(
            isCameraCut(
                bearing,
                cameraBearing(gardenCamera(worldRotation + 0.4)),
            ),
            false,
        );
    }
    assert.equal(isCameraCut(undefined, 1), false);
    assert.equal(isCameraCut(1, undefined), false);
});

test('asleep, the fox shows its face to every camera quarter turn', async () => {
    const fox = await loadFox();
    for (let heading = 0; heading < 4; heading++) {
        for (let worldRotation = 0; worldRotation < 4; worldRotation++) {
            fox.actor.rotation.y = heading * quarter;
            const camera = cameraDirection(worldRotation);
            const side = foxCurlSide(
                cameraBearing(gardenCamera(worldRotation)),
                fox.actor.rotation.y,
            );
            fox.sleepOn(side);
            const facing = fox.facing(camera);
            assert.ok(
                facing > 0.7,
                `heading ${heading}, camera ${worldRotation}: ${facing}`,
            );
            // Curled the other way it would show the back of its head.
            fox.sleepOn(-side);
            assert.ok(fox.facing(camera) < 0.2);
        }
    }
});

test('both curls rest the chin on the brush tip, and the right curl mirrors the left', async () => {
    const fox = await loadFox();
    const mirror = ({ x, y, z }: Vector3) => new Vector3(-x, y, z);
    fox.sleepOn(1);
    // The left curl keeps its authored angles.
    assert.deepEqual(fox.head.rotation.toArray(), [-0.8, 1.45, 0.4, 'YXZ']);
    assert.deepEqual(fox.tail.rotation.toArray(), [0, -0.84, -0.68, 'YXZ']);
    assert.deepEqual(fox.tip.rotation.toArray(), [0, -0.72, 0, 'YXZ']);
    fox.actor.updateMatrixWorld(true);
    const left = {
        chin: fox.chin(),
        nose: fox.nose(),
        brushEnd: fox.brushEnd(),
        head: fox.head.getWorldQuaternion(new Quaternion()),
    };
    fox.sleepOn(-1);
    fox.actor.updateMatrixWorld(true);
    for (const curl of [left, { ...left, ...fox, mirrored: true }]) {
        const chin = 'mirrored' in curl ? fox.chin() : curl.chin;
        const nose = 'mirrored' in curl ? fox.nose() : curl.nose;
        const brushEnd = 'mirrored' in curl ? fox.brushEnd() : curl.brushEnd;
        assert.ok(
            brushEnd.distanceTo(chin) < 0.08,
            `tip distance ${brushEnd.distanceTo(chin)}`,
        );
        // The nose points up, so the mask shows from that side.
        const rise = nose.y - (0.311 - 0.061 - 0.135);
        assert.ok(rise > 0.17, `nose rise ${rise}`);
    }
    assert.ok(fox.chin().distanceTo(mirror(left.chin)) < 1e-9);
    assert.ok(fox.nose().distanceTo(mirror(left.nose)) < 1e-9);
    // The brush is one hooked shape, so its mirror image is a turn of it
    // and not a reflection: it lands within a few millimetres.
    assert.ok(fox.brushEnd().distanceTo(mirror(left.brushEnd)) < 0.01);
    const head = fox.head.getWorldQuaternion(new Quaternion());
    assert.ok(
        head.angleTo(
            new Quaternion(
                left.head.x,
                -left.head.y,
                -left.head.z,
                left.head.w,
            ),
        ) < 1e-9,
    );
    // Both lie on the ground and not in it.
    for (const side of [1, -1]) {
        fox.sleepOn(side);
        const bottom = new Box3().setFromObject(fox.actor, true).min.y;
        assert.ok(Math.abs(bottom) < 0.012, `bottom ${bottom}`);
    }
});

test('a camera cut to its other side finds the sleeping fox already curled there', async () => {
    const fox = await loadFox();
    fox.sleepOn(-1, 1);
    const settled = [fox.head, fox.tail, fox.tip].map((joint) => ({
        rotation: joint.quaternion.clone(),
        position: joint.position.clone(),
    }));
    fox.sleepOn(1, 1);
    fox.rig.pose(1, { rest: 1, curl: -1, cut: true });
    [fox.head, fox.tail, fox.tip].forEach((joint, index) => {
        assert.ok(joint.quaternion.equals(settled[index].rotation));
        assert.ok(joint.position.equals(settled[index].position));
    });
    // A cut that looks from dead ahead leaves it on that side.
    fox.rig.pose(1, { rest: 1, curl: 0, cut: true });
    assert.ok(fox.head.quaternion.equals(settled[0].rotation));
});

test('a sleeping fox turns over to a camera that sweeps to its other side without a jump', async () => {
    const fox = await loadFox();
    const joints = [fox.head, fox.tail, fox.tip];
    const previous = joints.map(() => ({
        rotation: new Quaternion(),
        position: new Vector3(),
    }));
    function remember() {
        joints.forEach((joint, index) => {
            previous[index].rotation.copy(joint.quaternion);
            previous[index].position.copy(joint.position);
        });
    }
    // The largest turn and shift of any joint since `remember`.
    function moved() {
        return Math.max(
            ...joints.flatMap((joint, index) => [
                joint.quaternion.angleTo(previous[index].rotation),
                joint.position.distanceTo(previous[index].position),
            ]),
        );
    }
    fox.sleepOn(1);
    const asleepHeadY = fox.head.position.y;
    remember();
    // The camera passes to the fox's right. The first frame barely moves.
    let time = frame;
    fox.rig.pose(time, { rest: 1, curl: -1 });
    assert.ok(moved() > 0, 'the fox starts to turn');
    assert.ok(moved() < 0.01, `first frame moved ${moved()}`);
    let lifted = 0;
    let highest = 0;
    let fastest = 0;
    const turnFrames = Math.ceil(foxCurlTurnSeconds / frame);
    for (let index = 1; index <= turnFrames; index++) {
        remember();
        time += frame;
        fox.rig.pose(time, { rest: 1, curl: -1 });
        fastest = Math.max(fastest, moved());
        lifted = Math.max(lifted, fox.head.position.y - asleepHeadY);
        fox.actor.updateMatrixWorld(true);
        highest = Math.max(highest, fox.brushEnd().y);
        // It turns over in its sleep, and its brush never dips into the
        // ground on the way.
        assert.ok(fox.eye.scale.y < 0.07);
        const ground = new Box3().setFromObject(fox.tail, true).min.y;
        assert.ok(ground > -0.012, `brush at ${ground}`);
    }
    // A jump between the curls would turn the head 2.9 rad in one frame.
    assert.ok(fastest < 0.08, `fastest frame moved ${fastest}`);
    // It lifts its head on the way, and its brush sweeps over its back.
    assert.ok(lifted > 0.07, `head lift ${lifted}`);
    assert.ok(highest > 0.45, `brush height ${highest}`);
    // Settled, it is the right curl exactly, and only its sniffing moves.
    assert.equal(fox.head.rotation.y, -1.45);
    assert.equal(fox.head.position.y, asleepHeadY);
    const settled = fox.tail.quaternion.toArray();
    fox.rig.pose(time + frame, { rest: 1, curl: -1 });
    assert.deepEqual(fox.tail.quaternion.toArray(), settled);

    // The camera turning back mid-turn reverses it from where it is.
    time += frame;
    for (let index = 0; index < turnFrames / 2; index++) {
        time += frame;
        fox.rig.pose(time, { rest: 1, curl: 1 });
    }
    remember();
    time += frame;
    fox.rig.pose(time, { rest: 1, curl: -1 });
    assert.ok(moved() < 0.08, `reversal moved ${moved()}`);
    // A camera dead ahead leaves the fox on the side it has.
    remember();
    time += frame;
    fox.rig.pose(time, { rest: 1, curl: 0 });
    assert.ok(moved() > 0 && moved() < 0.08);
    // A long pause in the scene clock does not finish the turn in one go.
    remember();
    fox.rig.pose(time + 30, { rest: 1, curl: -1 });
    assert.ok(moved() < 0.5, `after a pause it moved ${moved()}`);
});

test('an awake fox shows no curl, so it falls asleep already on its side', async () => {
    const fox = await loadFox();
    for (const motion of [
        { rest: 0, moving: false },
        { rest: 0, moving: true, stride: 1.3 },
    ]) {
        fox.rig.pose(2.1, { ...motion, curl: 1 });
        const left = [fox.head, fox.tail, fox.tip].map((joint) =>
            joint.quaternion.clone(),
        );
        fox.rig.pose(2.1, { ...motion, curl: -1 });
        [fox.head, fox.tail, fox.tip].forEach((joint, index) => {
            assert.ok(joint.quaternion.equals(left[index]));
        });
    }
    // Falling asleep to its right moves every joint a little each frame.
    let time = 0;
    fox.rig.pose(time, { rest: 0, curl: -1 });
    const last = fox.tail.quaternion.clone();
    for (let index = 1; index <= 45; index++) {
        time += frame;
        const rest = Math.min(1, index / 45);
        fox.rig.pose(time, { rest, curl: -1 });
        const turned = fox.tail.quaternion.angleTo(last);
        assert.ok(turned < 0.1, `brush turned ${turned}`);
        last.copy(fox.tail.quaternion);
    }
    assert.equal(fox.head.rotation.y, -1.45);
});

test('the curl moves at a steady pace toward its side and eases at both ends', () => {
    assert.equal(turnFoxCurl(1, -1, 0, frame), -1);
    assert.equal(turnFoxCurl(-0.3, 1, 0, 0), 1);
    const step = (2 * frame) / foxCurlTurnSeconds;
    assert.equal(turnFoxCurl(1, -1, 1, frame), 1 - step);
    assert.equal(turnFoxCurl(1, -1, 0.2, frame), 1 - step);
    assert.equal(turnFoxCurl(-1 + step / 2, -1, 1, frame), -1);
    assert.equal(turnFoxCurl(0.4, 1, 1, -5), 0.4);
    assert.ok(turnFoxCurl(1, -1, 1, 60) > 0.85);
    let curl = 1;
    for (let time = 0; time < foxCurlTurnSeconds + frame; time += frame)
        curl = turnFoxCurl(curl, -1, 1, frame);
    assert.equal(curl, -1);
    assert.equal(easeFoxCurl(1), 1);
    assert.equal(easeFoxCurl(-1), -1);
    assert.equal(easeFoxCurl(0), 0);
    assert.ok(1 - easeFoxCurl(0.99) < 0.001);
});
