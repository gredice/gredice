import { Euler, type Object3D, Vector3 } from 'three';

/**
 * The slug's code-driven rig (Slug.glb, `assets/scripts/party_animals/slug.py`).
 *
 * The body is four segments on four pivots along the centre line: the head
 * turns at the joint behind it, the rear at the joint in front of it, the
 * foot (the tail end of the slug's foot) at the joint in front of it, and
 * the middle about its own centre. The middle is the anchor: it yaws and
 * stretches along its length, and carries the head and rear pivots on its
 * two ends and the foot pivot on the rear's back end, so every joint stays
 * closed. Each segment carries a dome into its neighbours, so a bent joint
 * shows no gap. The mantle rides on the middle; the eye stalks and lower
 * feelers turn about their roots in the head.
 *
 * The design module checks these poses in Blender (`body_pose`, `feelers`):
 * keep the constants in step with it.
 */
export type SlugRigNode = {
    object: Object3D | null;
    position: Vector3;
    rotation: Euler;
    scale: Vector3;
};

export type SlugRig = {
    foot: SlugRigNode;
    head: SlugRigNode;
    lowerLeft: SlugRigNode;
    lowerRight: SlugRigNode;
    mantle: SlugRigNode;
    middle: SlugRigNode;
    rear: SlugRigNode;
    upperLeft: SlugRigNode;
    upperRight: SlugRigNode;
};

export type SlugAnimationBlend = {
    bodyWave: number;
    feeding: number;
    feelers: number;
};

export const slugRigNodeNames = {
    foot: 'Slug_FootPivot',
    head: 'Slug_HeadPivot',
    lowerLeft: 'Slug_LowerFeelerPivot_L',
    lowerRight: 'Slug_LowerFeelerPivot_R',
    mantle: 'Slug_MantlePivot',
    middle: 'Slug_MiddlePivot',
    rear: 'Slug_RearPivot',
    upperLeft: 'Slug_UpperFeelerPivot_L',
    upperRight: 'Slug_UpperFeelerPivot_R',
} satisfies Record<keyof SlugRig, string>;

/** Radians of wave phase per second. */
export const slugWaveSpeed = 3.2;
/** Phase from one segment to the next, so the wave runs head to tail. */
const waveLag = 0.9;
/** Yaw at the top of the wave: head, middle, rear, foot. */
const segmentYaw = [0.14, 0.05, 0.14, 0.24] as const;
/** Lengthwise stretch of the middle and the foot at the top of the glide. */
const middleGlide = 0.12;
const footGlide = 0.16;
const glideRate = 1.35;
const tailGlideLag = 1.2;
/** Feeding pitches the head face down only, so its sole stays within 0.03 of the ground. */
const feedDip = 0.06;
/** And the eye stalks lean toward the food. */
const feedLean = 0.14;
const feelerWobble = 0.16;
const upperFeelerPitch = 0.48;
const lowerFeelerPitch = 0.9;
const lowerFeelerSweep = 1.8;

const yAxis = new Vector3(0, 1, 0);
const scratch = new Vector3();
const rearScratch = new Vector3();

function createSlugRigNode(root: Object3D, name: string): SlugRigNode {
    const object = root.getObjectByName(name) ?? null;
    return {
        object,
        position: object?.position.clone() ?? new Vector3(),
        rotation: object?.rotation.clone() ?? new Euler(),
        scale: object?.scale.clone() ?? new Vector3(1, 1, 1),
    };
}

export function createSlugRig(root: Object3D): SlugRig {
    return {
        foot: createSlugRigNode(root, slugRigNodeNames.foot),
        head: createSlugRigNode(root, slugRigNodeNames.head),
        lowerLeft: createSlugRigNode(root, slugRigNodeNames.lowerLeft),
        lowerRight: createSlugRigNode(root, slugRigNodeNames.lowerRight),
        mantle: createSlugRigNode(root, slugRigNodeNames.mantle),
        middle: createSlugRigNode(root, slugRigNodeNames.middle),
        rear: createSlugRigNode(root, slugRigNodeNames.rear),
        upperLeft: createSlugRigNode(root, slugRigNodeNames.upperLeft),
        upperRight: createSlugRigNode(root, slugRigNodeNames.upperRight),
    };
}

