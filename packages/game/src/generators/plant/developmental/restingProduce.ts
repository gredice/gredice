import * as THREE from 'three';
import {
    getPlantPartSupportPoints,
    measurePlantPartExtent,
} from '../lib/plantPartSupport';
import { getPlantVegetableGeometry } from '../lib/plantVegetableGeometry';
import type { PlantProduceOrgan } from './developmentalPlantGraph';

/** Share of its own depth a fruit on the soil has pressed into it. */
export const PRODUCE_SOIL_DEPTH = 0.1;
/** Pitch of a fruit lying level, its tip pointing away from the plant. */
const LEVEL = Math.PI / 2;
/** Leans tried between hanging and lying, then halved around the first fit. */
const LEAN_STEPS = 12;
const LEAN_REFINEMENTS = 4;
const ORIGIN = new THREE.Vector3();

/** Whether a fruit is longer along its own axis than it is wide. */
export function isLongProduce(support: Float32Array) {
    let length = 0;
    let width = 0;
    for (let offset = 0; offset < support.length; offset += 3) {
        length = Math.max(length, Math.abs(support[offset + 1] ?? 0));
        width = Math.max(
            width,
            Math.hypot(support[offset] ?? 0, support[offset + 2] ?? 0),
        );
    }
    return length > width;
}

/** The outline of a fruit, enough to find its lowest point however it lies. */
export function getProduceSupport(organ: PlantProduceOrgan) {
    return getPlantPartSupportPoints(
        getPlantVegetableGeometry(organ.produceType, 'full'),
    );
}

/**
 * Height of a fruit's centre where it rests on the soil, turned and scaled
 * like this: it lies on its own lowest point, pressed in a little. `growth`
 * is the share of its full size it is drawn at.
 */
export function getProduceRestHeight(
    support: Float32Array,
    turn: THREE.Quaternion,
    scale: THREE.Vector3,
    growth: number,
) {
    return (
        -measurePlantPartExtent(
            support,
            new THREE.Matrix4().compose(ORIGIN, turn, scale),
            growth,
        ).bottom *
        (1 - PRODUCE_SOIL_DEPTH)
    );
}

export interface RestingProduce {
    matrix: THREE.Matrix4;
    position: THREE.Vector3;
}

/**
 * Where a living fruit lies when the soil is in its way, or `null` when it
 * hangs clear and stays as the plant grew it. A fruit is drawn around its
 * growing point, so one that grows near the soil would otherwise be half
 * buried. A long fruit that hangs leans away from the plant until it fits,
 * down to lying level, as a zucchini does. Anything else, and whatever
 * still does not fit, is lifted to sit on the soil, as a pumpkin does.
 */
export function restLivingFruit(
    organ: PlantProduceOrgan,
    position: THREE.Vector3,
    growth: number,
): RestingProduce | null {
    const support = getProduceSupport(organ);
    const [pitch, azimuth, roll] = organ.transform.rotationRadians;
    const scale = new THREE.Vector3(
        organ.transform.scale[0],
        organ.transform.scale[1],
        organ.transform.scale[2],
    );
    const turn = new THREE.Quaternion();
    const getRestHeight = (lean: number) =>
        getProduceRestHeight(
            support,
            turn.setFromEuler(
                new THREE.Euler(pitch - lean, azimuth, roll, 'YXZ'),
            ),
            scale,
            growth,
        );

    let lean = 0;
    let restHeight = getRestHeight(lean);
    if (position.y >= restHeight) {
        return null;
    }

    // Only a fruit that hangs tip down can lean over; a bud that grows tip
    // up stands on its base.
    const farthestLean = pitch - LEVEL;
    if (farthestLean > 0 && isLongProduce(support)) {
        const step = farthestLean / LEAN_STEPS;
        lean = farthestLean;
        for (let index = 1; index < LEAN_STEPS; index += 1) {
            if (getRestHeight(step * index) <= position.y) {
                lean = step * index;
                break;
            }
        }
        // The first lean that fits lies within one step below this one.
        let fits = lean;
        let tooSteep = lean - step;
        for (let index = 0; index < LEAN_REFINEMENTS; index += 1) {
            const middle = (fits + tooSteep) / 2;
            if (getRestHeight(middle) <= position.y) {
                fits = middle;
            } else {
                tooSteep = middle;
            }
        }
        lean = fits;
        restHeight = getRestHeight(lean);
    }

    turn.setFromEuler(new THREE.Euler(pitch - lean, azimuth, roll, 'YXZ'));
    const place = position.clone();
    place.y = Math.max(place.y, restHeight);
    return {
        matrix: new THREE.Matrix4().compose(place, turn, scale),
        position: place,
    };
}
