import { MathUtils, type Object3D } from 'three';
import type { GameAssetName } from '../../data/models';
import type { BugGardenAvatarConfig } from './gardenAvatarAssets';

// Model units the body rises when seated. A seated figure rests its seat
// about 0.14 game units (0.2 model units) above the actor's origin, which
// is where seats and the boat put it; the small kinds would sit inside the
// bench without this.
const gardenAvatarSeatLift = 0.2;
// Game units the frog covers in one hop.
const hopperHopLength = 1;

export function prepareGardenAvatarBugRig(
    root: Object3D,
    assetName: GameAssetName,
    config: BugGardenAvatarConfig,
) {
    function findPivot(name: string) {
        const object = root.getObjectByName(`${assetName}_${name}`);
        return (
            object && {
                object,
                restPosition: object.position.clone(),
                restRotation: object.rotation.clone(),
            }
        );
    }

    const body = findPivot('BodyPivot');
    const head = findPivot('HeadPivot');
    if (config.kind === 'flyer') {
        return {
            kind: config.kind,
            config,
            body,
            head,
            wingLeft: findPivot('WingPivot_L'),
            wingRight: findPivot('WingPivot_R'),
        };
    }
    if (config.kind === 'hopper') {
        return {
            kind: config.kind,
            body,
            head,
            frontLegs: [
                { pivot: findPivot('FrontLegPivot_L'), side: -1 },
                { pivot: findPivot('FrontLegPivot_R'), side: 1 },
            ],
            hindLegs: [
                { pivot: findPivot('HindLegPivot_L'), side: -1 },
                { pivot: findPivot('HindLegPivot_R'), side: 1 },
            ],
        };
    }

    return {
        kind: config.kind,
        body,
        head,
        elytraLeft: findPivot('ElytraPivot_L'),
        elytraRight: findPivot('ElytraPivot_R'),
        legs: [
            { pivot: findPivot('LegPivot_L1'), side: -1, phaseOffset: 0 },
            { pivot: findPivot('LegPivot_R2'), side: 1, phaseOffset: 0 },
            { pivot: findPivot('LegPivot_L3'), side: -1, phaseOffset: 0 },
            { pivot: findPivot('LegPivot_R1'), side: 1, phaseOffset: Math.PI },
            { pivot: findPivot('LegPivot_L2'), side: -1, phaseOffset: Math.PI },
            { pivot: findPivot('LegPivot_R3'), side: 1, phaseOffset: Math.PI },
        ],
    };
}

export type GardenAvatarBugRig = ReturnType<typeof prepareGardenAvatarBugRig>;
type BugPivot = GardenAvatarBugRig['body'];

function posePivotRotation(
    pivot: BugPivot,
    damping: number,
    pitch: number,
    yaw: number,
    roll: number,
) {
    if (!pivot) {
        return;
    }
    const { object, restRotation } = pivot;
    object.rotation.set(
        MathUtils.lerp(object.rotation.x, restRotation.x + pitch, damping),
        MathUtils.lerp(object.rotation.y, restRotation.y + yaw, damping),
        MathUtils.lerp(object.rotation.z, restRotation.z + roll, damping),
    );
}

export function animateGardenAvatarBugRig({
    crouchAmount,
    distanceWalked,
    elapsed,
    grounded,
    headPitch,
    poseDamping,
    rig,
    seated,
    walkAmount,
}: {
    crouchAmount: number;
    distanceWalked: number;
    elapsed: number;
    grounded: boolean;
    headPitch: number;
    poseDamping: number;
    rig: GardenAvatarBugRig;
    seated: boolean;
    walkAmount: number;
}) {
    // The game crouches a seated avatar too; the seated poses of the bug
    // kinds stand on their own, so a seat ignores crouching and walking.
    const crouch = seated ? 0 : crouchAmount;
    const walk = seated ? 0 : walkAmount;
    let bodyHeightOffset: number;
    if (rig.kind === 'flyer') {
        const { wingBeat, wingSweep, wingLift, perchedWingLift } = rig.config;
        const beat = (seated ? 2.2 : wingBeat) * (grounded ? 1 : 1.35);
        const sweep = seated ? 0.18 : wingSweep;
        const lift = seated ? perchedWingLift : wingLift;
        const wingUp = lift + sweep * Math.sin(beat * elapsed);

        posePivotRotation(rig.wingLeft, poseDamping, 0, 0, -wingUp);
        posePivotRotation(rig.wingRight, poseDamping, 0, 0, wingUp);
        posePivotRotation(
            rig.body,
            poseDamping,
            -0.24 * walk + (grounded ? 0 : 0.12),
            0,
            0.04 * Math.sin(1.3 * elapsed),
        );
        posePivotRotation(rig.head, poseDamping, 0.5 * headPitch, 0, 0);
        bodyHeightOffset =
            0.05 * Math.sin(2.4 * elapsed) - 0.3 * crouch - (seated ? 0.3 : 0);
    } else if (rig.kind === 'hopper') {
        const hops = distanceWalked / hopperHopLength;
        const hop = hops - Math.floor(hops);
        // 0 at take-off and landing, 1 at the top of each hop
        const arc = grounded ? Math.sin(Math.PI * hop) * walk : 0;
        // the legs stretch out through a hop and all through a jump
        const stretch = grounded ? arc : 1;
        const splay = 0.5 * crouch;
        const sitUp = seated ? 0.12 : 0;
        for (const { pivot, side } of rig.hindLegs) {
            posePivotRotation(
                pivot,
                poseDamping,
                -0.9 * stretch,
                0,
                side * splay,
            );
        }
        for (const { pivot, side } of rig.frontLegs) {
            posePivotRotation(
                pivot,
                poseDamping,
                0.5 * stretch - sitUp,
                0,
                side * splay,
            );
        }
        posePivotRotation(
            rig.body,
            poseDamping,
            grounded ? 0.2 * Math.sin(2 * Math.PI * hop) * walk + sitUp : 0.18,
            0,
            0,
        );
        posePivotRotation(rig.head, poseDamping, 0.5 * headPitch, 0, 0);
        bodyHeightOffset = 0.28 * arc - 0.03 * crouch;
    } else {
        const phase = (distanceWalked / 0.3) * Math.PI * 2;
        for (const { pivot, side, phaseOffset } of rig.legs) {
            const legPhase = phase + phaseOffset;
            const swing = seated ? 0 : 0.42 * Math.sin(legPhase) * walk;
            const lift = seated
                ? 0.5
                : 0.35 * Math.max(0, Math.cos(legPhase)) * walk + 0.25 * crouch;
            posePivotRotation(pivot, poseDamping, 0, side * swing, side * lift);
        }

        const shellPitch = grounded ? 0 : -0.35;
        const shellSpread = grounded ? 0 : 0.85;
        posePivotRotation(
            rig.elytraLeft,
            poseDamping,
            shellPitch,
            0,
            -shellSpread,
        );
        posePivotRotation(
            rig.elytraRight,
            poseDamping,
            shellPitch,
            0,
            shellSpread,
        );
        posePivotRotation(rig.head, poseDamping, 0.4 * headPitch, 0, 0);
        bodyHeightOffset =
            0.015 * Math.abs(Math.sin(phase)) * walk -
            0.04 * crouch -
            (seated ? 0.15 : 0);
    }

    if (rig.body) {
        const { object, restPosition } = rig.body;
        object.position.y = MathUtils.lerp(
            object.position.y,
            restPosition.y +
                bodyHeightOffset +
                (seated ? gardenAvatarSeatLift : 0),
            poseDamping,
        );
    }
}