/**
 * Where `anchor`, posed at `anchorPosition`, turned by `yaw` and stretched
 * along its length by `stretch`, carries the rest point of `node`.
 */
function carry(
    anchor: SlugRigNode,
    anchorPosition: Vector3,
    yaw: number,
    stretch: number,
    node: SlugRigNode,
    target: Vector3,
) {
    target.subVectors(node.position, anchor.position);
    target.z *= stretch;
    return target.applyAxisAngle(yAxis, yaw).add(anchorPosition);
}

function poseNode(
    node: SlugRigNode,
    position: Vector3 | null,
    pitch: number,
    yaw: number,
    roll: number,
    stretch = 1,
) {
    const object = node.object;
    if (!object) {
        return;
    }
    object.position.copy(position ?? node.position);
    object.rotation.set(
        node.rotation.x + pitch,
        node.rotation.y + yaw,
        node.rotation.z + roll,
    );
    object.scale.set(node.scale.x, node.scale.y, node.scale.z * stretch);
}

/**
 * Pose the rig at `now` seconds: the body wave and glide (blended by
 * `blend.bodyWave`), the feeding dip and the feeler wobble.
 */
export function poseSlugRig(
    rig: SlugRig,
    {
        blend,
        now,
        seed,
    }: { blend: SlugAnimationBlend; now: number; seed: number },
) {
    const wave = now * slugWaveSpeed + seed * 0.0001;
    const yaw = (index: 0 | 1 | 2 | 3) =>
        Math.sin(wave - index * waveLag) * segmentYaw[index] * blend.bodyWave;
    const headYaw = yaw(0);
    const middleYaw = yaw(1);
    const rearYaw = yaw(2);
    const footYaw = yaw(3);
    const glide = (Math.sin(wave * glideRate) + 1) * 0.5;
    const tailGlide = (Math.sin(wave * glideRate - tailGlideLag) + 1) * 0.5;
    const middleStretch = 1 + middleGlide * glide * blend.bodyWave;
    const footStretch = 1 + footGlide * tailGlide * blend.bodyWave;
    const dip =
        -(Math.sin(now * 2.1 + seed) + 1) * 0.5 * feedDip * blend.feeding;

    const middlePosition = rig.middle.position;
    poseNode(rig.middle, middlePosition, 0, middleYaw, 0, middleStretch);
    poseNode(
        rig.mantle,
        carry(
            rig.middle,
            middlePosition,
            middleYaw,
            middleStretch,
            rig.mantle,
            scratch,
        ),
        0,
        middleYaw,
        0,
    );
    poseNode(
        rig.head,
        carry(
            rig.middle,
            middlePosition,
            middleYaw,
            middleStretch,
            rig.head,
            scratch,
        ),
        dip,
        headYaw,
        0,
    );
    const rearPosition = carry(
        rig.middle,
        middlePosition,
        middleYaw,
        middleStretch,
        rig.rear,
        rearScratch,
    );
    poseNode(rig.rear, rearPosition, 0, rearYaw, 0);
    poseNode(
        rig.foot,
        carry(rig.rear, rearPosition, rearYaw, 1, rig.foot, scratch),
        0,
        footYaw,
        0,
        footStretch,
    );

    for (const [index, node] of [
        rig.upperLeft,
        rig.upperRight,
        rig.lowerLeft,
        rig.lowerRight,
    ].entries()) {
        const wobble =
            Math.sin(now * (1.35 + index * 0.13) + seed + index * 1.7) *
            feelerWobble *
            blend.feelers;
        const side = index % 2 === 0 ? -1 : 1;
        if (index < 2) {
            poseNode(
                node,
                null,
                wobble * upperFeelerPitch - feedLean * blend.feeding,
                0,
                wobble * side,
            );
        } else {
            poseNode(
                node,
                null,
                wobble * lowerFeelerPitch,
                wobble * lowerFeelerSweep * side,
                0,
            );
        }
    }
}
