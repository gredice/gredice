import {
    type Camera,
    MathUtils,
    OrthographicCamera,
    PerspectiveCamera,
    Vector3,
} from 'three';

/** What a programme needs to know about the camera in this frame. */
export type FireworkView = {
    /** The camera's axes in the scene. */
    right: Vector3;
    up: Vector3;
    /** From the scene towards the camera. */
    back: Vector3;
    position: Vector3;
    /** Tiles the overview shows from side to side, or 0 on the ground. */
    width: number;
    height: number;
    /**
     * About one pixel, in tiles. From the ground, in tiles for each tile of
     * distance.
     */
    pixel: number;
};

/** A small screen's height. A larger one only draws finer. */
const shownPixels = 750;

/** The overview height a programme is composed for: zoom 100 on a laptop. */
const composedViewHeight = 8;
/** A phone is narrow, so its width decides sooner than its height. */
const viewWidthShare = 1.7;
const smallestOverviewScale = 0.3;
const largestOverviewScale = 1.9;
/** Someone who stands in the garden looks at a wider sky. */
const groundScale = 1.5;
/** How steeply they can look up without lifting their head. */
const groundTopSlope = Math.tan(MathUtils.degToRad(21));
/** Near the top of the screen a programme shrinks to stay in the picture. */
const smallestHeadroomScale = 0.55;
/** Share of the view at the top that belongs to the game's buttons. */
const topMargin = 0.05;

/** How high above its launch point a firework opens, and how wide. */
export type FireworkExtent = Readonly<{ radius: number; up: number }>;

export function createFireworkView(): FireworkView {
    return {
        back: new Vector3(0, 0, 1),
        height: 0,
        pixel: 0,
        position: new Vector3(),
        right: new Vector3(1, 0, 0),
        up: new Vector3(0, 1, 0),
        width: 0,
    };
}

export function readFireworkView(camera: Camera, view: FireworkView) {
    camera.updateWorldMatrix(true, false);
    camera.matrixWorld.extractBasis(view.right, view.up, view.back);
    view.right.normalize();
    view.up.normalize();
    view.back.normalize();
    view.position.setFromMatrixPosition(camera.matrixWorld);
    if (camera instanceof OrthographicCamera) {
        view.width = (camera.right - camera.left) / camera.zoom;
        view.height = (camera.top - camera.bottom) / camera.zoom;
        view.pixel = view.height / shownPixels;
    } else {
        view.width = 0;
        view.height = 0;
        const fov = camera instanceof PerspectiveCamera ? camera.fov : 50;
        view.pixel =
            (2 * Math.tan(MathUtils.degToRad(fov) / 2)) / shownPixels;
    }
    return view;
}

/**
 * The flat direction a programme on this point is seen in, as an angle
 * around y. The overview looks the same way everywhere.
 */
export function getFireworkHeading(
    view: FireworkView,
    point: Readonly<{ x: number; z: number }>,
) {
    const fromX = view.height > 0 ? view.back.x : view.position.x - point.x;
    const fromZ = view.height > 0 ? view.back.z : view.position.z - point.z;
    if (Math.hypot(fromX, fromZ) > 0.05) return Math.atan2(fromX, fromZ);
    // Straight above: the bottom of the screen is the front.
    return Math.atan2(-view.up.x, -view.up.z);
}

/**
 * How large to draw a programme with these fireworks, so it reads from the
 * far zoom and still fits the near one. It follows the zoom without steps.
 */
export function getFireworkViewScale(
    view: FireworkView,
    point: Readonly<{ x: number; y: number; z: number }>,
    extents: readonly FireworkExtent[],
) {
    if (view.height <= 0) return groundScale;
    const shown = Math.min(view.height, view.width * viewWidthShare);
    const scale = MathUtils.clamp(
        (shown / composedViewHeight) ** 0.85,
        smallestOverviewScale,
        largestOverviewScale,
    );
    const { position, up } = view;
    const above =
        view.height * (0.5 - topMargin) -
        ((point.x - position.x) * up.x +
            (point.y - position.y) * up.y +
            (point.z - position.z) * up.z);
    const needed = getHighest(extents, up.y) * scale;
    return (
        scale * MathUtils.clamp(above / needed, smallestHeadroomScale, 1)
    );
}

function getHighest(extents: readonly FireworkExtent[], upShare: number) {
    return extents.reduce(
        (highest, { radius, up }) => Math.max(highest, up * upShare + radius),
        0.1,
    );
}

/**
 * How far behind its launch point a programme opens. Seen from the overview
 * it opens right above, but for someone on the ground that is over their
 * head, so there it is fired away from them.
 */
export function getFireworkSetback(
    view: FireworkView,
    point: Readonly<{ x: number; y: number; z: number }>,
    extents: readonly FireworkExtent[],
) {
    if (view.height > 0) return 0;
    const { position } = view;
    const top =
        point.y + getHighest(extents, 1) * groundScale - position.y;
    const away = Math.hypot(point.x - position.x, point.z - position.z);
    return Math.max(0, top / groundTopSlope - away);
}
