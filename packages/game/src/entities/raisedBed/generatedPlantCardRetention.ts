import { Matrix4 } from 'three';
import type { PlantLodLevel } from '../../generators/plant/lib/plantLod';
import type { CameraFrame } from '../../spatial/cameraFrame';
import type { GeneratedPlantCardField } from './generatedPlantFieldCards';

type CardLevel = Exclude<PlantLodLevel, 'near'>;

export type GeneratedPlantFieldLodState = {
    level: PlantLodLevel;
    requestedLevel: PlantLodLevel;
    visible: boolean;
    retained?: CardLevel;
};

export function getPlantDrawLevel(state?: GeneratedPlantFieldLodState) {
    return state?.visible ? state.level : state?.retained;
}

// Enter at the ordinary field margin, but allow a card that was already
// drawn to stay within roughly half a viewport of the edge during a pan.
export const FIELD_VISIBILITY_MARGIN = 0.24;
const CARD_EXIT_MARGIN = 1.05;
const RELEASE_AFTER_MS = 250;

// Bound the additional work independently of the size of the garden.
// Mid cards also pin atlas tiles, unlike the cheaper far clumps.
const extraCards = { far: 192, mid: 16 };

function sameViewAxes(a: Matrix4, b: Matrix4) {
    // Translation lives in the last column. lookAt can introduce roundoff
    // in the camera axes even when the pan moves both camera and target.
    for (let i = 0; i < 12; i++) {
        if (Math.abs(a.elements[i] - b.elements[i]) > 1e-10) return false;
    }
    return true;
}

/** One per plant layer. The camera frame itself mutates in place. */
export class GeneratedPlantCardRetention {
    private frame?: CameraFrame;
    private fields: readonly GeneratedPlantCardField[] | null = null;
    private readonly view = new Matrix4();
    private readonly projection = new Matrix4();
    private width = 0;
    private height = 0;
    private zoom = 0;
    private readonly remaining = { ...extraCards };
    private expiresAt = 0;
    private deadline = 0;
    private enabled = false;

    begin(
        frame: CameraFrame,
        fields: readonly GeneratedPlantCardField[] | null,
        now: number,
    ) {
        this.enabled =
            fields !== null &&
            fields === this.fields &&
            frame === this.frame &&
            frame.zoom > 0 &&
            frame.zoom === this.zoom &&
            frame.viewport.width === this.width &&
            frame.viewport.height === this.height &&
            frame.projection.equals(this.projection) &&
            sameViewAxes(frame.view, this.view) &&
            !this.expired(now);
        // A second pass for pending near promotions or hover changes
        // must not extend an offscreen card's lifetime.
        if (
            !this.enabled ||
            frame.view.elements[12] !== this.view.elements[12] ||
            frame.view.elements[13] !== this.view.elements[13] ||
            frame.view.elements[14] !== this.view.elements[14]
        ) {
            this.deadline = now + RELEASE_AFTER_MS;
        }
        this.frame = frame;
        this.fields = fields;
        this.width = frame.viewport.width;
        this.height = frame.viewport.height;
        this.zoom = frame.zoom;
        this.view.copy(frame.view);
        this.projection.copy(frame.projection);
        this.remaining.far = extraCards.far;
        this.remaining.mid = extraCards.mid;
        this.expiresAt = 0;
    }

    /** Called only for a culled field within a still-visible bed. */
    retain(
        previous: GeneratedPlantFieldLodState | undefined,
        margin: number,
        instanceCount: number,
    ) {
        const level = getPlantDrawLevel(previous);
        if (
            !this.enabled ||
            !level ||
            level === 'near' ||
            previous?.requestedLevel === 'near' ||
            margin > CARD_EXIT_MARGIN ||
            instanceCount > this.remaining[level]
        )
            return;
        this.remaining[level] -= instanceCount;
        this.expiresAt = this.deadline;
        return level;
    }

    expired(now?: number) {
        return (
            this.expiresAt !== 0 && (now ?? performance.now()) >= this.expiresAt
        );
    }

    // Assume a distinct tile for every visible sprite, including the
    // placeholder of a field awaiting its near geometry.
    spritesFit(visibleRequests: number, capacity: number) {
        return (
            visibleRequests + extraCards.mid - this.remaining.mid <= capacity
        );
    }
}
