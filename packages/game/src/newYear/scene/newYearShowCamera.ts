import {
    type Camera,
    Euler,
    MathUtils,
    Object3D,
    OrthographicCamera,
    type PerspectiveCamera,
    Vector3,
} from 'three';
import { getGardenAvatarPerspectiveEntryPosition } from '../../entities/avatar/gardenAvatarCamera';
import { newYearArrivalFlightSeconds } from '../newYearShowTimeline';

const landscapeFov = 64;
const portraitFov = 78;
/** Nearly parallel, so the flight starts on the overview's own picture. */
const entryFov = 9;
/** Where the camera looks after the flight: the sky, over the garden. */
export const newYearSkyPitch = MathUtils.degToRad(14);
/** Straight up has no heading, so the look stops just before it. */
const highestPitch = MathUtils.degToRad(87);
const lowestPitch = MathUtils.degToRad(-55);
const lookDamping = 13;

/** A tall screen needs a taller view to hold the same sky. */
export function getNewYearShowFov(aspect: number) {
    return MathUtils.lerp(
        portraitFov,
        landscapeFov,
        MathUtils.smoothstep(aspect, 0.6, 1.25),
    );
}

/** Pulls the shells together until the ones ahead fit across the screen. */
export function getNewYearShowSpread(aspect: number) {
    const halfFov = MathUtils.degToRad(getNewYearShowFov(aspect) / 2);
    const halfWidth = MathUtils.radToDeg(Math.atan(Math.tan(halfFov) * aspect));
    return MathUtils.clamp(halfWidth / 42, 0.42, 1);
}

function easeInOut(amount: number) {
    return MathUtils.smootherstep(amount, 0, 1);
}

/**
 * Flies from the overview to a pair of eyes in the garden. The pose follows
 * from the show's own second, so it pauses and resumes with the show.
 */
export function createNewYearShowCamera({
    camera,
    eye,
    look,
    overview,
    reducedMotion,
    yaw: arrivalYaw,
}: {
    camera: PerspectiveCamera;
    eye: Vector3;
    /** Where the viewer turned, from the arrival direction. */
    look: { pitch: number; yaw: number };
    overview: Camera;
    reducedMotion: boolean;
    yaw: number;
}) {
    overview.updateWorldMatrix(true, false);
    const direction = overview.getWorldDirection(new Vector3());
    const startYaw = Math.atan2(-direction.x, -direction.z);
    const startPitch = Math.asin(MathUtils.clamp(direction.y, -1, 1));
    const turn = Math.atan2(
        Math.sin(arrivalYaw - startYaw),
        Math.cos(arrivalYaw - startYaw),
    );
    const start = overview.getWorldPosition(new Vector3());
    const standing = new Object3D();
    standing.position.copy(eye);
    const euler = new Euler(0, 0, 0, 'YXZ');
    let lookYaw = look.yaw;
    let lookPitch = look.pitch;
    let settled = false;

    /** The overview's picture of the standing point, at this field of view. */
    function frameOverview(fov: number, at: Vector3) {
        if (!(overview instanceof OrthographicCamera)) return at.copy(start);
        return getGardenAvatarPerspectiveEntryPosition({
            actor: standing,
            camera: overview,
            perspectiveFov: fov,
            target: at,
        });
    }

    return {
        update(seconds: number, delta: number, aspect: number) {
            const progress = reducedMotion
                ? 1
                : MathUtils.clamp(seconds / newYearArrivalFlightSeconds, 0, 1);
            const standingFov = getNewYearShowFov(aspect);

            look.pitch = MathUtils.clamp(
                look.pitch,
                lowestPitch - newYearSkyPitch,
                highestPitch - newYearSkyPitch,
            );
            // The first pose is exact; later turns glide after the finger.
            const follow = settled ? 1 - Math.exp(-lookDamping * delta) : 1;
            settled = true;
            lookYaw += (look.yaw - lookYaw) * follow;
            lookPitch += (look.pitch - lookPitch) * follow;

            if (progress < 1) {
                const fov = MathUtils.lerp(
                    entryFov,
                    standingFov,
                    easeInOut(Math.min(1, progress * 1.25)),
                );
                camera.fov = fov;
                frameOverview(fov, camera.position);
                // Over the place first, then straight down to it, so the
                // way in does not lead through a crown or a roof.
                const across = easeInOut(Math.min(1, progress * 1.2));
                const down = easeInOut(
                    MathUtils.clamp((progress - 0.1) / 0.9, 0, 1),
                );
                camera.position.set(
                    MathUtils.lerp(camera.position.x, eye.x, across),
                    MathUtils.lerp(camera.position.y, eye.y, down),
                    MathUtils.lerp(camera.position.z, eye.z, across),
                );
            } else {
                camera.fov = standingFov;
                camera.position.copy(eye);
            }
            const turned = easeInOut(progress);
            const raised = easeInOut(
                MathUtils.clamp((progress - 0.22) / 0.78, 0, 1),
            );
            euler.set(
                MathUtils.lerp(startPitch, newYearSkyPitch + lookPitch, raised),
                startYaw + turn * turned + lookYaw * turned,
                0,
            );
            camera.quaternion.setFromEuler(euler);
            camera.aspect = aspect;
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
        },
    };
}

export type NewYearShowCamera = ReturnType<typeof createNewYearShowCamera>;

/**
 * The screen may have turned while the overview waited: only the camera in
 * use follows a resize, so bring the waiting one's frame up to date.
 */
export function resizeWaitingOverview(
    overview: Camera,
    size: { height: number; width: number },
) {
    if (!(overview instanceof OrthographicCamera)) return;
    const halfWidth = size.width / 2;
    const halfHeight = size.height / 2;
    if (overview.right === halfWidth && overview.top === halfHeight) return;
    overview.left = -halfWidth;
    overview.right = halfWidth;
    overview.top = halfHeight;
    overview.bottom = -halfHeight;
    overview.updateProjectionMatrix();
}
